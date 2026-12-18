window.RPG = window.RPG || {};

window.RPG.watchYt = (function () {
  const PREFS_KEY = 'rpg_watch_yt_prefs';

  let prefs = {
    volume: 70,
    muted: false
  };

  let wtState = {
    open: false,
    voiceChannelId: '',
    videoId: '',
    titulo: '',
    isPlaying: false,
    currentTime: 0,
    updatedAt: 0,
    queue: [], // [{ id, videoId, titulo, addedBy }]
    queueIndex: -1,
    allowAllControl: false
  };

  let activeStageTab = 'screen'; // 'screen' | 'youtube' (usado quando ambos estão ativos)
  let ytPlayer = null;
  let ytReady = false;
  let ytApiLoading = false;
  let ignorarEventosAte = 0;
  let arrastandoSeek = false;
  let ultimoErroVideoId = '';
  let autoSkipTimer = null;

  function carregarPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p && typeof p === 'object') {
        if (Number.isFinite(Number(p.volume))) {
          prefs.volume = Math.max(0, Math.min(100, Math.round(Number(p.volume))));
        }
        if (typeof p.muted === 'boolean') prefs.muted = p.muted;
      }
    } catch (e) {}
  }

  function salvarPrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (e) {}
  }

  // Extrai videoId de watch?v=, youtu.be/, embed/, shorts/, live/ ou ID bruto de 11 chars
  function extrairVideoId(raw) {
    const txt = String(raw || '').trim();
    if (!txt) return '';
    if (/^[A-Za-z0-9_-]{11}$/.test(txt)) return txt;

    try {
      const urlStr = /^https?:\/\//i.test(txt) ? txt : 'https://' + txt;
      const u = new URL(urlStr);
      const host = u.hostname.replace(/^www\./i, '').toLowerCase();

      if (host === 'youtu.be') {
        const seg = u.pathname.replace(/^\/+/, '').split('/')[0];
        if (/^[A-Za-z0-9_-]{11}$/.test(seg)) return seg;
      }

      if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
        const v = u.searchParams.get('v');
        if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;

        const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/i);
        if (m) return m[1];
      }
    } catch (e) {}

    const fallback = txt.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/i);
    return fallback ? fallback[1] : '';
  }

  function formatarTempo(seg) {
    const s = Math.max(0, Math.floor(Number(seg) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function ehDonoOuMestre() {
    if (RPG.state.appMode === 'discord') {
      const grp = RPG.groups && RPG.groups.getGrupoAtivo ? RPG.groups.getGrupoAtivo() : null;
      return grp ? !!grp.isOwner : !!RPG.state.souMestre;
    }
    return !!RPG.state.souMestre;
  }

  function podeControlar() {
    if (ehDonoOuMestre()) return true;
    if (RPG.state.appMode === 'discord' && wtState.allowAllControl) return true;
    return false;
  }

  function estimarTempoAtual() {
    if (ytReady && ytPlayer && typeof ytPlayer.getCurrentTime === 'function' && wtState.videoId) {
      try {
        const t = ytPlayer.getCurrentTime();
        if (Number.isFinite(t) && t >= 0) return t;
      } catch (e) {}
    }
    let base = Number(wtState.currentTime) || 0;
    if (wtState.isPlaying && wtState.updatedAt > 0) {
      base += Math.max(0, (Date.now() - wtState.updatedAt) / 1000);
    }
    return base;
  }

  function canalAtual() {
    return RPG.state.appMode === 'discord' ? (RPG.state.voiceChannelId || '') : '';
  }

  function pacotePertenceAoMeuCanal(pkt) {
    if (RPG.state.appMode !== 'discord') return true;
    const meuCanal = canalAtual();
    const pktCanal = String((pkt && pkt.voiceChannelId) || '');
    if (!meuCanal) return false;
    return pktCanal === meuCanal;
  }

  // ===== YOUTUBE IFRAME PLAYER API (ENCADEADA COM js/audio.js) =====
  function garantirApiYouTube() {
    if (window.YT && window.YT.Player) {
      criarPlayerSeNecessario();
      return;
    }
    if (ytApiLoading) return;
    ytApiLoading = true;

    const anterior = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      if (typeof anterior === 'function') {
        try { anterior(); } catch (e) {}
      }
      ytApiLoading = false;
      criarPlayerSeNecessario();
    };

    const jaTemScript = Array.from(document.scripts || []).some(
      (s) => s.src && s.src.includes('youtube.com/iframe_api')
    );
    if (!jaTemScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        ytApiLoading = false;
        mostrarAvisoErroEmbed(wtState.videoId, 'Sem conexão com a API do YouTube (offline ou bloqueado).');
      };
      document.head.appendChild(tag);
    }
  }

  function criarPlayerSeNecessario() {
    if (ytPlayer || !(window.YT && window.YT.Player)) return;
    const host = document.getElementById('wt-yt-player-host');
    if (!host) return;

    ytPlayer = new window.YT.Player('wt-yt-player-host', {
      width: '100%',
      height: '100%',
      playerVars: {
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        origin: (location.protocol.startsWith('http') ? location.origin : 'https://mesa-rpg.local')
      },
      events: {
        onReady: () => {
          ytReady = true;
          aplicarVolumeLocal();
          if (wtState.open && wtState.videoId) {
            aplicarVideoNoPlayer(wtState.videoId, estimarTempoAtual(), wtState.isPlaying);
          }
        },
        onStateChange: (ev) => {
          if (!window.YT || !window.YT.PlayerState) return;
          if (ev.data === window.YT.PlayerState.ENDED) {
            if (podeControlar() && wtState.queueIndex < wtState.queue.length - 1) {
              proximoDaFila();
            } else {
              wtState.isPlaying = false;
              atualizarControlesUI();
            }
            return;
          }
          if (Date.now() < ignorarEventosAte) return;
          if (!podeControlar()) return;

          if (ev.data === window.YT.PlayerState.PLAYING && !wtState.isPlaying) {
            wtState.isPlaying = true;
            wtState.currentTime = estimarTempoAtual();
            wtState.updatedAt = Date.now();
            emitirEvento('YT_PLAY', { currentTime: wtState.currentTime });
            atualizarControlesUI();
          } else if (ev.data === window.YT.PlayerState.PAUSED && wtState.isPlaying) {
            wtState.isPlaying = false;
            wtState.currentTime = estimarTempoAtual();
            wtState.updatedAt = Date.now();
            emitirEvento('YT_PAUSE', { currentTime: wtState.currentTime });
            atualizarControlesUI();
          }
        },
        onError: (ev) => {
          tratarErroPlayer(ev && ev.data);
        }
      }
    });
  }

  function mostrarAvisoErroEmbed(videoId, mensagem) {
    const box = document.getElementById('wt-embed-error');
    const txt = document.getElementById('wt-embed-error-text');
    const btnOpen = document.getElementById('wt-btn-open-browser');
    if (!box) return;
    if (!mensagem) {
      box.classList.add('hidden');
      return;
    }
    if (txt) txt.textContent = mensagem;
    if (btnOpen) {
      btnOpen.classList.toggle('hidden', !videoId);
      btnOpen.onclick = () => {
        if (videoId) window.open(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, '_blank', 'noopener');
      };
    }
    box.classList.remove('hidden');
  }

  function tratarErroPlayer(codigo) {
    const cod = Number(codigo) || 0;
    const vid = wtState.videoId;
    ultimoErroVideoId = vid;
    let msg = `⚠️ Erro ao reproduzir vídeo do YouTube (código ${cod || 'desconhecido'}).`;
    if (cod === 101 || cod === 150 || cod === 153) {
      msg = `⚠️ Este vídeo está bloqueado para incorporação no player (código ${cod}). Você pode abrir no navegador.`;
    } else if (cod === 100) {
      msg = '⚠️ Vídeo não encontrado ou privado no YouTube (código 100).';
    } else if (cod === 2) {
      msg = '⚠️ Link ou ID de vídeo do YouTube inválido (código 2).';
    }
    mostrarAvisoErroEmbed(vid, msg);

    if (autoSkipTimer) { clearTimeout(autoSkipTimer); autoSkipTimer = null; }
    if (podeControlar() && wtState.queueIndex >= 0 && wtState.queueIndex < wtState.queue.length - 1) {
      autoSkipTimer = setTimeout(() => {
        autoSkipTimer = null;
        if (wtState.open && wtState.videoId === ultimoErroVideoId) {
          proximoDaFila();
        }
      }, 2500);
    }
  }

  function aplicarVideoNoPlayer(videoId, tempoSeg, tocar) {
    mostrarAvisoErroEmbed('', '');
    if (!videoId) return;
    garantirApiYouTube();
    if (!ytReady || !ytPlayer) return;

    ignorarEventosAte = Date.now() + 1200;
    const t = Math.max(0, Number(tempoSeg) || 0);
    try {
      const atual = typeof ytPlayer.getVideoData === 'function' ? ytPlayer.getVideoData() : null;
      const mesmoVideo = atual && atual.video_id === videoId;
      if (!mesmoVideo) {
        if (tocar) ytPlayer.loadVideoById({ videoId, startSeconds: t });
        else ytPlayer.cueVideoById({ videoId, startSeconds: t });
      } else {
        const curr = typeof ytPlayer.getCurrentTime === 'function' ? ytPlayer.getCurrentTime() : 0;
        if (Math.abs(curr - t) > 1.5 && typeof ytPlayer.seekTo === 'function') {
          ytPlayer.seekTo(t, true);
        }
        if (tocar) ytPlayer.playVideo();
        else ytPlayer.pauseVideo();
      }
      aplicarVolumeLocal();
    } catch (e) {}
  }

  function aplicarVolumeLocal() {
    const vol = Math.max(0, Math.min(100, Number(prefs.volume) || 0));
    const mudo = !!prefs.muted || vol === 0;
    if (ytReady && ytPlayer && typeof ytPlayer.setVolume === 'function') {
      try {
        ytPlayer.setVolume(vol);
        if (mudo) ytPlayer.mute();
        else ytPlayer.unMute();
      } catch (e) {}
    }

    const sl = document.getElementById('wt-volume');
    const lbl = document.getElementById('wt-vol-label');
    const btnM = document.getElementById('wt-btn-mute');
    if (sl && Number(sl.value) !== vol) sl.value = String(vol);
    if (lbl) lbl.textContent = mudo ? 'Mudo' : `${vol}%`;
    if (btnM) {
      btnM.textContent = mudo ? '🔇' : vol <= 50 ? '🔈' : '🔊';
      btnM.className = mudo ? 'btn-red btn-xs' : 'btn-sec btn-xs';
    }
  }

  // ===== EMISSÃO E RECEBIMENTO P2P =====
  function emitirEvento(tipo, payload = {}) {
    if (!RPG.net || !RPG.net.enviarParaTodos) return;
    const pacote = Object.assign({
      tipo,
      voiceChannelId: wtState.voiceChannelId || canalAtual(),
      updatedAt: Date.now()
    }, payload);
    RPG.net.enviarParaTodos(pacote);
  }

  function obterSnapshot() {
    return {
      open: wtState.open,
      voiceChannelId: wtState.voiceChannelId || canalAtual(),
      videoId: wtState.videoId,
      titulo: wtState.titulo,
      isPlaying: wtState.isPlaying,
      currentTime: estimarTempoAtual(),
      updatedAt: Date.now(),
      queue: wtState.queue.slice(),
      queueIndex: wtState.queueIndex,
      allowAllControl: !!wtState.allowAllControl
    };
  }

  function enviarEstadoParaPeer(peerId) {
    if (!wtState.open || !RPG.net || !RPG.net.enviarParaPeer) return;
    RPG.net.enviarParaPeer(peerId, Object.assign({ tipo: 'YT_LOAD' }, obterSnapshot()));
  }

  function receberPacoteP2P(pacote) {
    if (!pacote || !pacote.tipo) return;
    if (!pacotePertenceAoMeuCanal(pacote)) return;

    switch (pacote.tipo) {
      case 'YT_LOAD': {
        wtState.open = pacote.open !== false;
        wtState.voiceChannelId = String(pacote.voiceChannelId || canalAtual());
        wtState.videoId = String(pacote.videoId || '');
        wtState.titulo = String(pacote.titulo || (wtState.videoId ? `YouTube (${wtState.videoId})` : 'Watch Together')).slice(0, 80);
        wtState.isPlaying = !!pacote.isPlaying;
        wtState.currentTime = Math.max(0, Number(pacote.currentTime) || 0);
        wtState.updatedAt = Number(pacote.updatedAt) || Date.now();
        if (Array.isArray(pacote.queue)) wtState.queue = pacote.queue.slice(0, 50);
        if (Number.isFinite(Number(pacote.queueIndex))) wtState.queueIndex = Number(pacote.queueIndex);
        if (typeof pacote.allowAllControl === 'boolean') wtState.allowAllControl = pacote.allowAllControl;

        activeStageTab = 'youtube';
        if (wtState.open && wtState.videoId) {
          aplicarVideoNoPlayer(wtState.videoId, estimarTempoAtual(), wtState.isPlaying);
        }
        renderTudo();
        break;
      }

      case 'YT_PLAY': {
        if (!wtState.open) break;
        wtState.isPlaying = true;
        if (Number.isFinite(Number(pacote.currentTime))) {
          wtState.currentTime = Math.max(0, Number(pacote.currentTime));
        }
        wtState.updatedAt = Number(pacote.updatedAt) || Date.now();
        aplicarVideoNoPlayer(wtState.videoId, estimarTempoAtual(), true);
        atualizarControlesUI();
        break;
      }

      case 'YT_PAUSE': {
        if (!wtState.open) break;
        wtState.isPlaying = false;
        if (Number.isFinite(Number(pacote.currentTime))) {
          wtState.currentTime = Math.max(0, Number(pacote.currentTime));
        }
        wtState.updatedAt = Number(pacote.updatedAt) || Date.now();
        aplicarVideoNoPlayer(wtState.videoId, wtState.currentTime, false);
        atualizarControlesUI();
        break;
      }

      case 'YT_SEEK': {
        if (!wtState.open) break;
        const destino = Math.max(0, Number(pacote.currentTime) || 0);
        wtState.currentTime = destino;
        wtState.updatedAt = Number(pacote.updatedAt) || Date.now();
        if (typeof pacote.isPlaying === 'boolean') wtState.isPlaying = pacote.isPlaying;
        aplicarVideoNoPlayer(wtState.videoId, wtState.currentTime, wtState.isPlaying);
        atualizarControlesUI();
        break;
      }

      case 'YT_QUEUE_SYNC': {
        if (Array.isArray(pacote.queue)) wtState.queue = pacote.queue.slice(0, 50);
        if (Number.isFinite(Number(pacote.queueIndex))) wtState.queueIndex = Number(pacote.queueIndex);
        if (typeof pacote.allowAllControl === 'boolean') wtState.allowAllControl = pacote.allowAllControl;
        renderFila();
        atualizarControlesUI();
        break;
      }

      case 'YT_CLOSE': {
        fecharPalcoLocal();
        break;
      }
    }
  }

  // ===== AÇÕES DO USUÁRIO =====
  async function abrirPalco() {
    // No Modo Discord, garante participação em um canal de voz se ainda não estiver em nenhum
    if (RPG.state.appMode === 'discord' && !RPG.state.voiceChannelId && RPG.groups) {
      const grp = RPG.groups.getGrupoAtivo();
      const primVoz = grp && grp.channels.find((c) => c.type === 'voice');
      if (primVoz) await RPG.groups.entrarCanalVoz(primVoz.id);
    }

    wtState.open = true;
    wtState.voiceChannelId = canalAtual();
    activeStageTab = 'youtube';
    garantirApiYouTube();
    renderTudo();

    const inp = document.getElementById('wt-url-input');
    if (inp) setTimeout(() => inp.focus(), 60);
  }

  function fecharPalcoLocal() {
    if (autoSkipTimer) { clearTimeout(autoSkipTimer); autoSkipTimer = null; }
    wtState.open = false;
    wtState.isPlaying = false;
    wtState.videoId = '';
    wtState.titulo = '';
    wtState.currentTime = 0;
    mostrarAvisoErroEmbed('', '');
    if (ytReady && ytPlayer && typeof ytPlayer.stopVideo === 'function') {
      try {
        ignorarEventosAte = Date.now() + 800;
        ytPlayer.stopVideo();
      } catch (e) {}
    }
    renderTudo();
  }

  function fecharPalco(propagar = true) {
    if (propagar && !podeControlar()) {
      // Espectador fecha apenas localmente se não tiver permissão
      fecharPalcoLocal();
      return;
    }
    const canal = wtState.voiceChannelId || canalAtual();
    fecharPalcoLocal();
    if (propagar) {
      emitirEvento('YT_CLOSE', { voiceChannelId: canal });
    }
  }

  function reproduzirLink(rawUrl, tituloOpcional = '') {
    if (!podeControlar()) return false;
    const vid = extrairVideoId(rawUrl);
    const err = document.getElementById('wt-input-error');
    if (!vid) {
      if (err) {
        err.textContent = 'Link do YouTube inválido. Use youtube.com/watch?v=..., youtu.be/..., shorts/ ou embed/.';
        err.classList.remove('hidden');
      }
      return false;
    }
    if (err) { err.textContent = ''; err.classList.add('hidden'); }

    const tit = String(tituloOpcional || '').trim().slice(0, 80) || `Vídeo ${vid}`;
    const item = {
      id: 'ytq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      videoId: vid,
      titulo: tit,
      addedBy: RPG.getNome ? RPG.getNome() : 'Membro'
    };

    const idxExist = wtState.queue.findIndex((q) => q.videoId === vid);
    if (idxExist >= 0) {
      wtState.queueIndex = idxExist;
    } else {
      wtState.queue.push(item);
      wtState.queueIndex = wtState.queue.length - 1;
    }

    wtState.open = true;
    wtState.voiceChannelId = canalAtual();
    wtState.videoId = vid;
    wtState.titulo = wtState.queue[wtState.queueIndex].titulo;
    wtState.isPlaying = true;
    wtState.currentTime = 0;
    wtState.updatedAt = Date.now();
    activeStageTab = 'youtube';

    aplicarVideoNoPlayer(vid, 0, true);
    emitirEvento('YT_LOAD', obterSnapshot());
    renderTudo();
    return true;
  }

  function adicionarAFila(rawUrl, tituloOpcional = '') {
    if (!podeControlar()) return false;
    const vid = extrairVideoId(rawUrl);
    const err = document.getElementById('wt-input-error');
    if (!vid) {
      if (err) {
        err.textContent = 'Link do YouTube inválido para adicionar à fila.';
        err.classList.remove('hidden');
      }
      return false;
    }
    if (err) { err.textContent = ''; err.classList.add('hidden'); }

    const item = {
      id: 'ytq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      videoId: vid,
      titulo: String(tituloOpcional || '').trim().slice(0, 80) || `Vídeo ${vid}`,
      addedBy: RPG.getNome ? RPG.getNome() : 'Membro'
    };
    wtState.queue.push(item);

    // Se nenhum vídeo estava tocando ainda, já inicia este item
    if (!wtState.videoId) {
      wtState.open = true;
      wtState.voiceChannelId = canalAtual();
      wtState.queueIndex = wtState.queue.length - 1;
      wtState.videoId = item.videoId;
      wtState.titulo = item.titulo;
      wtState.isPlaying = true;
      wtState.currentTime = 0;
      wtState.updatedAt = Date.now();
      activeStageTab = 'youtube';
      aplicarVideoNoPlayer(item.videoId, 0, true);
      emitirEvento('YT_LOAD', obterSnapshot());
    } else {
      emitirEvento('YT_QUEUE_SYNC', {
        queue: wtState.queue,
        queueIndex: wtState.queueIndex,
        allowAllControl: wtState.allowAllControl
      });
    }
    renderTudo();
    return true;
  }

  function removerDaFila(itemId) {
    if (!podeControlar()) return;
    const idx = wtState.queue.findIndex((q) => q.id === itemId);
    if (idx < 0) return;
    wtState.queue.splice(idx, 1);
    if (idx < wtState.queueIndex) wtState.queueIndex--;
    else if (idx === wtState.queueIndex) {
      if (wtState.queueIndex >= wtState.queue.length) wtState.queueIndex = wtState.queue.length - 1;
    }
    emitirEvento('YT_QUEUE_SYNC', {
      queue: wtState.queue,
      queueIndex: wtState.queueIndex,
      allowAllControl: wtState.allowAllControl
    });
    renderFila();
    atualizarControlesUI();
  }

  function tocarIndiceFila(idx) {
    if (!podeControlar()) return;
    if (idx < 0 || idx >= wtState.queue.length) return;
    const item = wtState.queue[idx];
    wtState.queueIndex = idx;
    wtState.videoId = item.videoId;
    wtState.titulo = item.titulo;
    wtState.isPlaying = true;
    wtState.currentTime = 0;
    wtState.updatedAt = Date.now();
    aplicarVideoNoPlayer(item.videoId, 0, true);
    emitirEvento('YT_LOAD', obterSnapshot());
    renderTudo();
  }

  function anteriorDaFila() {
    if (wtState.queueIndex > 0) tocarIndiceFila(wtState.queueIndex - 1);
  }

  function proximoDaFila() {
    if (wtState.queueIndex < wtState.queue.length - 1) tocarIndiceFila(wtState.queueIndex + 1);
  }

  function alternarPlayPause() {
    if (!podeControlar() || !wtState.videoId) return;
    const t = estimarTempoAtual();
    wtState.currentTime = t;
    wtState.updatedAt = Date.now();
    wtState.isPlaying = !wtState.isPlaying;
    aplicarVideoNoPlayer(wtState.videoId, t, wtState.isPlaying);
    emitirEvento(wtState.isPlaying ? 'YT_PLAY' : 'YT_PAUSE', { currentTime: t });
    atualizarControlesUI();
  }

  function buscarTempo(seg) {
    if (!podeControlar() || !wtState.videoId) return;
    const t = Math.max(0, Number(seg) || 0);
    wtState.currentTime = t;
    wtState.updatedAt = Date.now();
    aplicarVideoNoPlayer(wtState.videoId, t, wtState.isPlaying);
    emitirEvento('YT_SEEK', { currentTime: t, isPlaying: wtState.isPlaying });
    atualizarControlesUI();
  }

  function sincronizarAgora() {
    if (podeControlar() && wtState.videoId) {
      const t = estimarTempoAtual();
      wtState.currentTime = t;
      wtState.updatedAt = Date.now();
      emitirEvento('YT_LOAD', obterSnapshot());
      return;
    }
    emitirEvento('YT_SYNC_REQUEST', { voiceChannelId: canalAtual() });
  }

  function definirTodosPodemControlar(permitir) {
    if (!ehDonoOuMestre()) return;
    wtState.allowAllControl = !!permitir;
    emitirEvento('YT_QUEUE_SYNC', {
      queue: wtState.queue,
      queueIndex: wtState.queueIndex,
      allowAllControl: wtState.allowAllControl
    });
    atualizarControlesUI();
  }

  function aoTrocarCanalVoz(novoCanalId) {
    if (RPG.state.appMode !== 'discord') return;
    if (wtState.open && wtState.voiceChannelId && wtState.voiceChannelId !== novoCanalId) {
      fecharPalcoLocal();
    }
    if (novoCanalId && RPG.net && RPG.net.enviarParaTodos) {
      RPG.net.enviarParaTodos({ tipo: 'YT_SYNC_REQUEST', voiceChannelId: novoCanalId });
    }
  }

  function aoMudarModoApp(modoApp) {
    const stageEl = document.getElementById('dc-watch-stage');
    const dcHost = document.getElementById('dc-media-stage');
    const rpgSlot = document.getElementById('rpg-watch-slot');
    const rpgWrap = document.getElementById('rpg-watch-viewer');
    if (!stageEl || !dcHost || !rpgSlot || !rpgWrap) return;

    if (modoApp === 'discord') {
      if (stageEl.parentNode !== dcHost) dcHost.appendChild(stageEl);
      rpgWrap.classList.add('hidden');
    } else {
      if (stageEl.parentNode !== rpgSlot) rpgSlot.appendChild(stageEl);
    }
    sincronizarPalcoCompartilhado();
  }

  // ===== CONVIVÊNCIA COM TRANSMISSÃO DE TELA (ABAS 🖥️ Tela / ▶️ YouTube) =====
  function selecionarAbaPalco(aba) {
    activeStageTab = aba === 'youtube' ? 'youtube' : 'screen';
    sincronizarPalcoCompartilhado();
  }

  function sincronizarPalcoCompartilhado() {
    const modoDiscord = RPG.state.appMode === 'discord';
    const telaAtiva = !!(RPG.screenshare && RPG.screenshare.getActiveViewer && RPG.screenshare.getActiveViewer());
    const ytAtivo = !!wtState.open;

    const tabs = document.getElementById('dc-stage-tabs');
    const tabScr = document.getElementById('dc-tab-stage-screen');
    const tabYt = document.getElementById('dc-tab-stage-youtube');
    const placeholder = document.getElementById('dc-stage-placeholder');
    const screenStage = document.getElementById('dc-screen-stage');
    const watchStage = document.getElementById('dc-watch-stage');
    const rpgWatchWrap = document.getElementById('rpg-watch-viewer');

    if (modoDiscord) {
      if (rpgWatchWrap) rpgWatchWrap.classList.add('hidden');
      const ambos = telaAtiva && ytAtivo;
      if (tabs) tabs.classList.toggle('hidden', !ambos);

      if (ambos) {
        if (tabScr) tabScr.className = activeStageTab === 'screen' ? 'btn-amber btn-xs' : 'btn-sec btn-xs';
        if (tabYt) tabYt.className = activeStageTab === 'youtube' ? 'btn-amber btn-xs' : 'btn-sec btn-xs';
        if (screenStage) screenStage.classList.toggle('hidden', activeStageTab !== 'screen');
        if (watchStage) watchStage.classList.toggle('hidden', activeStageTab !== 'youtube');
        if (placeholder) placeholder.classList.add('hidden');
      } else if (ytAtivo) {
        if (screenStage) screenStage.classList.add('hidden');
        if (watchStage) watchStage.classList.remove('hidden');
        if (placeholder) placeholder.classList.add('hidden');
      } else if (telaAtiva) {
        if (watchStage) watchStage.classList.add('hidden');
        if (screenStage) screenStage.classList.remove('hidden');
        if (placeholder) placeholder.classList.add('hidden');
      } else {
        if (watchStage) watchStage.classList.add('hidden');
        if (screenStage) screenStage.classList.add('hidden');
        if (placeholder) placeholder.classList.remove('hidden');
      }
    } else {
      if (tabs) tabs.classList.add('hidden');
      if (rpgWatchWrap) rpgWatchWrap.classList.toggle('hidden', !ytAtivo);
      if (watchStage) watchStage.classList.toggle('hidden', !ytAtivo);
    }
  }

  function renderFila() {
    const lista = document.getElementById('wt-queue-list');
    const count = document.getElementById('wt-queue-count');
    if (count) count.textContent = String(wtState.queue.length);
    if (!lista) return;

    lista.innerHTML = '';
    if (!wtState.queue.length) {
      lista.innerHTML = '<div class="wt-queue-empty">Fila vazia. Cole um link do YouTube acima.</div>';
      return;
    }

    const ctrl = podeControlar();
    wtState.queue.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'wt-queue-item' + (idx === wtState.queueIndex ? ' ativo' : '');

      const btnPlay = document.createElement('button');
      btnPlay.type = 'button';
      btnPlay.className = 'wt-queue-play';
      btnPlay.disabled = !ctrl;
      btnPlay.innerHTML = `<span>${idx === wtState.queueIndex ? '▶' : `${idx + 1}.`}</span> <span class="wt-q-title">${RPG.esc(item.titulo)}</span>`;
      btnPlay.onclick = () => tocarIndiceFila(idx);
      row.appendChild(btnPlay);

      if (ctrl) {
        const btnDel = document.createElement('button');
        btnDel.type = 'button';
        btnDel.className = 'wt-queue-del';
        btnDel.title = 'Remover da fila';
        btnDel.textContent = '✖';
        btnDel.onclick = () => removerDaFila(item.id);
        row.appendChild(btnDel);
      }
      lista.appendChild(row);
    });
  }

  function atualizarControlesUI() {
    const ctrl = podeControlar();
    const dono = ehDonoOuMestre();

    const inpUrl = document.getElementById('wt-url-input');
    const btnPlayUrl = document.getElementById('wt-btn-play-url');
    const btnAddQ = document.getElementById('wt-btn-add-queue');
    const btnToggle = document.getElementById('wt-btn-playpause');
    const btnPrev = document.getElementById('wt-btn-prev');
    const btnNext = document.getElementById('wt-btn-next');
    const seek = document.getElementById('wt-seek');
    const chkAllWrap = document.getElementById('wt-allow-all-wrap');
    const chkAll = document.getElementById('wt-allow-all');
    const titleEl = document.getElementById('wt-video-title');
    const permHint = document.getElementById('wt-perm-hint');

    if (inpUrl) inpUrl.disabled = !ctrl;
    if (btnPlayUrl) btnPlayUrl.disabled = !ctrl;
    if (btnAddQ) btnAddQ.disabled = !ctrl;
    if (btnToggle) {
      btnToggle.disabled = !ctrl || !wtState.videoId;
      btnToggle.textContent = wtState.isPlaying ? '⏸️ Pausar' : '▶️ Play';
    }
    if (btnPrev) btnPrev.disabled = !ctrl || wtState.queueIndex <= 0;
    if (btnNext) btnNext.disabled = !ctrl || wtState.queueIndex >= wtState.queue.length - 1;
    if (seek) seek.disabled = !ctrl || !wtState.videoId;

    if (chkAllWrap) chkAllWrap.classList.toggle('hidden', !(dono && RPG.state.appMode === 'discord'));
    if (chkAll) chkAll.checked = !!wtState.allowAllControl;

    if (titleEl) {
      titleEl.textContent = wtState.videoId
        ? (wtState.titulo || `YouTube (${wtState.videoId})`)
        : 'Cole um link do YouTube para assistir junto';
    }
    if (permHint) {
      permHint.classList.toggle('hidden', ctrl);
      permHint.textContent = RPG.state.appMode === 'discord'
        ? '🔒 Somente o dono do grupo controla o vídeo (volume individual liberado).'
        : '🔒 Somente o Mestre controla o vídeo (volume individual liberado).';
    }

    aplicarVolumeLocal();
  }

  function renderTudo() {
    renderFila();
    atualizarControlesUI();
    sincronizarPalcoCompartilhado();
  }

  function init() {
    carregarPrefs();

    const btnDcOpen = document.getElementById('dc-stage-btn-youtube');
    const btnRpgOpen = document.getElementById('btn-rpg-watch-yt');
    if (btnDcOpen) btnDcOpen.onclick = () => abrirPalco();
    if (btnRpgOpen) btnRpgOpen.onclick = () => abrirPalco();

    const tabScr = document.getElementById('dc-tab-stage-screen');
    const tabYt = document.getElementById('dc-tab-stage-youtube');
    if (tabScr) tabScr.onclick = () => selecionarAbaPalco('screen');
    if (tabYt) tabYt.onclick = () => selecionarAbaPalco('youtube');

    const inpUrl = document.getElementById('wt-url-input');
    const btnPlayUrl = document.getElementById('wt-btn-play-url');
    const btnAddQ = document.getElementById('wt-btn-add-queue');
    if (btnPlayUrl) {
      btnPlayUrl.onclick = () => {
        if (inpUrl && reproduzirLink(inpUrl.value)) inpUrl.value = '';
      };
    }
    if (btnAddQ) {
      btnAddQ.onclick = () => {
        if (inpUrl && adicionarAFila(inpUrl.value)) inpUrl.value = '';
      };
    }
    if (inpUrl) {
      inpUrl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && reproduzirLink(inpUrl.value)) inpUrl.value = '';
      });
    }

    const btnPlayPause = document.getElementById('wt-btn-playpause');
    const btnPrev = document.getElementById('wt-btn-prev');
    const btnNext = document.getElementById('wt-btn-next');
    const btnSync = document.getElementById('wt-btn-sync');
    const btnClose = document.getElementById('wt-btn-close');
    const chkAll = document.getElementById('wt-allow-all');
    const seek = document.getElementById('wt-seek');
    const slVol = document.getElementById('wt-volume');
    const btnMute = document.getElementById('wt-btn-mute');

    if (btnPlayPause) btnPlayPause.onclick = alternarPlayPause;
    if (btnPrev) btnPrev.onclick = anteriorDaFila;
    if (btnNext) btnNext.onclick = proximoDaFila;
    if (btnSync) btnSync.onclick = sincronizarAgora;
    if (btnClose) btnClose.onclick = () => fecharPalco(true);
    if (chkAll) chkAll.onchange = () => definirTodosPodemControlar(chkAll.checked);

    if (seek) {
      seek.addEventListener('mousedown', () => { arrastandoSeek = true; });
      seek.addEventListener('touchstart', () => { arrastandoSeek = true; }, { passive: true });
      seek.addEventListener('change', () => {
        arrastandoSeek = false;
        buscarTempo(Number(seek.value));
      });
    }

    if (slVol) {
      slVol.oninput = () => {
        prefs.volume = Math.max(0, Math.min(100, Number(slVol.value) || 0));
        prefs.muted = prefs.volume === 0;
        salvarPrefs();
        aplicarVolumeLocal();
      };
    }
    if (btnMute) {
      btnMute.onclick = () => {
        prefs.muted = !prefs.muted;
        salvarPrefs();
        aplicarVolumeLocal();
      };
    }

    // Atualiza barra de tempo suavemente enquanto o vídeo está aberto
    setInterval(() => {
      if (!wtState.open || !wtState.videoId || arrastandoSeek) return;
      const seekEl = document.getElementById('wt-seek');
      const timeEl = document.getElementById('wt-time');
      let dur = 0;
      if (ytReady && ytPlayer && typeof ytPlayer.getDuration === 'function') {
        try { dur = ytPlayer.getDuration() || 0; } catch (e) {}
      }
      const cur = estimarTempoAtual();
      if (seekEl && dur > 0) {
        seekEl.max = String(Math.floor(dur));
        seekEl.value = String(Math.min(Math.floor(dur), Math.floor(cur)));
      }
      if (timeEl) {
        timeEl.textContent = `${formatarTempo(cur)} / ${formatarTempo(dur)}`;
      }
    }, 500);

    renderTudo();
  }

  return {
    init,
    extrairVideoId,
    abrirPalco,
    fecharPalco,
    reproduzirLink,
    adicionarAFila,
    removerDaFila,
    tocarIndiceFila,
    anteriorDaFila,
    proximoDaFila,
    alternarPlayPause,
    buscarTempo,
    sincronizarAgora,
    definirTodosPodemControlar,
    receberPacoteP2P,
    obterSnapshot,
    enviarEstadoParaPeer,
    aoTrocarCanalVoz,
    aoMudarModoApp,
    selecionarAbaPalco,
    sincronizarPalcoCompartilhado,
    podeControlar,
    tratarErroPlayer,
    getState: () => Object.assign({}, wtState, { queue: wtState.queue.slice() }),
    getActiveStageTab: () => activeStageTab,
    getPrefs: () => Object.assign({}, prefs)
  };
})();
