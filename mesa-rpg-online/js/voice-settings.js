window.RPG = window.RPG || {};

window.RPG.voiceSettings = (function () {
  const STORAGE_KEY = 'rpg_voice_settings';
  const DEFAULTS = {
    mode: 'open', // 'open' | 'ptt'
    pttBinding: { type: 'key', code: 'KeyV', label: 'V' },
    inputDeviceId: '',
    outputDeviceId: ''
  };

  let prefs = JSON.parse(JSON.stringify(DEFAULTS));
  let pttPressionado = false;
  let capturandoAtalho = false;
  let dispositivosEntrada = [];
  let dispositivosSaida = [];

  function carregarPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        prefs.mode = parsed.mode === 'ptt' ? 'ptt' : 'open';
        if (parsed.pttBinding && typeof parsed.pttBinding === 'object') {
          if (parsed.pttBinding.type === 'mouse' && typeof parsed.pttBinding.button === 'number' && parsed.pttBinding.button !== 0) {
            prefs.pttBinding = {
              type: 'mouse',
              button: parsed.pttBinding.button,
              label: String(parsed.pttBinding.label || formatarBotaoMouse(parsed.pttBinding.button))
            };
          } else if (parsed.pttBinding.type === 'key' && parsed.pttBinding.code) {
            prefs.pttBinding = {
              type: 'key',
              code: String(parsed.pttBinding.code),
              label: String(parsed.pttBinding.label || formatarTecla(parsed.pttBinding.code))
            };
          }
        }
        prefs.inputDeviceId = typeof parsed.inputDeviceId === 'string' ? parsed.inputDeviceId : '';
        prefs.outputDeviceId = typeof parsed.outputDeviceId === 'string' ? parsed.outputDeviceId : '';
      }
    } catch (e) {}
  }

  function salvarPrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (e) {}
  }

  function formatarTecla(code, key = '') {
    const mapa = {
      Space: 'Espaço',
      CapsLock: 'Caps Lock',
      ControlLeft: 'Ctrl Esq.',
      ControlRight: 'Ctrl Dir.',
      ShiftLeft: 'Shift Esq.',
      ShiftRight: 'Shift Dir.',
      AltLeft: 'Alt Esq.',
      AltRight: 'Alt Dir.',
      Tab: 'Tab',
      Backquote: 'Aspas (`)',
      Enter: 'Enter',
      Backspace: 'Backspace'
    };
    if (mapa[code]) return mapa[code];
    if (/^Key([A-Z])$/.test(code)) return code.slice(3);
    if (/^Digit(\d)$/.test(code)) return code.slice(5);
    if (/^Numpad(\d)$/.test(code)) return 'Num ' + code.slice(6);
    if (/^F\d{1,2}$/.test(code)) return code;
    return (key && key.length === 1 ? key.toUpperCase() : code) || 'V';
  }

  function formatarBotaoMouse(btn) {
    if (btn === 1) return 'Mouse 3 (Meio)';
    if (btn === 2) return 'Mouse Direito';
    if (btn === 3) return 'Mouse 4 (Voltar)';
    if (btn === 4) return 'Mouse 5 (Avançar)';
    return `Mouse ${btn + 1}`;
  }

  function estaDigitando(target) {
    const el = target || document.activeElement;
    if (!el) return false;
    const tag = (el.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    return false;
  }

  function ehTelaTouchOuMobile() {
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const narrow = window.innerWidth <= 768;
    const touchCap = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    return coarse || narrow || touchCap;
  }

  function atualizarIndicadorStatusVoz() {
    const box = document.getElementById('voice-ptt-status');
    const txt = document.getElementById('voice-ptt-status-text');
    const mobBtn = document.getElementById('mobile-ptt-btn');

    const naVoz = !!(RPG.net && RPG.net.estaNaVoz && RPG.net.estaNaVoz());
    const mutado = !!(RPG.net && RPG.net.estaMutadoVoz && RPG.net.estaMutadoVoz());
    const modoPtt = prefs.mode === 'ptt';

    // Botão grande "Segurar para Falar" para telas touch / mobile quando PTT está ativo
    if (mobBtn) {
      const mostrarTouchPtt = modoPtt && naVoz && ehTelaTouchOuMobile();
      mobBtn.classList.toggle('hidden', !mostrarTouchPtt);
      mobBtn.disabled = !!mutado;
      mobBtn.classList.toggle('falando-ativo', mostrarTouchPtt && pttPressionado && !mutado);
      mobBtn.classList.toggle('mutado-ativo', mostrarTouchPtt && mutado);
      if (mutado) {
        mobBtn.textContent = '🔇 Microfone Mutado';
      } else if (pttPressionado) {
        mobBtn.textContent = '🎙️ Falando... (solte para parar)';
      } else {
        mobBtn.textContent = '🎙️ Segurar para Falar';
      }
    }

    if (!box || !txt) return;

    if (!modoPtt) {
      box.classList.add('hidden');
      box.classList.remove('falando-ativo', 'mutado-ativo');
      return;
    }

    box.classList.remove('hidden');
    if (naVoz && mutado) {
      box.classList.remove('falando-ativo');
      box.classList.add('mutado-ativo');
      txt.textContent = `🔇 Mutado • Push-to-Talk [${prefs.pttBinding.label}] pausado`;
    } else if (naVoz && pttPressionado) {
      box.classList.add('falando-ativo');
      box.classList.remove('mutado-ativo');
      txt.textContent = `🎙️ Falando... (solte [${prefs.pttBinding.label}] para parar)`;
    } else {
      box.classList.remove('falando-ativo', 'mutado-ativo');
      txt.textContent = `🎙️ Push-to-Talk • Segure [${prefs.pttBinding.label}] para falar`;
    }
  }

  function definirPttAtivo(ativo) {
    const novo = !!ativo && prefs.mode === 'ptt';
    if (novo === pttPressionado) return;
    pttPressionado = novo;
    if (RPG.net && RPG.net.aplicarEstadoMicrofone) {
      RPG.net.aplicarEstadoMicrofone();
    }
    atualizarIndicadorStatusVoz();
  }

  function soltarPtt() {
    if (pttPressionado) definirPttAtivo(false);
  }

  function definirModo(modo) {
    const limpo = modo === 'ptt' ? 'ptt' : 'open';
    prefs.mode = limpo;
    pttPressionado = false;
    salvarPrefs();
    renderModal();
    if (RPG.net && RPG.net.aplicarEstadoMicrofone) {
      RPG.net.aplicarEstadoMicrofone();
    }
    atualizarIndicadorStatusVoz();
  }

  function definirAtalho(binding) {
    if (!binding || (binding.type !== 'key' && binding.type !== 'mouse')) return false;
    if (binding.type === 'mouse' && binding.button === 0) return false;
    prefs.pttBinding = binding;
    capturandoAtalho = false;
    pttPressionado = false;
    salvarPrefs();
    renderModal();
    atualizarIndicadorStatusVoz();
    RPG.logSistema(`🎙️ Atalho Push-to-Talk definido para [${binding.label}].`);
    return true;
  }

  function iniciarCapturaAtalho() {
    capturandoAtalho = true;
    soltarPtt();
    renderModal();
  }

  function cancelarCapturaAtalho() {
    if (!capturandoAtalho) return;
    capturandoAtalho = false;
    renderModal();
  }

  async function atualizarDispositivos() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
      dispositivosEntrada = [];
      dispositivosSaida = [];
      renderSelectsDispositivos();
      return { entradas: [], saidas: [] };
    }

    try {
      const lista = await navigator.mediaDevices.enumerateDevices();
      dispositivosEntrada = lista.filter((d) => d.kind === 'audioinput');
      dispositivosSaida = lista.filter((d) => d.kind === 'audiooutput');
    } catch (e) {
      dispositivosEntrada = [];
      dispositivosSaida = [];
    }

    renderSelectsDispositivos();
    return { entradas: dispositivosEntrada, saidas: dispositivosSaida };
  }

  function renderSelectsDispositivos() {
    const selIn = document.getElementById('vs-input-device');
    const selOut = document.getElementById('vs-output-device');
    const hint = document.getElementById('vs-device-hint');
    const esc = RPG.esc;

    const semRotulos = [...dispositivosEntrada, ...dispositivosSaida].some((d) => !d.label);
    if (hint) {
      const naVoz = !!(RPG.net && RPG.net.estaNaVoz && RPG.net.estaNaVoz());
      hint.classList.toggle('hidden', !semRotulos && dispositivosEntrada.length > 0);
      if (semRotulos && !naVoz) {
        hint.textContent = '💡 Entre no canal de voz para listar os nomes completos dos dispositivos.';
      } else if (!dispositivosEntrada.length && !dispositivosSaida.length) {
        hint.textContent = '💡 Nenhum dispositivo de áudio listado ainda. Entre no canal de voz ou clique em Atualizar.';
      } else {
        hint.textContent = '';
      }
    }

    if (selIn) {
      const optsIn = ['<option value="">Padrão do sistema</option>'];
      dispositivosEntrada.forEach((d, idx) => {
        if (!d.deviceId || d.deviceId === 'default') return;
        const nome = d.label || `Microfone ${idx + 1}`;
        optsIn.push(`<option value="${esc(d.deviceId)}">${esc(nome)}</option>`);
      });
      selIn.innerHTML = optsIn.join('');
      const existeIn = Array.from(selIn.options).some((o) => o.value === prefs.inputDeviceId);
      selIn.value = existeIn ? prefs.inputDeviceId : '';
    }

    if (selOut) {
      const optsOut = ['<option value="">Padrão do sistema</option>'];
      dispositivosSaida.forEach((d, idx) => {
        if (!d.deviceId || d.deviceId === 'default') return;
        const nome = d.label || `Alto-falante / Fone ${idx + 1}`;
        optsOut.push(`<option value="${esc(d.deviceId)}">${esc(nome)}</option>`);
      });
      selOut.innerHTML = optsOut.join('');
      const existeOut = Array.from(selOut.options).some((o) => o.value === prefs.outputDeviceId);
      selOut.value = existeOut ? prefs.outputDeviceId : '';
    }
  }

  async function selecionarEntrada(deviceId) {
    prefs.inputDeviceId = String(deviceId || '');
    salvarPrefs();
    if (RPG.net && RPG.net.trocarDispositivoEntrada) {
      await RPG.net.trocarDispositivoEntrada(prefs.inputDeviceId);
    }
    return prefs.inputDeviceId;
  }

  async function selecionarSaida(deviceId) {
    prefs.outputDeviceId = String(deviceId || '');
    salvarPrefs();
    if (RPG.net && RPG.net.aplicarDispositivoSaida) {
      await RPG.net.aplicarDispositivoSaida(prefs.outputDeviceId);
    }
    if (RPG.audio && RPG.audio.aplicarDispositivoSaida) {
      await RPG.audio.aplicarDispositivoSaida(prefs.outputDeviceId);
    }
    if (RPG.screenshare && RPG.screenshare.aplicarDispositivoSaida) {
      RPG.screenshare.aplicarDispositivoSaida(prefs.outputDeviceId);
    }
    return prefs.outputDeviceId;
  }

  function renderModal() {
    const btnOpen = document.getElementById('vs-mode-open');
    const btnPtt = document.getElementById('vs-mode-ptt');
    const pttBox = document.getElementById('vs-ptt-box');
    const badge = document.getElementById('vs-ptt-badge');
    const bindBtn = document.getElementById('vs-ptt-bind-btn');
    const hintPtt = document.getElementById('vs-ptt-hint');

    if (btnOpen) btnOpen.className = prefs.mode === 'open' ? 'btn-green flex1' : 'btn-sec flex1';
    if (btnPtt) btnPtt.className = prefs.mode === 'ptt' ? 'btn-amber flex1' : 'btn-sec flex1';
    if (pttBox) pttBox.classList.toggle('hidden', prefs.mode !== 'ptt');

    if (badge) badge.textContent = prefs.pttBinding.label;
    if (bindBtn) {
      if (capturandoAtalho) {
        bindBtn.textContent = '⏳ Pressione uma tecla ou botão do mouse... (Esc cancela)';
        bindBtn.className = 'btn-amber';
      } else {
        bindBtn.textContent = '🎯 Definir tecla/botão';
        bindBtn.className = 'btn-sec';
      }
    }
    if (hintPtt) {
      hintPtt.textContent = `Segure [${prefs.pttBinding.label}] para falar (aceita teclado ou Mouse 3 / 4 / 5).`;
    }
    renderSelectsDispositivos();
  }

  function abrirModal() {
    const modal = document.getElementById('voice-settings-modal');
    if (!modal) return;
    capturandoAtalho = false;
    renderModal();
    modal.classList.remove('hidden');
    atualizarDispositivos();
  }

  function fecharModal() {
    capturandoAtalho = false;
    const modal = document.getElementById('voice-settings-modal');
    if (modal) modal.classList.add('hidden');
  }

  function eventoCombinaAtalhoTeclado(e) {
    return prefs.mode === 'ptt' && prefs.pttBinding.type === 'key' && e.code === prefs.pttBinding.code;
  }

  function eventoCombinaAtalhoMouse(e) {
    return prefs.mode === 'ptt' && prefs.pttBinding.type === 'mouse' && e.button === prefs.pttBinding.button;
  }

  function configurarListenersGlobais() {
    window.addEventListener('keydown', (e) => {
      if (capturandoAtalho) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape' || e.code === 'Escape') {
          cancelarCapturaAtalho();
          return;
        }
        definirAtalho({
          type: 'key',
          code: e.code,
          label: formatarTecla(e.code, e.key)
        });
        return;
      }

      if (e.key === 'Escape') {
        const modal = document.getElementById('voice-settings-modal');
        if (modal && !modal.classList.contains('hidden')) {
          fecharModal();
          return;
        }
      }

      if (!eventoCombinaAtalhoTeclado(e)) return;
      if (estaDigitando(e.target)) return;
      if (e.code === 'Space') e.preventDefault();
      if (!e.repeat) definirPttAtivo(true);
    }, true);

    window.addEventListener('keyup', (e) => {
      if (capturandoAtalho) return;
      if (eventoCombinaAtalhoTeclado(e)) {
        definirPttAtivo(false);
      }
    }, true);

    window.addEventListener('mousedown', (e) => {
      if (capturandoAtalho) {
        // Ignora clique esquerdo comum (button === 0) para permitir clicar na UI
        if (e.button === 0) return;
        e.preventDefault();
        e.stopPropagation();
        definirAtalho({
          type: 'mouse',
          button: e.button,
          label: formatarBotaoMouse(e.button)
        });
        return;
      }

      if (eventoCombinaAtalhoMouse(e)) {
        if (e.button >= 3) e.preventDefault();
        definirPttAtivo(true);
      }
    }, true);

    window.addEventListener('mouseup', (e) => {
      if (capturandoAtalho) return;
      if (eventoCombinaAtalhoMouse(e)) {
        if (e.button >= 3) e.preventDefault();
        definirPttAtivo(false);
      }
    }, true);

    // Impede que Mouse 4/5 (Voltar/Avançar) navegue no histórico quando usado como PTT
    window.addEventListener('auxclick', (e) => {
      if (capturandoAtalho || eventoCombinaAtalhoMouse(e)) {
        if (e.button >= 3) e.preventDefault();
      }
    }, true);

    // Segurança: nunca deixa o microfone preso aberto ao trocar de janela ou minimizar
    window.addEventListener('blur', soltarPtt);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) soltarPtt();
    });

    if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === 'function') {
      navigator.mediaDevices.addEventListener('devicechange', () => {
        atualizarDispositivos();
      });
    }
  }

  function init() {
    carregarPrefs();

    const btnAbrir = document.getElementById('btn-voz-config');
    if (btnAbrir) btnAbrir.onclick = abrirModal;

    const btnFechar = document.getElementById('vs-close');
    if (btnFechar) btnFechar.onclick = fecharModal;

    const btnOk = document.getElementById('vs-done');
    if (btnOk) btnOk.onclick = fecharModal;

    const modal = document.getElementById('voice-settings-modal');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'voice-settings-modal' && !capturandoAtalho) fecharModal();
      });
    }

    const btnOpen = document.getElementById('vs-mode-open');
    if (btnOpen) btnOpen.onclick = () => definirModo('open');

    const btnPtt = document.getElementById('vs-mode-ptt');
    if (btnPtt) btnPtt.onclick = () => definirModo('ptt');

    // Botão touch grande "Segurar para Falar" (pointerdown / pointerup / pointercancel / window.blur)
    const mobPttBtn = document.getElementById('mobile-ptt-btn');
    if (mobPttBtn) {
      mobPttBtn.addEventListener('pointerdown', (e) => {
        if (prefs.mode !== 'ptt') return;
        e.preventDefault();
        try { if (mobPttBtn.setPointerCapture) mobPttBtn.setPointerCapture(e.pointerId); } catch (err) {}
        definirPttAtivo(true);
      });
      const soltarTouch = (e) => {
        if (e && e.cancelable) e.preventDefault();
        soltarPtt();
      };
      mobPttBtn.addEventListener('pointerup', soltarTouch);
      mobPttBtn.addEventListener('pointercancel', soltarTouch);
      mobPttBtn.addEventListener('lostpointercapture', soltarTouch);
      mobPttBtn.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    window.addEventListener('resize', atualizarIndicadorStatusVoz);

    const bindBtn = document.getElementById('vs-ptt-bind-btn');
    if (bindBtn) {
      bindBtn.onclick = () => {
        if (capturandoAtalho) cancelarCapturaAtalho();
        else iniciarCapturaAtalho();
      };
    }

    const btnRefresh = document.getElementById('vs-refresh-devices');
    if (btnRefresh) btnRefresh.onclick = () => atualizarDispositivos();

    const selIn = document.getElementById('vs-input-device');
    if (selIn) selIn.onchange = (e) => selecionarEntrada(e.target.value);

    const selOut = document.getElementById('vs-output-device');
    if (selOut) selOut.onchange = (e) => selecionarSaida(e.target.value);

    configurarListenersGlobais();
    renderModal();
    atualizarIndicadorStatusVoz();
    atualizarDispositivos();

    // Aplica saída salva na trilha sonora logo ao iniciar
    if (prefs.outputDeviceId && RPG.audio && RPG.audio.aplicarDispositivoSaida) {
      RPG.audio.aplicarDispositivoSaida(prefs.outputDeviceId);
    }
  }

  return {
    init,
    abrirModal,
    fecharModal,
    definirModo,
    definirAtalho,
    iniciarCapturaAtalho,
    cancelarCapturaAtalho,
    definirPttAtivo,
    soltarPtt,
    atualizarDispositivos,
    selecionarEntrada,
    selecionarSaida,
    atualizarIndicadorStatusVoz,
    getPrefs: () => JSON.parse(JSON.stringify(prefs)),
    getMode: () => prefs.mode,
    getInputDeviceId: () => prefs.inputDeviceId,
    getOutputDeviceId: () => prefs.outputDeviceId,
    isPttAtivo: () => pttPressionado,
    isCapturando: () => capturandoAtalho
  };
})();
