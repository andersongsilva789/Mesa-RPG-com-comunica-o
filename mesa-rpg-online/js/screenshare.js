window.RPG = window.RPG || {};

window.RPG.screenshare = (function () {
  const STORAGE_KEY = 'rpg_screenshare_prefs';

  const PRESETS = {
    '720p30': {
      id: '720p30',
      label: '720p · 30fps',
      desc: 'Leve / Recomendado',
      width: 1280,
      height: 720,
      fps: 30,
      maxBitrate: 2500000
    },
    '720p60': {
      id: '720p60',
      label: '720p · 60fps',
      desc: 'Fluido para jogos',
      width: 1280,
      height: 720,
      fps: 60,
      maxBitrate: 4000000
    },
    '1080p60': {
      id: '1080p60',
      label: '1080p · 60fps',
      desc: 'Alta qualidade',
      width: 1920,
      height: 1080,
      fps: 60,
      maxBitrate: 6500000
    }
  };

  let prefs = {
    quality: '720p30',
    includeAudio: false,
    viewerVolume: 80,
    viewerMuted: false
  };

  let sourcesCache = [];
  let selectedSourceId = '';
  let localStream = null;
  let localMeta = null;

  // Transmissão sendo exibida no palco (pode ser local ou de um peer remoto)
  let activeViewer = null; // { peerId, stream, ownerName, qualityLabel, isLocal }
  // Transmissões anunciadas no mesmo canal que o usuário recolheu para poupar banda
  let liveBroadcasters = new Map(); // peerId -> { peerId, ownerName, qualityLabel, voiceChannelId }
  let ocultosPeloUsuario = new Set(); // peerIds que o usuário clicou em "Recolher / Parar de assistir"

  function carregarPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p && typeof p === 'object') {
        if (p.quality && PRESETS[p.quality]) prefs.quality = p.quality;
        if (typeof p.includeAudio === 'boolean') prefs.includeAudio = p.includeAudio;
        if (Number.isFinite(Number(p.viewerVolume))) {
          prefs.viewerVolume = Math.max(0, Math.min(100, Math.round(Number(p.viewerVolume))));
        }
        if (typeof p.viewerMuted === 'boolean') prefs.viewerMuted = p.viewerMuted;
      }
    } catch (e) {}
  }

  function salvarPrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (e) {}
  }

  function estaNoElectronComCapturer() {
    return typeof window.mesaDesktop?.getScreenSources === 'function';
  }

  function podeTransmitirNesteDispositivo() {
    if (estaNoElectronComCapturer()) return true;
    const plat = typeof window.Capacitor?.getPlatform === 'function' ? window.Capacitor.getPlatform() : '';
    if (plat === 'android' || plat === 'ios') return false;
    if (/android|iphone|ipad|ipod/i.test(navigator.userAgent || '')) return false;
    return typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  }

  function contarEspectadoresNoCanal() {
    const participantes = RPG.state.participantes || {};
    const meuId = RPG.state.peerId;
    const modoDiscord = RPG.state.appMode === 'discord';
    const meuCanal = RPG.state.voiceChannelId || '';
    let count = 0;
    Object.entries(participantes).forEach(([pid, info]) => {
      if (!info || (meuId && pid === meuId)) return;
      if (modoDiscord) {
        if (meuCanal && info.naVoz && info.voiceChannelId === meuCanal) count++;
      } else {
        count++;
      }
    });
    return count;
  }

  function atualizarAvisoMesh() {
    const warn = document.getElementById('ss-mesh-warning');
    if (!warn) return;
    const espectadores = contarEspectadoresNoCanal();
    const mostrar = prefs.quality === '1080p60' && espectadores >= 4;
    warn.classList.toggle('hidden', !mostrar);
    if (mostrar) {
      warn.textContent = `⚠️ Atenção: em 1080p · 60fps com ${espectadores} espectadores no canal, o modo P2P Mesh multiplica o uso do seu upload. Considere 720p · 30fps se notar travamentos.`;
    }
  }

  function atualizarBotoesTransmissao() {
    const ativo = !!localStream;
    const suportaEnvio = podeTransmitirNesteDispositivo();
    const avisoMobile = document.getElementById('ss-mobile-viewer-hint');
    if (avisoMobile) avisoMobile.classList.toggle('hidden', suportaEnvio);

    const botoes = [
      document.getElementById('dc-btn-screenshare'),
      document.getElementById('dc-stage-btn-screenshare'),
      document.getElementById('btn-rpg-screenshare')
    ];
    botoes.forEach((btn) => {
      if (!btn) return;
      if (!suportaEnvio && !ativo) {
        btn.disabled = true;
        btn.classList.add('ss-unavailable-mobile');
        btn.title = 'Transmissão disponível no PC; você pode assistir normalmente';
        if (btn.id === 'dc-stage-btn-screenshare') {
          btn.textContent = '🖥️ Só no PC (Assistir OK)';
          btn.className = 'btn-sec btn-xs ss-unavailable-mobile';
        } else if (btn.id === 'btn-rpg-screenshare') {
          btn.textContent = '🖥️ PC';
          btn.className = 'btn-sec btn-xs ss-unavailable-mobile';
        } else {
          btn.textContent = '🖥️';
          btn.className = 'btn-sec btn-xs ss-unavailable-mobile';
        }
        return;
      }

      btn.disabled = false;
      btn.classList.remove('ss-unavailable-mobile');
      if (btn.id === 'dc-btn-screenshare') {
        btn.textContent = ativo ? '⏹️' : '🖥️';
        btn.title = ativo ? 'Parar Transmissão de Tela' : 'Transmitir Tela';
        btn.className = ativo ? 'btn-red btn-xs' : 'btn-sec btn-xs';
      } else if (btn.id === 'btn-rpg-screenshare') {
        btn.textContent = ativo ? '⏹️ Parar Tela' : '🖥️ Tela';
        btn.title = ativo ? 'Parar Transmissão de Tela' : 'Transmitir Tela para a mesa';
        btn.className = ativo ? 'btn-red btn-xs' : 'btn-sec btn-xs';
      } else {
        btn.textContent = ativo ? '⏹️ Parar Transmissão' : '🖥️ Transmitir Tela';
        btn.className = ativo ? 'btn-red btn-xs' : 'btn-amber btn-xs';
      }
    });
  }

  function renderFontesModal() {
    const gridScreens = document.getElementById('ss-screens-grid');
    const gridWindows = document.getElementById('ss-windows-grid');
    const webNote = document.getElementById('ss-web-note');
    const btnStart = document.getElementById('ss-btn-start');
    if (!gridScreens || !gridWindows) return;

    const temElectron = estaNoElectronComCapturer();
    if (webNote) webNote.classList.toggle('hidden', temElectron);

    if (!temElectron) {
      gridScreens.innerHTML = '<div class="ss-empty">No navegador, clique em "Iniciar Transmissão" para abrir o seletor nativo de telas/janelas.</div>';
      gridWindows.innerHTML = '';
      if (btnStart) btnStart.disabled = false;
      return;
    }

    const telas = sourcesCache.filter((s) => s.kind === 'screen');
    const janelas = sourcesCache.filter((s) => s.kind !== 'screen');

    if (!selectedSourceId && sourcesCache.length) {
      selectedSourceId = (telas[0] || sourcesCache[0]).id;
    } else if (selectedSourceId && !sourcesCache.some((s) => s.id === selectedSourceId)) {
      selectedSourceId = sourcesCache.length ? sourcesCache[0].id : '';
    }

    const renderLista = (container, lista, vazioTxt) => {
      container.innerHTML = '';
      if (!lista.length) {
        container.innerHTML = `<div class="ss-empty">${vazioTxt}</div>`;
        return;
      }
      lista.forEach((src) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'ss-source-card' + (src.id === selectedSourceId ? ' ativo' : '');
        card.dataset.sourceId = src.id;
        card.innerHTML = `
          <div class="ss-thumb-wrap">
            ${src.thumbnail ? `<img src="${src.thumbnail}" alt="${RPG.esc(src.name)}" />` : '<div class="ss-thumb-fallback">🖥️</div>'}
          </div>
          <span class="ss-source-name" title="${RPG.esc(src.name)}">${RPG.esc(src.name)}</span>
        `;
        card.onclick = () => {
          selectedSourceId = src.id;
          renderFontesModal();
        };
        container.appendChild(card);
      });
    };

    renderLista(gridScreens, telas, 'Nenhum monitor encontrado.');
    renderLista(gridWindows, janelas, 'Nenhuma janela aberta disponível.');
    if (btnStart) btnStart.disabled = !selectedSourceId;
  }

  async function atualizarListaFontes() {
    const errEl = document.getElementById('ss-modal-error');
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
    if (!estaNoElectronComCapturer()) {
      sourcesCache = [];
      renderFontesModal();
      return [];
    }
    try {
      const lista = await window.mesaDesktop?.getScreenSources?.();
      sourcesCache = Array.isArray(lista) ? lista : [];
    } catch (e) {
      sourcesCache = [];
    }
    renderFontesModal();
    return sourcesCache;
  }

  function renderPresetsModal() {
    document.querySelectorAll('[data-ss-quality]').forEach((btn) => {
      const ativo = btn.dataset.ssQuality === prefs.quality;
      btn.classList.toggle('ativo', ativo);
      btn.className = (ativo ? 'btn-amber' : 'btn-sec') + ' ss-quality-btn' + (ativo ? ' ativo' : '');
    });
    const chkAudio = document.getElementById('ss-chk-audio');
    if (chkAudio) chkAudio.checked = !!prefs.includeAudio;
    atualizarAvisoMesh();
  }

  async function abrirModal() {
    // Se já estiver transmitindo, clicar no botão encerra imediatamente
    if (localStream) {
      pararTransmissao(true);
      return;
    }

    if (!podeTransmitirNesteDispositivo()) {
      notificarMensagemDiscreta('📱 Transmissão disponível no PC; você pode assistir normalmente.');
      return;
    }

    // No Modo Discord, garante que o usuário esteja em um canal de voz (ou entra no primeiro canal automaticamente)
    if (RPG.state.appMode === 'discord' && !RPG.state.voiceChannelId && RPG.groups) {
      const grp = RPG.groups.getGrupoAtivo();
      const primVoz = grp && grp.channels.find((c) => c.type === 'voice');
      if (primVoz) {
        await RPG.groups.entrarCanalVoz(primVoz.id);
      }
    }

    const modal = document.getElementById('screenshare-modal');
    if (!modal) return;
    renderPresetsModal();
    modal.classList.remove('hidden');
    await atualizarListaFontes();
  }

  function fecharModal() {
    const modal = document.getElementById('screenshare-modal');
    if (modal) modal.classList.add('hidden');
  }

  async function capturarStreamTela(sourceId, preset, includeAudio) {
    let audioFallbackAviso = false;

    const tentarGetDisplayMedia = async (comAudio) => {
      if (estaNoElectronComCapturer() && typeof window.mesaDesktop?.prepareScreenSource === 'function') {
        await window.mesaDesktop.prepareScreenSource({ sourceId, includeAudio: comAudio });
      }
      if (typeof navigator.mediaDevices?.getDisplayMedia !== 'function') {
        throw new Error('Captura de tela indisponível neste dispositivo.');
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: preset.width, max: preset.width },
          height: { ideal: preset.height, max: preset.height },
          frameRate: { ideal: preset.fps, max: preset.fps }
        },
        audio: comAudio
      });
      return stream;
    };

    const tentarChromeDesktop = async (comAudio) => {
      const constraints = {
        audio: comAudio
          ? {
            mandatory: {
              chromeMediaSource: 'desktop',
              chromeMediaSourceId: sourceId
            }
          }
          : false,
        video: {
          mandatory: {
            chromeMediaSource: 'desktop',
            chromeMediaSourceId: sourceId,
            maxWidth: preset.width,
            maxHeight: preset.height,
            maxFrameRate: preset.fps
          }
        }
      };
      return await navigator.mediaDevices.getUserMedia(constraints);
    };

    const capturarTentativa = async (comAudio) => {
      if (estaNoElectronComCapturer() && sourceId) {
        if (navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function') {
          try {
            return await tentarGetDisplayMedia(comAudio);
          } catch (e) {
            return await tentarChromeDesktop(comAudio);
          }
        }
        return await tentarChromeDesktop(comAudio);
      }
      return await tentarGetDisplayMedia(comAudio);
    };

    let stream = null;
    if (includeAudio) {
      try {
        stream = await capturarTentativa(true);
      } catch (e) {
        // Fallback automático para vídeo apenas (sem derrubar a transmissão)
        audioFallbackAviso = true;
        stream = await capturarTentativa(false);
      }
    } else {
      stream = await capturarTentativa(false);
    }

    // Aplica constraints de FPS/resolução na track de vídeo quando suportado
    const vTrack = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
    if (vTrack && typeof vTrack.applyConstraints === 'function') {
      try {
        await vTrack.applyConstraints({
          width: { max: preset.width },
          height: { max: preset.height },
          frameRate: { ideal: preset.fps, max: preset.fps }
        });
      } catch (e) {}
    }

    return { stream, audioFallbackAviso };
  }

  async function iniciarTransmissao() {
    const errEl = document.getElementById('ss-modal-error');
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }

    const preset = PRESETS[prefs.quality] || PRESETS['720p30'];
    try {
      const { stream, audioFallbackAviso } = await capturarStreamTela(selectedSourceId, preset, !!prefs.includeAudio);
      if (!stream || !stream.getVideoTracks().length) {
        throw new Error('Nenhuma faixa de vídeo foi capturada.');
      }

      fecharModal();
      ativarStreamLocal(stream, preset);

      if (audioFallbackAviso) {
        notificarMensagemDiscreta('⚠️ Áudio do sistema indisponível nesta captura — transmitindo apenas vídeo.');
      }
    } catch (err) {
      if (errEl) {
        errEl.textContent = '❌ Não foi possível iniciar a transmissão: ' + (err && err.message ? err.message : err);
        errEl.classList.remove('hidden');
      }
    }
  }

  function ativarStreamLocal(stream, preset) {
    pararTransmissao(false);

    const p = preset || PRESETS[prefs.quality] || PRESETS['720p30'];
    const meuId = RPG.state.peerId || 'local';
    const ownerName = RPG.getNome ? RPG.getNome() : 'Você';

    localStream = stream;
    localMeta = {
      kind: 'screen',
      peerId: meuId,
      ownerName,
      voiceChannelId: RPG.state.appMode === 'discord' ? (RPG.state.voiceChannelId || '') : '',
      qualityId: p.id,
      qualityLabel: p.label,
      width: p.width,
      height: p.height,
      fps: p.fps,
      maxBitrate: p.maxBitrate
    };

    // Se a janela compartilhada fechar ou o usuário parar pelo sistema, limpa automaticamente
    const vTrack = stream.getVideoTracks()[0];
    if (vTrack) {
      vTrack.onended = () => {
        pararTransmissao(true);
      };
    }

    activeViewer = {
      peerId: meuId,
      stream: localStream,
      ownerName,
      qualityLabel: p.label,
      isLocal: true
    };

    if (RPG.net && RPG.net.iniciarTransmissaoTela) {
      RPG.net.iniciarTransmissaoTela(localStream, localMeta);
    }

    atualizarBotoesTransmissao();
    renderPalcoVideo();
    notificarMensagemDiscreta(`🖥️ Você iniciou uma transmissão de tela (${p.label}).`);
  }

  function pararTransmissao(notificar = true) {
    const estavaAtivo = !!localStream;
    if (localStream) {
      try {
        localStream.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
      } catch (e) {}
    }
    localStream = null;
    localMeta = null;

    if (activeViewer && activeViewer.isLocal) {
      activeViewer = null;
    }

    if (estavaAtivo && RPG.net && RPG.net.pararTransmissaoTela) {
      RPG.net.pararTransmissaoTela(notificar);
    }

    atualizarBotoesTransmissao();
    renderPalcoVideo();
  }

  // ===== RECEBIMENTO E PALCO DE VÍDEO (ESPECTADORES) =====
  function registrarAnuncioRemoto(peerId, meta) {
    if (!peerId || !meta) return;
    liveBroadcasters.set(peerId, {
      peerId,
      ownerName: String(meta.ownerName || 'Participante').slice(0, 48),
      qualityLabel: String(meta.qualityLabel || '720p · 30fps').slice(0, 24),
      voiceChannelId: String(meta.voiceChannelId || '')
    });
    renderPalcoVideo();
  }

  function receberStreamRemota(peerId, stream, meta = {}) {
    if (!peerId || !stream) return;
    if (ocultosPeloUsuario.has(peerId)) return;

    const info = {
      peerId,
      ownerName: String(meta.ownerName || (RPG.state.participantes[peerId] && RPG.state.participantes[peerId].nome) || 'Participante').slice(0, 48),
      qualityLabel: String(meta.qualityLabel || '720p · 30fps').slice(0, 24),
      voiceChannelId: String(meta.voiceChannelId || '')
    };
    liveBroadcasters.set(peerId, info);

    activeViewer = {
      peerId,
      stream,
      ownerName: info.ownerName,
      qualityLabel: info.qualityLabel,
      isLocal: false
    };

    const vTrack = stream.getVideoTracks && stream.getVideoTracks()[0];
    if (vTrack) {
      vTrack.onended = () => limparStreamRemota(peerId);
    }

    renderPalcoVideo();
  }

  function limparStreamRemota(peerId) {
    if (!peerId) return;
    liveBroadcasters.delete(peerId);
    ocultosPeloUsuario.delete(peerId);
    if (activeViewer && !activeViewer.isLocal && activeViewer.peerId === peerId) {
      activeViewer = null;
    }
    renderPalcoVideo();
  }

  function aoTrocarCanalVoz(novoCanalId) {
    // No Modo Discord, trocar ou sair do canal de voz encerra a transmissão própria e limpa transmissão de outro canal
    if (RPG.state.appMode === 'discord') {
      if (localStream) {
        pararTransmissao(true);
      }
      if (activeViewer && !activeViewer.isLocal) {
        const info = liveBroadcasters.get(activeViewer.peerId);
        const canalRemoto = (info && info.voiceChannelId)
          || (RPG.state.participantes[activeViewer.peerId] && RPG.state.participantes[activeViewer.peerId].voiceChannelId)
          || '';
        if (!novoCanalId || canalRemoto !== novoCanalId) {
          activeViewer = null;
        }
      }
      ocultosPeloUsuario.clear();
    }
    renderPalcoVideo();
  }

  function recolherTransmissaoAtual() {
    if (!activeViewer) return;
    if (activeViewer.isLocal) {
      pararTransmissao(true);
      return;
    }
    const alvoPeer = activeViewer.peerId;
    ocultosPeloUsuario.add(alvoPeer);
    activeViewer = null;
    if (RPG.net && RPG.net.pararDeAssistirTela) {
      RPG.net.pararDeAssistirTela(alvoPeer);
    }
    renderPalcoVideo();
  }

  function voltarAssistir(peerId) {
    if (!peerId) return;
    ocultosPeloUsuario.delete(peerId);
    if (RPG.net && RPG.net.solicitarAssistirTela) {
      RPG.net.solicitarAssistirTela(peerId);
    }
    renderPalcoVideo();
  }

  function aplicarVolumeNoVideo(videoEl, isLocal) {
    if (!videoEl) return;
    if (isLocal) {
      // Preview local sempre mudo para evitar eco/microfonia
      videoEl.muted = true;
      videoEl.volume = 0;
      return;
    }
    videoEl.muted = !!prefs.viewerMuted || prefs.viewerVolume === 0;
    videoEl.volume = Math.max(0, Math.min(1, prefs.viewerVolume / 100));
    const outId = RPG.voiceSettings ? RPG.voiceSettings.getOutputDeviceId() : '';
    if (outId && typeof videoEl.setSinkId === 'function') {
      videoEl.setSinkId(outId).catch(() => {});
    }
  }

  function aplicarDispositivoSaida(deviceId) {
    [document.getElementById('dc-screen-video'), document.getElementById('rpg-screen-video')].forEach((vid) => {
      if (vid && typeof vid.setSinkId === 'function') {
        vid.setSinkId(deviceId || '').catch(() => {});
      }
    });
  }

  function atualizarControlesVolumeViewer() {
    const pares = [
      { sl: 'dc-screen-volume', lbl: 'dc-screen-vol-label', btn: 'dc-screen-mute', vid: 'dc-screen-video' },
      { sl: 'rpg-screen-volume', lbl: 'rpg-screen-vol-label', btn: 'rpg-screen-mute', vid: 'rpg-screen-video' }
    ];
    pares.forEach(({ sl, lbl, btn, vid }) => {
      const elSl = document.getElementById(sl);
      const elLbl = document.getElementById(lbl);
      const elBtn = document.getElementById(btn);
      const elVid = document.getElementById(vid);
      if (elSl) elSl.value = String(prefs.viewerVolume);
      if (elLbl) elLbl.textContent = prefs.viewerMuted ? 'Mudo' : `${prefs.viewerVolume}%`;
      if (elBtn) elBtn.textContent = (prefs.viewerMuted || prefs.viewerVolume === 0) ? '🔇' : '🔊';
      if (elVid && activeViewer) aplicarVolumeNoVideo(elVid, activeViewer.isLocal);
    });
  }

  function encontrarTransmissaoOcultaDisponivel() {
    const modoDiscord = RPG.state.appMode === 'discord';
    const meuCanal = RPG.state.voiceChannelId || '';
    for (const [pid, info] of liveBroadcasters.entries()) {
      if (!ocultosPeloUsuario.has(pid)) continue;
      if (modoDiscord && (!meuCanal || info.voiceChannelId !== meuCanal)) continue;
      return info;
    }
    return null;
  }

  function renderPalcoVideo() {
    const placeholder = document.getElementById('dc-stage-placeholder');
    const stageWrap = document.getElementById('dc-screen-stage');
    const dcVideo = document.getElementById('dc-screen-video');
    const dcOwner = document.getElementById('dc-screen-owner');
    const dcQual = document.getElementById('dc-screen-quality');
    const dcVolWrap = document.getElementById('dc-screen-vol-wrap');
    const dcHideBtn = document.getElementById('dc-screen-hide');
    const rejoinBar = document.getElementById('dc-screen-rejoin-bar');
    const rejoinTxt = document.getElementById('dc-screen-rejoin-text');
    const rejoinBtn = document.getElementById('dc-screen-rejoin-btn');

    const rpgViewer = document.getElementById('rpg-screen-viewer');
    const rpgVideo = document.getElementById('rpg-screen-video');
    const rpgOwner = document.getElementById('rpg-screen-owner');
    const rpgQual = document.getElementById('rpg-screen-quality');
    const rpgVolWrap = document.getElementById('rpg-screen-vol-wrap');
    const rpgRejoinBtn = document.getElementById('btn-rpg-screen-rejoin');

    const modoDiscord = RPG.state.appMode === 'discord';
    const oculta = encontrarTransmissaoOcultaDisponivel();

    if (activeViewer && activeViewer.stream) {
      // Modo Discord: exibe no palco central
      if (placeholder) placeholder.classList.add('hidden');
      if (stageWrap) stageWrap.classList.remove('hidden');
      if (rejoinBar) rejoinBar.classList.add('hidden');

      if (dcOwner) dcOwner.textContent = activeViewer.ownerName + (activeViewer.isLocal ? ' (sua tela)' : '');
      if (dcQual) dcQual.textContent = activeViewer.qualityLabel;
      if (dcVolWrap) dcVolWrap.classList.toggle('hidden', !!activeViewer.isLocal);
      if (dcHideBtn) {
        dcHideBtn.textContent = activeViewer.isLocal ? '⏹️ Parar' : '👁️ Parar de assistir';
      }

      if (dcVideo && modoDiscord) {
        if (dcVideo.srcObject !== activeViewer.stream) dcVideo.srcObject = activeViewer.stream;
        aplicarVolumeNoVideo(dcVideo, activeViewer.isLocal);
        dcVideo.play().catch(() => {});
      }

      // Modo RPG: exibe no visualizador compacto flutuante quando não está no Modo Discord
      if (rpgViewer) {
        rpgViewer.classList.toggle('hidden', modoDiscord);
        if (!modoDiscord && rpgVideo) {
          if (rpgVideo.srcObject !== activeViewer.stream) rpgVideo.srcObject = activeViewer.stream;
          aplicarVolumeNoVideo(rpgVideo, activeViewer.isLocal);
          rpgVideo.play().catch(() => {});
        }
      }
      if (rpgOwner) rpgOwner.textContent = activeViewer.ownerName + (activeViewer.isLocal ? ' (sua tela)' : '');
      if (rpgQual) rpgQual.textContent = activeViewer.qualityLabel;
      if (rpgVolWrap) rpgVolWrap.classList.toggle('hidden', !!activeViewer.isLocal);
      if (rpgRejoinBtn) rpgRejoinBtn.classList.add('hidden');
    } else {
      if (stageWrap) stageWrap.classList.add('hidden');
      if (placeholder) placeholder.classList.remove('hidden');
      if (dcVideo && dcVideo.srcObject) dcVideo.srcObject = null;

      if (rpgViewer) rpgViewer.classList.add('hidden');
      if (rpgVideo && rpgVideo.srcObject) rpgVideo.srcObject = null;

      if (rejoinBar) {
        rejoinBar.classList.toggle('hidden', !oculta);
        if (oculta && rejoinTxt && rejoinBtn) {
          rejoinTxt.textContent = `🔴 ${oculta.ownerName} está AO VIVO (${oculta.qualityLabel})`;
          rejoinBtn.onclick = () => voltarAssistir(oculta.peerId);
        }
      }
      if (rpgRejoinBtn) {
        rpgRejoinBtn.classList.toggle('hidden', !oculta || modoDiscord);
        if (oculta) {
          rpgRejoinBtn.textContent = `🔴 Assistir ${oculta.ownerName}`;
          rpgRejoinBtn.onclick = () => voltarAssistir(oculta.peerId);
        }
      }
    }

    atualizarBotoesTransmissao();
    atualizarControlesVolumeViewer();
    if (RPG.watchYt && RPG.watchYt.sincronizarPalcoCompartilhado) {
      RPG.watchYt.sincronizarPalcoCompartilhado();
    }
  }

  function alternarTelaCheia(elId) {
    const el = document.getElementById(elId);
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else if (typeof el.requestFullscreen === 'function') {
        el.requestFullscreen().catch(() => {});
      }
    } catch (e) {}
  }

  function notificarMensagemDiscreta(txt) {
    if (RPG.state.appMode === 'discord' && RPG.groups && RPG.groups.registrarMensagemCanal) {
      RPG.groups.registrarMensagemCanal({
        channelId: RPG.groups.getCanalTextoAtivoId(),
        autor: '🖥️ Transmissão',
        texto: txt,
        sistema: true
      }, false);
    } else if (RPG.logSistema) {
      RPG.logSistema(txt);
    }
  }

  function init() {
    carregarPrefs();

    const btnDcFoot = document.getElementById('dc-btn-screenshare');
    const btnDcStage = document.getElementById('dc-stage-btn-screenshare');
    const btnRpg = document.getElementById('btn-rpg-screenshare');
    if (btnDcFoot) btnDcFoot.onclick = () => abrirModal();
    if (btnDcStage) btnDcStage.onclick = () => abrirModal();
    if (btnRpg) btnRpg.onclick = () => abrirModal();

    const btnClose = document.getElementById('ss-modal-close');
    const btnCancel = document.getElementById('ss-btn-cancel');
    const btnRefresh = document.getElementById('ss-btn-refresh');
    const btnStart = document.getElementById('ss-btn-start');
    const chkAudio = document.getElementById('ss-chk-audio');

    if (btnClose) btnClose.onclick = fecharModal;
    if (btnCancel) btnCancel.onclick = fecharModal;
    if (btnRefresh) btnRefresh.onclick = () => atualizarListaFontes();
    if (btnStart) btnStart.onclick = () => iniciarTransmissao();
    if (chkAudio) {
      chkAudio.onchange = () => {
        prefs.includeAudio = !!chkAudio.checked;
        salvarPrefs();
      };
    }

    document.querySelectorAll('[data-ss-quality]').forEach((btn) => {
      btn.onclick = () => {
        const q = btn.dataset.ssQuality;
        if (PRESETS[q]) {
          prefs.quality = q;
          salvarPrefs();
          renderPresetsModal();
        }
      };
    });

    // Controles do palco Discord
    const dcFs = document.getElementById('dc-screen-fullscreen');
    const dcHide = document.getElementById('dc-screen-hide');
    const dcVol = document.getElementById('dc-screen-volume');
    const dcMute = document.getElementById('dc-screen-mute');
    if (dcFs) dcFs.onclick = () => alternarTelaCheia('dc-screen-stage');
    if (dcHide) dcHide.onclick = recolherTransmissaoAtual;
    if (dcVol) {
      dcVol.oninput = () => {
        prefs.viewerVolume = Math.max(0, Math.min(100, Number(dcVol.value) || 0));
        prefs.viewerMuted = prefs.viewerVolume === 0;
        salvarPrefs();
        atualizarControlesVolumeViewer();
      };
    }
    if (dcMute) {
      dcMute.onclick = () => {
        prefs.viewerMuted = !prefs.viewerMuted;
        salvarPrefs();
        atualizarControlesVolumeViewer();
      };
    }

    // Controles do visualizador no Modo RPG
    const rpgFs = document.getElementById('rpg-screen-fullscreen');
    const rpgHide = document.getElementById('rpg-screen-hide');
    const rpgVol = document.getElementById('rpg-screen-volume');
    const rpgMute = document.getElementById('rpg-screen-mute');
    if (rpgFs) rpgFs.onclick = () => alternarTelaCheia('rpg-screen-viewer');
    if (rpgHide) rpgHide.onclick = recolherTransmissaoAtual;
    if (rpgVol) {
      rpgVol.oninput = () => {
        prefs.viewerVolume = Math.max(0, Math.min(100, Number(rpgVol.value) || 0));
        prefs.viewerMuted = prefs.viewerVolume === 0;
        salvarPrefs();
        atualizarControlesVolumeViewer();
      };
    }
    if (rpgMute) {
      rpgMute.onclick = () => {
        prefs.viewerMuted = !prefs.viewerMuted;
        salvarPrefs();
        atualizarControlesVolumeViewer();
      };
    }

    atualizarBotoesTransmissao();
    renderPalcoVideo();
  }

  return {
    init,
    PRESETS,
    abrirModal,
    fecharModal,
    atualizarListaFontes,
    iniciarTransmissao,
    ativarStreamLocal,
    pararTransmissao,
    registrarAnuncioRemoto,
    receberStreamRemota,
    limparStreamRemota,
    aoTrocarCanalVoz,
    recolherTransmissaoAtual,
    voltarAssistir,
    aplicarDispositivoSaida,
    renderPalcoVideo,
    atualizarAvisoMesh,
    estaTransmitindo: () => !!localStream,
    podeTransmitirNesteDispositivo,
    getLocalMeta: () => localMeta ? Object.assign({}, localMeta) : null,
    getActiveViewer: () => activeViewer ? Object.assign({}, activeViewer) : null,
    getPrefs: () => Object.assign({}, prefs),
    setQualityParaTeste: (q) => {
      if (PRESETS[q]) { prefs.quality = q; salvarPrefs(); renderPresetsModal(); }
    }
  };
})();
