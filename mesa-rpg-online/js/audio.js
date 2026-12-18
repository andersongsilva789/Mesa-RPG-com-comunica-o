window.RPG = window.RPG || {};

window.RPG.audio = (function () {
  const MAX_LOCAL_BYTES = 8 * 1024 * 1024; // 8 MB limite seguro para chunks de 16KB via WebRTC

  let audioEl = null;
  let audioCtxMusica = null;
  let mediaSourceNode = null;
  let gainMusica = null;

  let ytPlayer = null;
  let ytReady = false;
  let ytApiCarregando = false;
  let ytVideoCarregado = '';

  let localPayload = null; // { localId, nome, mime, buffer } — mantido apenas em memória (fora de VTT_SYNC)
  let localObjectUrl = null;
  let localIdCarregado = '';

  let fonteAtivaDrawer = 'youtube'; // 'youtube' | 'local'
  let arrastandoSeek = false;
  let esperandoDesbloqueio = false;
  let ytPlaySolicitadoEm = 0;

  function formatarTempo(seg) {
    const s = Math.max(0, Math.floor(Number(seg) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function extrairVideoIdYouTube(entrada) {
    const txt = String(entrada || '').trim();
    if (!txt) return null;
    if (/^[a-zA-Z0-9_-]{11}$/.test(txt)) return txt;

    try {
      const url = new URL(txt.startsWith('http') ? txt : 'https://' + txt);
      const host = url.hostname.replace(/^www\./, '').toLowerCase();
      if (host === 'youtu.be') {
        const id = url.pathname.split('/').filter(Boolean)[0];
        if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
      }
      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
        const v = url.searchParams.get('v');
        if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
        const parts = url.pathname.split('/').filter(Boolean);
        const idx = parts.findIndex((p) => ['embed', 'shorts', 'live', 'v'].includes(p));
        if (idx !== -1 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
          return parts[idx + 1];
        }
      }
    } catch (e) {}

    const rx = txt.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
    return rx ? rx[1] : null;
  }

  // ===== FAIXA WEB AUDIO DEDICADA (SEPARADA DA VOZ WEBRTC) =====
  function garantirGrafoWebAudio() {
    if (!audioEl) return;
    if (!audioCtxMusica) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      try {
        audioCtxMusica = new Ctx();
        mediaSourceNode = audioCtxMusica.createMediaElementSource(audioEl);
        gainMusica = audioCtxMusica.createGain();
        mediaSourceNode.connect(gainMusica);
        gainMusica.connect(audioCtxMusica.destination);
        if (RPG.voiceSettings && RPG.voiceSettings.getOutputDeviceId) {
          aplicarDispositivoSaida(RPG.voiceSettings.getOutputDeviceId());
        }
      } catch (e) {
        audioCtxMusica = null;
        gainMusica = null;
      }
    }
    if (audioCtxMusica && audioCtxMusica.state === 'suspended') {
      audioCtxMusica.resume().catch(() => {});
    }
  }

  async function aplicarDispositivoSaida(deviceId) {
    const id = String(deviceId || '');
    if (audioEl && typeof audioEl.setSinkId === 'function') {
      try { await audioEl.setSinkId(id); } catch (e) {}
    }
    if (audioCtxMusica && typeof audioCtxMusica.setSinkId === 'function') {
      try { await audioCtxMusica.setSinkId(id); } catch (e) {}
    }
    return true;
  }

  function aplicarVolumeLocal() {
    const prefs = RPG.state.audioPrefs || { volume: 45, muted: false };
    const vol = Math.max(0, Math.min(100, Number(prefs.volume ?? 45)));
    const muted = !!prefs.muted;
    const ganho = muted ? 0 : vol / 100;

    if (gainMusica && audioCtxMusica) {
      try {
        gainMusica.gain.setValueAtTime(ganho, audioCtxMusica.currentTime);
        if (audioEl) audioEl.volume = 1;
      } catch (e) {
        if (audioEl) audioEl.volume = ganho;
      }
    } else if (audioEl) {
      audioEl.volume = ganho;
    }

    if (ytReady && ytPlayer && typeof ytPlayer.setVolume === 'function') {
      try {
        ytPlayer.setVolume(vol);
        if (muted || vol === 0) ytPlayer.mute();
        else ytPlayer.unMute();
      } catch (e) {}
    }

    const slider = document.getElementById('audio-volume');
    const lbl = document.getElementById('audio-vol-label');
    const btnMute = document.getElementById('btn-audio-mute');
    if (slider && Number(slider.value) !== vol) slider.value = String(vol);
    if (lbl) lbl.textContent = `${muted ? 0 : vol}%`;
    if (btnMute) {
      btnMute.textContent = muted || vol === 0 ? '🔇' : vol <= 50 ? '🔈' : '🔊';
      btnMute.className = muted ? 'btn-red btn-xs' : 'btn-sec btn-xs';
    }
  }

  // ===== YOUTUBE IFRAME PLAYER API =====
  function carregarApiYouTube() {
    if (window.YT && window.YT.Player) {
      criarPlayerYouTube();
      return;
    }
    if (ytApiCarregando) return;
    ytApiCarregando = true;

    const anterior = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      if (typeof anterior === 'function') anterior();
      criarPlayerYouTube();
    };

    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    tag.onerror = () => {
      ytApiCarregando = false;
      RPG.logSistema('Não foi possível carregar a API do YouTube (offline ou bloqueado). Use Áudio Local.');
    };
    document.head.appendChild(tag);
  }

  function criarPlayerYouTube() {
    if (ytPlayer || !(window.YT && window.YT.Player)) return;
    const host = document.getElementById('yt-player-host');
    if (!host) return;

    ytPlayer = new window.YT.Player('yt-player-host', {
      width: '1',
      height: '1',
      playerVars: {
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        rel: 0,
        playsinline: 1
      },
      events: {
        onReady: () => {
          ytReady = true;
          aplicarVolumeLocal();
          if (RPG.state.audio && RPG.state.audio.modo === 'youtube') {
            aplicarEstado(RPG.state.audio, true);
          }
        },
        onStateChange: (ev) => {
          if (!window.YT || !window.YT.PlayerState) return;
          const st = RPG.state.audio;
          if (ev.data === window.YT.PlayerState.PLAYING) {
            esperandoDesbloqueio = false;
            atualizarBotaoDesbloqueio();
            aplicarVolumeLocal();
            // Preenche título real do vídeo se estava genérico
            if (ytPlayer && typeof ytPlayer.getVideoData === 'function') {
              const vd = ytPlayer.getVideoData();
              if (vd && vd.title && st.modo === 'youtube' && (!st.titulo || st.titulo.startsWith('YouTube:'))) {
                st.titulo = vd.title;
                atualizarUI();
                if (RPG.state.souMestre) propagarEstadoAudio();
              }
            }
          } else if (ev.data === window.YT.PlayerState.ENDED && st.modo === 'youtube') {
            if (st.loop) {
              try { ytPlayer.seekTo(0, true); ytPlayer.playVideo(); } catch (e) {}
              if (RPG.state.souMestre) {
                st.position = 0;
                st.updatedAt = Date.now();
                propagarEstadoAudio();
              }
            } else if (RPG.state.souMestre) {
              st.playing = false;
              st.position = 0;
              st.updatedAt = Date.now();
              propagarEstadoAudio();
              atualizarUI();
            }
          }
        },
        onError: (ev) => {
          RPG.logSistema(`YouTube não pôde tocar este vídeo (código ${ev.data}). Alguns vídeos bloqueiam reprodução externa; tente outro link ou Áudio Local.`);
        }
      }
    });
  }

  // ===== TEMPO E SINCRONIZAÇÃO POR TIMESTAMP =====
  function obterDuracaoAtual() {
    const st = RPG.state.audio;
    if (st.modo === 'youtube' && ytReady && ytPlayer && typeof ytPlayer.getDuration === 'function') {
      const d = Number(ytPlayer.getDuration()) || 0;
      return d > 0 ? d : 0;
    }
    if (st.modo === 'local' && audioEl && Number.isFinite(audioEl.duration)) {
      return audioEl.duration;
    }
    return 0;
  }

  function obterPosicaoAtual() {
    const st = RPG.state.audio;
    if (st.modo === 'youtube' && ytReady && ytPlayer && typeof ytPlayer.getCurrentTime === 'function') {
      return Number(ytPlayer.getCurrentTime()) || 0;
    }
    if (st.modo === 'local' && audioEl) {
      return Number(audioEl.currentTime) || 0;
    }
    return Number(st.position) || 0;
  }

  function calcularPosicaoAlvo(st) {
    let pos = Number(st.position) || 0;
    if (st.playing && st.updatedAt) {
      pos += Math.max(0, (Date.now() - st.updatedAt) / 1000);
    }
    const dur = obterDuracaoAtual();
    if (dur > 0 && st.loop && pos >= dur) pos = pos % dur;
    else if (dur > 0 && pos > dur) pos = dur;
    return Math.max(0, pos);
  }

  function propagarEstadoAudio() {
    if (!RPG.state.souMestre || !RPG.net) return;
    RPG.net.enviarParaTodos({ tipo: 'AUDIO_STATE', audio: RPG.state.audio });
  }

  function pararYouTube() {
    if (ytReady && ytPlayer && typeof ytPlayer.stopVideo === 'function') {
      try { ytPlayer.stopVideo(); } catch (e) {}
    }
    ytVideoCarregado = '';
  }

  function pararLocal() {
    if (audioEl) {
      try { audioEl.pause(); audioEl.currentTime = 0; } catch (e) {}
    }
  }

  function aplicarEstado(novoEstado, forcarSeek = false) {
    const st = Object.assign(JSON.parse(JSON.stringify(RPG.DEFAULT_AUDIO)), novoEstado || {});
    RPG.state.audio = st;

    if (st.modo === 'none') {
      pararYouTube();
      pararLocal();
      esperandoDesbloqueio = false;
      atualizarBotaoDesbloqueio();
      atualizarUI();
      return;
    }

    if (st.modo === 'youtube') {
      pararLocal();
      if (!ytReady) {
        carregarApiYouTube();
        atualizarUI();
        return;
      }
      const alvo = calcularPosicaoAlvo(st);
      try {
        if (ytVideoCarregado !== st.videoId) {
          ytVideoCarregado = st.videoId;
          if (st.playing) {
            ytPlaySolicitadoEm = Date.now();
            ytPlayer.loadVideoById({ videoId: st.videoId, startSeconds: Math.floor(alvo) });
          } else {
            ytPlayer.cueVideoById({ videoId: st.videoId, startSeconds: Math.floor(alvo) });
          }
        } else {
          const atual = obterPosicaoAtual();
          if (forcarSeek || Math.abs(atual - alvo) > 1.8) {
            ytPlayer.seekTo(alvo, true);
          }
          if (st.playing) {
            ytPlaySolicitadoEm = Date.now();
            ytPlayer.playVideo();
          } else {
            ytPlayer.pauseVideo();
          }
        }
        aplicarVolumeLocal();
      } catch (e) {}
      atualizarUI();
      return;
    }

    if (st.modo === 'local') {
      pararYouTube();
      if (!audioEl) { atualizarUI(); return; }
      audioEl.loop = !!st.loop;

      // Só toca quando o arquivo local correspondente já tiver chegado via chunks de 16KB
      if (!localIdCarregado || localIdCarregado !== st.localId) {
        atualizarUI();
        return;
      }

      const aplicarTempoEPlay = () => {
        const alvo = calcularPosicaoAlvo(st);
        const atual = Number(audioEl.currentTime) || 0;
        if (forcarSeek || Math.abs(atual - alvo) > 1.5) {
          try { audioEl.currentTime = alvo; } catch (e) {}
        }
        garantirGrafoWebAudio();
        aplicarVolumeLocal();
        if (st.playing) {
          const p = audioEl.play();
          if (p && typeof p.catch === 'function') {
            p.then(() => {
              esperandoDesbloqueio = false;
              atualizarBotaoDesbloqueio();
            }).catch(() => {
              esperandoDesbloqueio = true;
              atualizarBotaoDesbloqueio();
            });
          }
        } else {
          audioEl.pause();
          esperandoDesbloqueio = false;
          atualizarBotaoDesbloqueio();
        }
      };

      if (audioEl.readyState >= 1) aplicarTempoEPlay();
      else audioEl.addEventListener('loadedmetadata', aplicarTempoEPlay, { once: true });
      atualizarUI();
    }
  }

  // ===== RECEBIMENTO E ENVIO DE ÁUDIO LOCAL (CHUNKS 16KB) =====
  function carregarBlobLocal(localId, nome, mime, blob, buffer = null) {
    if (localObjectUrl) {
      try { URL.revokeObjectURL(localObjectUrl); } catch (e) {}
    }
    localObjectUrl = URL.createObjectURL(blob);
    localIdCarregado = localId;
    if (buffer) {
      localPayload = { localId, nome, mime, buffer };
    }
    if (audioEl) {
      audioEl.src = localObjectUrl;
      audioEl.load();
    }
  }

  function receberAudioLocal(localId, nome, mime, blob) {
    carregarBlobLocal(localId, nome, mime, blob, null);
    mostrarProgressoTransferencia('');
    RPG.logSistema(`🎵 Trilha local recebida: ${nome}`);
    if (RPG.state.audio.modo === 'local' && RPG.state.audio.localId === localId) {
      aplicarEstado(RPG.state.audio, true);
    }
  }

  function mostrarProgressoTransferencia(texto) {
    const el = document.getElementById('audio-transfer-status');
    if (!el) return;
    if (!texto) {
      el.textContent = '';
      el.classList.add('hidden');
    } else {
      el.textContent = texto;
      el.classList.remove('hidden');
    }
  }

  // ===== AÇÕES DO MESTRE (DJ DA MESA) =====
  function carregarYouTube(urlOuId, tituloCustom = '') {
    if (!RPG.state.souMestre) return;
    const videoId = extrairVideoIdYouTube(urlOuId);
    if (!videoId) {
      RPG.logSistema('Link ou ID do YouTube inválido. Cole a URL completa ou o ID de 11 caracteres.');
      return;
    }

    const st = {
      modo: 'youtube',
      videoId,
      titulo: (tituloCustom || '').trim() || `YouTube: ${videoId}`,
      localId: '',
      playing: true,
      loop: RPG.state.audio.loop !== false,
      position: 0,
      updatedAt: Date.now()
    };

    aplicarEstado(st, true);
    propagarEstadoAudio();
    RPG.logSistema(`🎵 Trilha YouTube carregada: ${st.titulo}`);
  }

  async function carregarArquivoLocal(file) {
    if (!RPG.state.souMestre || !file) return;
    if (file.size > MAX_LOCAL_BYTES) {
      RPG.logSistema(`Arquivo de áudio muito grande (${(file.size / (1024 * 1024)).toFixed(1)} MB). Limite: 8 MB para envio P2P estável.`);
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const mime = file.type || 'audio/mpeg';
      const localId = 'aud_' + Date.now();
      const blob = new Blob([buffer], { type: mime });
      carregarBlobLocal(localId, file.name, mime, blob, buffer);

      const st = {
        modo: 'local',
        videoId: '',
        titulo: file.name,
        localId,
        playing: true,
        loop: RPG.state.audio.loop !== false,
        position: 0,
        updatedAt: Date.now()
      };

      aplicarEstado(st, true);
      propagarEstadoAudio();
      if (RPG.net && RPG.net.enviarAudioEmChunks) {
        RPG.net.enviarAudioEmChunks(localPayload);
      }
      RPG.logSistema(`🎵 Áudio local carregado: ${file.name} (${Math.round(file.size / 1024)} KB)`);
    } catch (err) {
      RPG.logSistema('Erro ao ler arquivo de áudio local: ' + err.message);
    }
  }

  function alternarPlayPause() {
    if (!RPG.state.souMestre) return;
    const st = RPG.state.audio;
    if (st.modo === 'none') return;

    st.position = obterPosicaoAtual();
    st.playing = !st.playing;
    st.updatedAt = Date.now();
    aplicarEstado(st, false);
    propagarEstadoAudio();
  }

  function pararTrilha() {
    if (!RPG.state.souMestre) return;
    const st = RPG.state.audio;
    st.playing = false;
    st.position = 0;
    st.updatedAt = Date.now();
    aplicarEstado(st, true);
    propagarEstadoAudio();
  }

  function alternarLoop() {
    if (!RPG.state.souMestre) return;
    const st = RPG.state.audio;
    st.loop = !st.loop;
    st.position = obterPosicaoAtual();
    st.updatedAt = Date.now();
    if (audioEl) audioEl.loop = st.loop;
    atualizarUI();
    propagarEstadoAudio();
  }

  function buscarPosicao(segundos) {
    if (!RPG.state.souMestre) return;
    const st = RPG.state.audio;
    if (st.modo === 'none') return;
    st.position = Math.max(0, Number(segundos) || 0);
    st.updatedAt = Date.now();
    aplicarEstado(st, true);
    propagarEstadoAudio();
  }

  function ressincronizarTodos() {
    if (!RPG.state.souMestre) return;
    const st = RPG.state.audio;
    if (st.modo === 'none') return;
    st.position = obterPosicaoAtual();
    st.updatedAt = Date.now();
    propagarEstadoAudio();
    RPG.logSistema('🔄 Timestamp da trilha sonora ressincronizado com a mesa.');
  }

  // ===== PLAYLIST LOCAL DO MESTRE =====
  function renderPlaylist() {
    const el = document.getElementById('audio-playlist');
    if (!el) return;
    const pl = (RPG.state.audioPrefs && RPG.state.audioPrefs.playlist) || [];
    if (!pl.length) {
      el.innerHTML = '<div class="meta-line">Salve seus links do YouTube com ⭐ para trocar de cena em 1 clique.</div>';
      return;
    }

    el.innerHTML = pl.map((item, idx) => `
      <div class="audio-pl-item">
        <span class="audio-pl-name" data-pl-play="${idx}" title="Tocar: ${RPG.esc(item.titulo)}">▶️ ${RPG.esc(item.titulo)}</span>
        <button class="btn-sec btn-xs" data-pl-del="${idx}" title="Remover da playlist">✖</button>
      </div>
    `).join('');

    el.querySelectorAll('[data-pl-play]').forEach((sp) => {
      sp.onclick = () => {
        const it = pl[Number(sp.dataset.plPlay)];
        if (it) carregarYouTube(it.videoId, it.titulo);
      };
    });
    el.querySelectorAll('[data-pl-del]').forEach((b) => {
      b.onclick = () => {
        RPG.state.audioPrefs.playlist.splice(Number(b.dataset.plDel), 1);
        RPG.saveLocal();
        renderPlaylist();
      };
    });
  }

  function salvarNaPlaylist() {
    const url = document.getElementById('input-yt-url').value.trim();
    const titulo = document.getElementById('input-yt-title').value.trim();
    const videoId = extrairVideoIdYouTube(url);
    if (!videoId) {
      RPG.logSistema('Cole um link válido do YouTube antes de salvar na playlist.');
      return;
    }
    const pl = RPG.state.audioPrefs.playlist || [];
    if (!pl.some((x) => x.videoId === videoId)) {
      pl.unshift({ videoId, titulo: titulo || `Cena (${videoId})` });
      RPG.state.audioPrefs.playlist = pl.slice(0, 20);
      RPG.saveLocal();
      renderPlaylist();
      RPG.logSistema('⭐ Faixa salva na sua playlist local!');
    }
  }

  // ===== UI E PERMISSÕES =====
  function atualizarBotaoDesbloqueio() {
    const btn = document.getElementById('btn-audio-unlock');
    if (!btn) return;
    btn.classList.toggle('hidden', !esperandoDesbloqueio);
  }

  function atualizarPermissoes() {
    const souMestre = !!RPG.state.souMestre;
    const btnToggle = document.getElementById('btn-audio-toggle-gm');
    const gmControls = document.getElementById('audio-gm-controls');
    const drawer = document.getElementById('audio-gm-drawer');
    const seek = document.getElementById('audio-seek');

    if (btnToggle) btnToggle.classList.toggle('hidden', !souMestre);
    if (gmControls) gmControls.classList.toggle('hidden', !souMestre);
    if (drawer && !souMestre) drawer.classList.add('hidden');
    if (seek) seek.disabled = !souMestre || RPG.state.audio.modo === 'none';
  }

  function atualizarUI() {
    const st = RPG.state.audio || RPG.DEFAULT_AUDIO;
    const temFaixa = st.modo !== 'none';

    const badge = document.getElementById('audio-badge');
    const title = document.getElementById('audio-track-title');
    const btnPlay = document.getElementById('btn-audio-play');
    const btnStop = document.getElementById('btn-audio-stop');
    const btnLoop = document.getElementById('btn-audio-loop');
    const btnResync = document.getElementById('btn-audio-resync');
    const seek = document.getElementById('audio-seek');

    if (badge) {
      if (!temFaixa) {
        badge.textContent = 'Parada';
        badge.className = 'audio-status-pill';
      } else if (st.playing) {
        badge.textContent = st.modo === 'youtube' ? 'YT • Tocando' : 'Local • Tocando';
        badge.className = 'audio-status-pill tocando';
      } else {
        badge.textContent = st.modo === 'youtube' ? 'YT • Pausada' : 'Local • Pausada';
        badge.className = 'audio-status-pill pausada';
      }
    }

    if (title) {
      title.textContent = temFaixa ? st.titulo : 'Nenhuma trilha carregada';
      title.title = temFaixa ? st.titulo : '';
    }

    if (btnPlay) {
      btnPlay.disabled = !temFaixa;
      btnPlay.textContent = st.playing ? '⏸️' : '▶️';
      btnPlay.className = st.playing ? 'btn-amber btn-xs' : 'btn-green btn-xs';
    }
    if (btnStop) btnStop.disabled = !temFaixa;
    if (btnResync) btnResync.disabled = !temFaixa;
    if (btnLoop) btnLoop.className = st.loop ? 'btn-amber btn-xs' : 'btn-sec btn-xs';
    if (seek) seek.disabled = !RPG.state.souMestre || !temFaixa;

    atualizarPermissoes();
    aplicarVolumeLocal();
  }

  function atualizarBarraTempo() {
    const st = RPG.state.audio;
    const seek = document.getElementById('audio-seek');
    const timeEl = document.getElementById('audio-time');
    if (!seek || !timeEl) return;

    if (!st || st.modo === 'none') {
      seek.value = '0';
      timeEl.textContent = '00:00 / 00:00';
      return;
    }

    // Detecta bloqueio de autoplay no YouTube para oferecer desbloqueio em 1 clique
    if (st.modo === 'youtube' && st.playing && ytReady && ytPlayer && typeof ytPlayer.getPlayerState === 'function') {
      const pState = ytPlayer.getPlayerState();
      if ((pState === -1 || pState === 5) && ytPlaySolicitadoEm && Date.now() - ytPlaySolicitadoEm > 2200) {
        if (!esperandoDesbloqueio) {
          esperandoDesbloqueio = true;
          atualizarBotaoDesbloqueio();
        }
      }
    }

    const dur = obterDuracaoAtual();
    const cur = st.modo === 'youtube' || (st.modo === 'local' && localIdCarregado === st.localId)
      ? obterPosicaoAtual()
      : calcularPosicaoAlvo(st);

    if (!arrastandoSeek) {
      seek.max = String(Math.max(1, Math.floor(dur || 100)));
      seek.value = String(Math.min(Number(seek.max), Math.floor(cur)));
    }
    timeEl.textContent = `${formatarTempo(cur)} / ${dur > 0 ? formatarTempo(dur) : '--:--'}`;
  }

  function definirAbaFonte(fonte) {
    fonteAtivaDrawer = fonte;
    const btnYt = document.getElementById('btn-src-yt');
    const btnLoc = document.getElementById('btn-src-local');
    const paneYt = document.getElementById('audio-src-yt');
    const paneLoc = document.getElementById('audio-src-local');

    if (btnYt) btnYt.className = fonte === 'youtube' ? 'btn-amber btn-xs flex1' : 'btn-sec btn-xs flex1';
    if (btnLoc) btnLoc.className = fonte === 'local' ? 'btn-amber btn-xs flex1' : 'btn-sec btn-xs flex1';
    if (paneYt) paneYt.classList.toggle('hidden', fonte !== 'youtube');
    if (paneLoc) paneLoc.classList.toggle('hidden', fonte !== 'local');
  }

  function init() {
    audioEl = document.getElementById('audio-local-el');
    if (audioEl) {
      audioEl.addEventListener('ended', () => {
        const st = RPG.state.audio;
        if (st.modo === 'local' && !st.loop && RPG.state.souMestre) {
          st.playing = false;
          st.position = 0;
          st.updatedAt = Date.now();
          propagarEstadoAudio();
          atualizarUI();
        }
      });
    }

    const btnToggle = document.getElementById('btn-audio-toggle-gm');
    const drawer = document.getElementById('audio-gm-drawer');
    if (btnToggle && drawer) {
      btnToggle.onclick = () => drawer.classList.toggle('hidden');
    }

    document.getElementById('btn-src-yt').onclick = () => definirAbaFonte('youtube');
    document.getElementById('btn-src-local').onclick = () => definirAbaFonte('local');

    document.getElementById('btn-yt-load').onclick = () => {
      const url = document.getElementById('input-yt-url').value;
      const titulo = document.getElementById('input-yt-title').value;
      carregarYouTube(url, titulo);
    };
    document.getElementById('input-yt-url').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        carregarYouTube(e.target.value, document.getElementById('input-yt-title').value);
      }
    });
    document.getElementById('btn-yt-save').onclick = salvarNaPlaylist;

    document.getElementById('btn-local-audio').onclick = () => document.getElementById('input-local-audio').click();
    document.getElementById('input-local-audio').onchange = (e) => {
      const f = e.target.files[0];
      if (f) carregarArquivoLocal(f);
      e.target.value = '';
    };

    document.getElementById('btn-audio-play').onclick = alternarPlayPause;
    document.getElementById('btn-audio-stop').onclick = pararTrilha;
    document.getElementById('btn-audio-loop').onclick = alternarLoop;
    document.getElementById('btn-audio-resync').onclick = ressincronizarTodos;

    const seek = document.getElementById('audio-seek');
    seek.addEventListener('mousedown', () => { arrastandoSeek = true; });
    seek.addEventListener('touchstart', () => { arrastandoSeek = true; }, { passive: true });
    seek.addEventListener('change', (e) => {
      arrastandoSeek = false;
      buscarPosicao(Number(e.target.value));
    });

    // Controle de volume individual de cada jogador (salvo apenas localmente)
    document.getElementById('audio-volume').addEventListener('input', (e) => {
      RPG.state.audioPrefs.volume = Number(e.target.value);
      if (RPG.state.audioPrefs.volume > 0 && RPG.state.audioPrefs.muted) {
        RPG.state.audioPrefs.muted = false;
      }
      aplicarVolumeLocal();
      RPG.saveLocal();
    });

    document.getElementById('btn-audio-mute').onclick = () => {
      RPG.state.audioPrefs.muted = !RPG.state.audioPrefs.muted;
      aplicarVolumeLocal();
      RPG.saveLocal();
    };

    // Botão de desbloqueio de autoplay para jogadores
    document.getElementById('btn-audio-unlock').onclick = () => {
      esperandoDesbloqueio = false;
      atualizarBotaoDesbloqueio();
      garantirGrafoWebAudio();
      aplicarEstado(RPG.state.audio, true);
    };

    definirAbaFonte(fonteAtivaDrawer);
    renderPlaylist();
    atualizarUI();
    setInterval(atualizarBarraTempo, 500);
  }

  return {
    init,
    aplicarEstado,
    atualizarPermissoes,
    receberAudioLocal,
    mostrarProgressoTransferencia,
    extrairVideoIdYouTube,
    calcularPosicaoAlvo,
    carregarYouTube,
    aplicarDispositivoSaida,
    getLocalPayload: () => localPayload
  };
})();
