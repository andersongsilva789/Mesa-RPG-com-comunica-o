window.RPG = window.RPG || {};

window.RPG.dice3d = (function () {
  const KEY_ENABLED = 'rpg_dice3d_enabled';
  const KEY_MUTED = 'rpg_dice3d_muted';
  const LADOS_3D = new Set([4, 6, 8, 10, 12, 20, 100]);

  let ativado = true;
  let somMudo = false;
  let diceBox = null;
  let engineEstado = 'idle'; // 'idle' | 'loading' | 'ready' | 'fallback2d'
  let initPromise = null;
  let clearTimer = null;
  let rollSeq = 0;
  let cancelarFisicaPendente = null;
  let audioCtx = null;

  try {
    const savedOn = localStorage.getItem(KEY_ENABLED);
    if (savedOn !== null) ativado = savedOn === '1';
    somMudo = localStorage.getItem(KEY_MUTED) === '1';
  } catch (e) {}

  function detectarWebGL() {
    try {
      if (typeof WebAssembly === 'undefined') return false;
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
      return !!gl;
    } catch (e) {
      return false;
    }
  }

  function vttEstaVisivel() {
    const tab = document.getElementById('tab-vtt');
    const wrap = document.getElementById('dice-3d-layer');
    return !!(tab && tab.classList.contains('active') && wrap && wrap.clientWidth > 60 && wrap.clientHeight > 60);
  }

  function garantirPointerEventsNone() {
    const layer = document.getElementById('dice-3d-layer');
    if (!layer) return;
    layer.style.pointerEvents = 'none';
    layer.querySelectorAll('canvas').forEach((cv) => {
      cv.style.pointerEvents = 'none';
    });
  }

  async function inicializarEngine3D() {
    if (engineEstado === 'ready' && diceBox) return true;
    if (engineEstado === 'fallback2d') return false;
    if (initPromise) return initPromise;

    initPromise = (async () => {
      engineEstado = 'loading';
      const layer = document.getElementById('dice-3d-layer');
      if (!layer || !detectarWebGL()) {
        engineEstado = 'fallback2d';
        atualizarBotoesUI();
        return false;
      }

      try {
        const moduleUrl = new URL('assets/dice-box/dice-box.es.min.js', window.location.href).href;
        const mod = await import(moduleUrl);
        const DiceBox = mod && (mod.default || mod.DiceBox);
        if (typeof DiceBox !== 'function') {
          engineEstado = 'fallback2d';
          atualizarBotoesUI();
          return false;
        }

        const box = new DiceBox({
          container: '#dice-3d-layer',
          id: 'dice-3d-canvas',
          assetPath: '/assets/dice-box/',
          origin: window.location.origin,
          theme: 'default',
          themeColor: '#5865f2',
          scale: 6.5,
          gravity: 2.2,
          throwForce: 6.5,
          spinForce: 5,
          startingHeight: 8,
          settleTimeout: 2500,
          offscreen: false
        });

        await box.init();
        diceBox = box;
        engineEstado = 'ready';
        garantirPointerEventsNone();
        atualizarBotoesUI();
        return true;
      } catch (err) {
        diceBox = null;
        engineEstado = 'fallback2d';
        atualizarBotoesUI();
        return false;
      }
    })();

    return initPromise;
  }

  function obterAudioCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function tocarSomCritico(critTipo) {
    if (somMudo || !critTipo) return false;
    try {
      const ctx = obterAudioCtx();
      if (!ctx) return false;
      const agora = ctx.currentTime;

      if (critTipo === 'crit') {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          const t0 = agora + idx * 0.06;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.exponentialRampToValueAtTime(0.09, t0 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.24);
        });
        return true;
      }

      if (critTipo === 'fail') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(175, agora);
        osc.frequency.exponentialRampToValueAtTime(82, agora + 0.28);
        gain.gain.setValueAtTime(0.0001, agora);
        gain.gain.exponentialRampToValueAtTime(0.07, agora + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, agora + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(agora);
        osc.stop(agora + 0.32);
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  function tocarSomDados(qtd = 1, critTipo = '') {
    if (somMudo) return false;
    try {
      const ctx = obterAudioCtx();
      if (!ctx) return false;

      const agora = ctx.currentTime;
      const batidas = Math.min(6, Math.max(3, Number(qtd) + 2));

      // Cliques curtos simulando dados rolando sobre a mesa
      for (let i = 0; i < batidas; i++) {
        const t0 = agora + i * 0.055 + Math.random() * 0.015;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const freq = 260 + Math.random() * 260;
        osc.frequency.setValueAtTime(freq, t0);
        osc.frequency.exponentialRampToValueAtTime(95, t0 + 0.04);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.08 / (1 + i * 0.2), t0 + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.048);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.055);
      }

      if (critTipo) {
        setTimeout(() => tocarSomCritico(critTipo), 320);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function limparTela() {
    if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }

    if (diceBox && engineEstado === 'ready') {
      try { diceBox.clear(); } catch (e) {}
    }

    const fb = document.getElementById('dice-2d-fallback');
    if (fb) {
      fb.classList.add('hidden');
      fb.innerHTML = '';
    }

    const banner = document.getElementById('dice-3d-result');
    if (banner) {
      banner.classList.add('hidden');
      banner.classList.remove('dice-banner-crit', 'dice-banner-fail', 'dice-banner-secret');
    }
  }

  function agendarLimpeza(seqEsperado) {
    if (clearTimer) clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      if (seqEsperado === rollSeq) limparTela();
    }, 4500);
  }

  function mostrarFallback2D(rollData) {
    const fb = document.getElementById('dice-2d-fallback');
    if (!fb) return;
    const esc = RPG.esc;
    const rolls = Array.isArray(rollData.rolls) && rollData.rolls.length ? rollData.rolls : [rollData.total];
    const visiveis = rolls.slice(0, 8);
    const extras = rolls.length - visiveis.length;
    const lados = Number(rollData.lados) || 20;

    fb.innerHTML = visiveis.map((val, idx) => {
      const clsExtra = rollData.critTipo === 'crit'
        ? ' die2d-crit'
        : rollData.critTipo === 'fail'
          ? ' die2d-fail'
          : rollData.segredo
            ? ' die2d-secret'
            : '';
      return `
        <div class="die2d-cube${clsExtra}" style="animation-delay:${idx * 55}ms;">
          <span class="die2d-sides">d${lados}</span>
          <strong class="die2d-val">${esc(val)}</strong>
        </div>
      `;
    }).join('') + (extras > 0 ? `<div class="die2d-cube"><span class="die2d-sides">mais</span><strong class="die2d-val">+${extras}</strong></div>` : '');

    fb.classList.remove('hidden');
  }

  function mostrarBannerResultado(rollData) {
    const banner = document.getElementById('dice-3d-result');
    if (!banner) return;

    const esc = RPG.esc;
    const mod = Number(rollData.mod) || 0;
    const modTxt = mod > 0 ? ` + ${mod}` : mod < 0 ? ` - ${Math.abs(mod)}` : '';
    const rolls = Array.isArray(rollData.rolls) ? rollData.rolls : [];
    const rollsResumo = rollData.rollsTexto
      ? `${rollData.rollsTexto}${modTxt}`
      : (rolls.length <= 10
        ? `[${rolls.join(', ')}]${modTxt}`
        : `[${rolls.slice(0, 8).join(', ')}, … (${rolls.length} dados)]${modTxt}`);

    const badgeCrit = rollData.critTipo === 'crit'
      ? '<span class="dice-crit-badge crit">🎯 20 NATURAL — ACERTO CRÍTICO!</span>'
      : rollData.critTipo === 'fail'
        ? '<span class="dice-crit-badge fail">💀 1 NATURAL — FALHA CRÍTICA!</span>'
        : '';

    const badgeSegredo = rollData.segredo
      ? '<span class="dice-secret-badge">🔒 Secreto (Mestre)</span>'
      : '';

    banner.className = 'dice-3d-result' +
      (rollData.critTipo === 'crit' ? ' dice-banner-crit' : '') +
      (rollData.critTipo === 'fail' ? ' dice-banner-fail' : '') +
      (rollData.segredo ? ' dice-banner-secret' : '');

    banner.innerHTML = `
      <div class="dice-res-head">
        <span>🎲 <strong>${esc(rollData.autor || 'Jogador')}</strong>${rollData.label ? ` • ${esc(rollData.label)}` : ''}</span>
        ${badgeSegredo}
      </div>
      ${badgeCrit}
      <div class="dice-res-main">
        <span class="dice-res-total">${esc(rollData.total)}</span>
        <div class="dice-res-detail">
          <div class="dice-res-formula">${esc(rollData.formula || `${rollData.qtd || 1}d${rollData.lados || 20}`)}</div>
          <div class="dice-res-rolls">${esc(rollsResumo)}</div>
        </div>
      </div>
    `;
  }

  function podeRolarFisica3D(parsed) {
    if (!ativado || !parsed) return false;
    if (engineEstado !== 'ready' || !diceBox) return false;
    if (!vttEstaVisivel()) return false;
    if (!LADOS_3D.has(parsed.lados)) return false;
    const maxDados = parsed.lados === 100 ? 6 : 12;
    return parsed.qtd >= 1 && parsed.qtd <= maxDados;
  }

  function extrairValoresFisicos(rawRolls, parsed) {
    if (!Array.isArray(rawRolls) || !rawRolls.length) return null;

    // d100 físico no dice-box: soma de dado de dezena (d100: 0..90) + unidade (d10: 1..10 onde 10 = face 0)
    // Exemplo real de mesa: 00 + 0 = 100; 30 + 0 = 30; 40 + 7 = 47
    if (parsed.lados === 100) {
      const dezenas = rawRolls
        .filter((r) => r && (r.dieType === 'd100' || Number(r.sides) === 100))
        .map((r) => Number(r.value));
      const unidades = rawRolls
        .filter((r) => r && (r.dieType === 'd10' || Number(r.sides) === 10))
        .map((r) => Number(r.value));

      if (dezenas.length < parsed.qtd || unidades.length < parsed.qtd) return null;

      const combinados = [];
      for (let i = 0; i < parsed.qtd; i++) {
        const dez = dezenas[i];
        const uniRaw = unidades[i];
        if (!Number.isFinite(dez) || !Number.isFinite(uniRaw)) return null;
        const uni = uniRaw === 10 ? 0 : uniRaw;
        const val = (dez === 0 && uni === 0) ? 100 : (dez + uni);
        if (val < 1 || val > 100) return null;
        combinados.push(val);
      }
      return combinados;
    }

    if (rawRolls.length < parsed.qtd) return null;
    const vals = [];
    for (let i = 0; i < parsed.qtd; i++) {
      const v = Number(rawRolls[i] && rawRolls[i].value);
      if (!Number.isFinite(v) || v < 1 || v > parsed.lados) return null;
      vals.push(Math.round(v));
    }
    return vals;
  }

  // FLUXO FÍSICA-PRIMEIRO (exclusivo da máquina de QUEM está rolando com 3D: ON):
  // Executa o @3d-dice/dice-box primeiro e retorna os valores exatos das faces físicas.
  async function rolarFisica3D(parsed, opcoes = {}) {
    if (!parsed) return null;
    if (ativado && engineEstado === 'idle') {
      await inicializarEngine3D();
    }
    if (!podeRolarFisica3D(parsed)) return null;

    // Se havia uma física anterior aguardando, cancela-a imediatamente para nunca travar
    if (cancelarFisicaPendente) {
      try { cancelarFisicaPendente(); } catch (e) {}
      cancelarFisicaPendente = null;
    }

    const seq = ++rollSeq;
    limparTela();
    tocarSomDados(parsed.qtd, '');

    const notacao = parsed.lados === 100
      ? [`${parsed.qtd}d100`, `${parsed.qtd}d10`]
      : `${parsed.qtd}d${parsed.lados}`;
    const cor = opcoes.segredo ? '#9333ea' : '#5865f2';

    try {
      garantirPointerEventsNone();
      let timeoutId = null;
      const rawRolls = await new Promise((resolve) => {
        let finalizado = false;
        const concluir = (val) => {
          if (finalizado) return;
          finalizado = true;
          if (timeoutId) clearTimeout(timeoutId);
          if (cancelarFisicaPendente === cancelarEsta) cancelarFisicaPendente = null;
          resolve(val);
        };
        const cancelarEsta = () => concluir(null);
        cancelarFisicaPendente = cancelarEsta;

        timeoutId = setTimeout(() => concluir(null), 5500);

        Promise.resolve(diceBox.roll(notacao, { themeColor: cor }))
          .then((res) => concluir(res))
          .catch(() => concluir(null));
      });

      if (seq !== rollSeq) return null;
      const valores = extrairValoresFisicos(rawRolls, parsed);
      if (!valores) return null;
      return { valores, seq };
    } catch (e) {
      return null;
    }
  }

  // Exibe o card flutuante com o resultado oficial calculado a partir das faces físicas já na tela
  function exibirResultadoAposFisica(rollData, seqEsperado = null) {
    if (!ativado || !rollData) return false;
    if (seqEsperado !== null && seqEsperado !== rollSeq) return false;

    if (rollData.critTipo) tocarSomCritico(rollData.critTipo);
    mostrarBannerResultado(rollData);
    agendarLimpeza(rollSeq);
    return true;
  }

  // Para quem RECEBE via P2P (ou fallback 2D quando 3D não está visível/disponível):
  // NUNCA dispara uma segunda física aleatória; exibe exatamente os números oficiais recebidos!
  function mostrarResultadoRemoto(rollData) {
    if (!ativado || !rollData) return false;

    if (cancelarFisicaPendente) {
      try { cancelarFisicaPendente(); } catch (e) {}
      cancelarFisicaPendente = null;
    }

    const seq = ++rollSeq;
    limparTela();
    tocarSomDados(rollData.qtd || 1, rollData.critTipo || '');
    mostrarFallback2D(rollData);
    mostrarBannerResultado(rollData);
    agendarLimpeza(seq);
    return true;
  }

  function atualizarBotoesUI() {
    const btn3d = document.getElementById('btn-toggle-dice3d');
    if (btn3d) {
      btn3d.textContent = ativado ? '🎲 3D: ON' : '🎲 3D: OFF';
      btn3d.className = ativado ? 'btn-amber' : 'btn-sec';
      btn3d.title = ativado
        ? (engineEstado === 'fallback2d'
          ? 'Animação de dados ativa (modo 2D leve; clique para desativar)'
          : 'Dados 3D físicos sobre o tabuleiro ativados (clique para desativar)')
        : 'Dados 3D desativados (clique para ativar)';
    }

    const btnSom = document.getElementById('btn-mute-dice3d');
    if (btnSom) {
      btnSom.textContent = somMudo ? '🔇' : '🔊';
      btnSom.title = somMudo ? 'Som dos dados silenciado (clique para ativar)' : 'Silenciar som dos dados';
    }
  }

  function definirAtivo(valor) {
    ativado = !!valor;
    try { localStorage.setItem(KEY_ENABLED, ativado ? '1' : '0'); } catch (e) {}
    if (!ativado) {
      if (cancelarFisicaPendente) {
        try { cancelarFisicaPendente(); } catch (e) {}
        cancelarFisicaPendente = null;
      }
      limparTela();
    } else if (engineEstado === 'idle') {
      inicializarEngine3D();
    }
    atualizarBotoesUI();
    RPG.logSistema(ativado ? '🎲 Overlay de Dados 3D ativado.' : '🎲 Overlay de Dados 3D desativado.');
  }

  function alternarAtivo() {
    definirAtivo(!ativado);
  }

  function alternarSom() {
    somMudo = !somMudo;
    try { localStorage.setItem(KEY_MUTED, somMudo ? '1' : '0'); } catch (e) {}
    atualizarBotoesUI();
    RPG.logSistema(somMudo ? '🔇 Som dos dados silenciado.' : '🔊 Som dos dados ativado.');
  }

  function init() {
    const btn3d = document.getElementById('btn-toggle-dice3d');
    if (btn3d) btn3d.onclick = alternarAtivo;

    const btnSom = document.getElementById('btn-mute-dice3d');
    if (btnSom) btnSom.onclick = alternarSom;

    garantirPointerEventsNone();
    atualizarBotoesUI();

    if (ativado) {
      setTimeout(() => { inicializarEngine3D(); }, 180);
    }
  }

  return {
    init,
    inicializarEngine3D,
    podeRolarFisica3D,
    rolarFisica3D,
    extrairValoresFisicos,
    exibirResultadoAposFisica,
    mostrarResultadoRemoto,
    animarRolagem: mostrarResultadoRemoto,
    limparTela,
    definirAtivo,
    alternarAtivo,
    alternarSom,
    tocarSomDados,
    isAtivo: () => ativado,
    isMudo: () => somMudo,
    getEngineEstado: () => engineEstado
  };
})();
