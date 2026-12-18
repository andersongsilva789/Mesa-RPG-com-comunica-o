window.RPG = window.RPG || {};

window.RPG.vtt = (function () {
  const GRID = 60;
  const canvas = document.getElementById('tabuleiro');
  const ctx = canvas.getContext('2d');
  const wrap = document.getElementById('canvas-wrap');
  const fogCanvas = document.createElement('canvas');
  const fogCtx = fogCanvas.getContext('2d');

  const painelToken = document.getElementById('painel-token');
  const editNome = document.getElementById('edit-nome');
  const editHp = document.getElementById('edit-hp');
  const editHpMax = document.getElementById('edit-hp-max');
  const editCor = document.getElementById('edit-cor');
  const editTipo = document.getElementById('edit-token-tipo');
  const editDono = document.getElementById('edit-token-dono');
  const btnTokenImgClear = document.getElementById('btn-token-img-clear');

  const cacheImagensToken = new Map();
  let dicebearSalt = 0;

  const camera = { x: 0, y: 0, scale: 1 };
  let mapaImg = null;
  let mapaCustomAtivoId = null;
  let modo = 'mover'; // 'mover' | 'regua' | 'fog' | 'area'
  let mostrarGrid = true;
  let grudarGrid = true;
  let tokenSelId = null;
  let arrastandoToken = null;
  let arrastandoPreview = null; // { tokenId, x, y } usado por Jogadores no Modo Batalha
  let arrastandoCam = false;
  let pintandoFog = false;
  let ultimoMouse = { x: 0, y: 0 };
  let regua = null;
  let ultimoEnvio = 0;
  let animTurnoRaf = null;
  let focoDestaque = null; // { tokenId, ate }

  // ===== MEDIDORES DE ÁREA DE MAGIA E PING NO MAPA =====
  const PX_POR_METRO = GRID / 1.5; // 1 quadrado (60px) = 1,5m => 40px/m
  const AREA_PRESETS = {
    cone_4_5: { id: 'cone_4_5', forma: 'cone', metros: 4.5, larguraMetros: 1.5, label: 'Cone 4,5m' },
    cone_9:   { id: 'cone_9',   forma: 'cone', metros: 9,   larguraMetros: 1.5, label: 'Cone 9m' },
    esfera_3: { id: 'esfera_3', forma: 'esfera', metros: 3, larguraMetros: 1.5, label: 'Esfera 3m' },
    esfera_6: { id: 'esfera_6', forma: 'esfera', metros: 6, larguraMetros: 1.5, label: 'Esfera 6m' },
    cubo_3:   { id: 'cubo_3',   forma: 'cubo', metros: 3,   larguraMetros: 1.5, label: 'Cubo 3m' },
    cubo_4_5: { id: 'cubo_4_5', forma: 'cubo', metros: 4.5, larguraMetros: 1.5, label: 'Cubo 4,5m' },
    linha_18: { id: 'linha_18', forma: 'linha', metros: 18, larguraMetros: 1.5, label: 'Linha 18m' }
  };
  let corAreaAtual = '#f97316';
  let areaConfigAtual = null;
  let areaEmColocacao = null; // { forma, metros, larguraMetros, label, cor, x, y, angle, origemFixada }
  let pingsAtivos = []; // [{ id, x, y, cor, autor, criadoEm, duracao }]
  let longPressPing = null; // { timer, startClientX, startClientY, wx, wy }
  let pingAudioCtx = null;

  function cancelarLongPressPing() {
    if (longPressPing && longPressPing.timer) {
      clearTimeout(longPressPing.timer);
    }
    longPressPing = null;
  }

  function limparPingsExpirados(agoraMs) {
    const agora = agoraMs || Date.now();
    if (!pingsAtivos.length) return false;
    pingsAtivos = pingsAtivos.filter((p) => (agora - p.criadoEm) < (p.duracao || 3000));
    return pingsAtivos.length > 0;
  }

  function tocarSomPing() {
    try {
      if (RPG.initiative && RPG.initiative.isMudo && RPG.initiative.isMudo()) return;
      if (RPG.dice3d && RPG.dice3d.isMudo && RPG.dice3d.isMudo()) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!pingAudioCtx) pingAudioCtx = new AudioCtx();
      if (pingAudioCtx.state === 'suspended') {
        pingAudioCtx.resume().catch(() => {});
      }
      const agora = pingAudioCtx.currentTime;
      const osc = pingAudioCtx.createOscillator();
      const gain = pingAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, agora);
      osc.frequency.exponentialRampToValueAtTime(1320, agora + 0.09);
      gain.gain.setValueAtTime(0.001, agora);
      gain.gain.linearRampToValueAtTime(0.06, agora + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, agora + 0.24);
      osc.connect(gain);
      gain.connect(pingAudioCtx.destination);
      osc.start(agora);
      osc.stop(agora + 0.26);
    } catch { /* áudio opcional */ }
  }

  function obterCorPingLocal() {
    const tokens = Object.values(RPG.state.tokens || {});
    const meuId = RPG.state.peerId;
    const meuTok = tokens.find((t) => (meuId && t.ownerPeerId === meuId) || t.sheetLinked);
    if (meuTok && meuTok.cor) return meuTok.cor;
    return (!RPG.permissions || RPG.permissions.isGM()) ? '#fbbf24' : '#38bdf8';
  }

  function receberPing(ping) {
    if (!ping || !Number.isFinite(Number(ping.x)) || !Number.isFinite(Number(ping.y))) return;
    const agora = Date.now();
    limparPingsExpirados(agora);
    pingsAtivos.push({
      id: ping.id || ('ping_' + agora + '_' + Math.random().toString(36).slice(2, 6)),
      x: Number(ping.x),
      y: Number(ping.y),
      cor: String(ping.cor || '#fbbf24').slice(0, 20),
      autor: String(ping.autor || 'Jogador').slice(0, 40),
      criadoEm: agora,
      duracao: 3000
    });
    if (pingsAtivos.length > 12) pingsAtivos = pingsAtivos.slice(-12);
    tocarSomPing();
    desenhar();
    atualizarAnimacaoTurno();
  }

  function dispararPing(wx, wy) {
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return;
    const ping = {
      id: 'ping_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      x: Math.round(wx),
      y: Math.round(wy),
      cor: obterCorPingLocal(),
      autor: RPG.getNome ? RPG.getNome() : 'Jogador'
    };
    receberPing(ping);
    if (RPG.net) {
      RPG.net.enviarParaTodos({ tipo: 'MAP_PING', ping });
    }
  }

  function atualizarBadgeAreas() {
    const total = Array.isArray(RPG.state.templates) ? RPG.state.templates.length : 0;
    const btnArea = document.getElementById('btn-modo-area');
    if (btnArea) {
      btnArea.textContent = total > 0 ? `📐 Áreas (${total})` : '📐 Áreas';
    }
    const btnClear = document.getElementById('btn-clear-areas');
    if (btnClear) {
      btnClear.disabled = total === 0;
    }
    const btnClearBar = document.getElementById('btn-clear-areas-bar');
    if (btnClearBar) {
      btnClearBar.classList.toggle('hidden', total === 0);
    }
  }

  function atualizarBannerArea(texto) {
    const banner = document.getElementById('area-placement-banner');
    const span = document.getElementById('area-placement-text');
    if (!banner || !span) return;
    if (!texto) {
      banner.classList.add('hidden');
      span.textContent = '';
    } else {
      span.textContent = texto;
      banner.classList.remove('hidden');
    }
  }

  function fecharMenuAreas() {
    const menu = document.getElementById('vtt-area-menu');
    if (menu) menu.classList.add('hidden');
  }

  function cancelarColocacaoArea(voltarParaMover = true) {
    areaConfigAtual = null;
    areaEmColocacao = null;
    atualizarBannerArea('');
    if (voltarParaMover && modo === 'area') {
      definirModo('mover');
    }
    desenhar();
  }

  function selecionarAreaPreset(presetId) {
    const preset = AREA_PRESETS[presetId];
    if (!preset) return;
    areaConfigAtual = { ...preset };
    areaEmColocacao = null;
    fecharMenuAreas();
    definirModo('area');
    const direcional = preset.forma === 'cone' || preset.forma === 'linha';
    atualizarBannerArea(
      direcional
        ? `📐 ${preset.label}: 1º clique define a origem; mova o mouse para girar e clique de novo para fixar (Esc cancela).`
        : `📐 ${preset.label}: clique no mapa para posicionar a área (Esc cancela).`
    );
    desenhar();
  }

  function adicionarTemplateRemoto(tpl) {
    if (!tpl || !tpl.id) return;
    if (!Array.isArray(RPG.state.templates)) RPG.state.templates = [];
    const idx = RPG.state.templates.findIndex((item) => item.id === tpl.id);
    if (idx >= 0) RPG.state.templates[idx] = tpl;
    else RPG.state.templates.push(tpl);
    if (RPG.state.templates.length > 30) {
      RPG.state.templates = RPG.state.templates.slice(-30);
    }
    atualizarBadgeAreas();
    desenhar();
  }

  function limparTemplates(propagar = true) {
    RPG.state.templates = [];
    cancelarColocacaoArea(true);
    atualizarBadgeAreas();
    desenhar();
    if (propagar && RPG.net) {
      RPG.net.enviarParaTodos({ tipo: 'TEMPLATE_CLEAR' });
    }
  }

  function formatarMetros(v) {
    return String(Number(v || 0)).replace('.', ',');
  }

  function desenharTemplate(tpl, ehPreview) {
    if (!tpl) return;
    const forma = tpl.forma || 'esfera';
    const cor = tpl.cor || '#f97316';
    const metros = Math.max(1.5, Number(tpl.metros) || 6);
    const larguraMetros = Math.max(1.5, Number(tpl.larguraMetros) || 1.5);
    const x = Number(tpl.x) || 0;
    const y = Number(tpl.y) || 0;
    const angle = Number(tpl.angle) || 0;
    const label = tpl.label || `${forma.charAt(0).toUpperCase() + forma.slice(1)} ${formatarMetros(metros)}m`;

    let labelX = x;
    let labelY = y;

    ctx.save();
    ctx.translate(x, y);

    ctx.beginPath();
    if (forma === 'esfera') {
      const r = metros * PX_POR_METRO;
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    } else if (forma === 'cubo') {
      const lado = metros * PX_POR_METRO;
      ctx.rect(-lado / 2, -lado / 2, lado, lado);
    } else if (forma === 'cone') {
      const comp = metros * PX_POR_METRO;
      const meioAng = Math.atan(0.5); // Regra D&D 5e/2024: largura na ponta = comprimento
      ctx.rotate(angle);
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, comp, -meioAng, meioAng);
      ctx.closePath();
      labelX = x + Math.cos(angle) * (comp * 0.58);
      labelY = y + Math.sin(angle) * (comp * 0.58);
    } else if (forma === 'linha') {
      const comp = metros * PX_POR_METRO;
      const larg = larguraMetros * PX_POR_METRO;
      ctx.rotate(angle);
      ctx.rect(0, -larg / 2, comp, larg);
      labelX = x + Math.cos(angle) * (comp * 0.5);
      labelY = y + Math.sin(angle) * (comp * 0.5);
    }

    ctx.globalAlpha = ehPreview ? 0.19 : 0.25;
    ctx.fillStyle = cor;
    ctx.fill();

    ctx.globalAlpha = ehPreview ? 0.88 : 0.94;
    ctx.strokeStyle = cor;
    ctx.lineWidth = Math.max(2, 2.6 / Math.max(0.5, camera.scale));
    if (ehPreview) ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ponto de origem para formas direcionais ou centro
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = cor;
    ctx.stroke();
    ctx.restore();

    // Etiqueta curta com a medida (sempre na horizontal para leitura fácil)
    ctx.save();
    ctx.font = 'bold 12px system-ui';
    const txtW = ctx.measureText(label).width + 14;
    const pillH = 20;
    const px = labelX - txtW / 2;
    const py = labelY - pillH / 2;
    ctx.fillStyle = 'rgba(17, 18, 20, 0.86)';
    ctx.fillRect(px, py, txtW, pillH);
    ctx.strokeStyle = cor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, py, txtW, pillH);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, labelX, labelY + 0.5);
    ctx.restore();
  }

  function desenharPings(agoraMs) {
    if (!limparPingsExpirados(agoraMs)) return;
    pingsAtivos.forEach((p) => {
      const decorrido = Math.max(0, agoraMs - p.criadoEm);
      const dur = p.duracao || 3000;
      const t = Math.min(1, decorrido / dur); // 0 -> 1
      const fade = t < 0.75 ? 1 : Math.max(0, (1 - t) / 0.25);
      const cor = p.cor || '#fbbf24';

      ctx.save();
      // Duas ondas concêntricas contínuas durante os ~3s
      for (let i = 0; i < 2; i++) {
        const ciclo = ((decorrido / 1000) + i * 0.5) % 1;
        const raio = 10 + ciclo * 68;
        const alphaOnda = (1 - ciclo) * 0.85 * fade;
        ctx.beginPath();
        ctx.arc(p.x, p.y, raio, 0, Math.PI * 2);
        ctx.strokeStyle = cor;
        ctx.globalAlpha = alphaOnda;
        ctx.lineWidth = 3.5 * (1 - ciclo * 0.45);
        ctx.stroke();
      }

      // Centro pulsante
      const pulsoCentro = 6 + 3 * Math.sin(decorrido / 90);
      ctx.globalAlpha = 0.95 * fade;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulsoCentro, 0, Math.PI * 2);
      ctx.fillStyle = cor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Etiqueta com o nome de quem pingou
      const etiqueta = `📍 ${p.autor || 'Jogador'}`;
      ctx.font = 'bold 12px system-ui';
      const tw = ctx.measureText(etiqueta).width + 14;
      const ly = p.y - 26;
      ctx.globalAlpha = 0.92 * fade;
      ctx.fillStyle = 'rgba(17, 18, 20, 0.9)';
      ctx.fillRect(p.x - tw / 2, ly - 10, tw, 20);
      ctx.strokeStyle = cor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p.x - tw / 2, ly - 10, tw, 20);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(etiqueta, p.x, ly + 0.5);
      ctx.restore();
    });
  }

  function obterIdsTokensTurnoAtivo() {
    if (RPG.initiative && RPG.initiative.obterIdsTokensTurnoAtivo) {
      return RPG.initiative.obterIdsTokensTurnoAtivo();
    }
    return new Set();
  }

  function atualizarAnimacaoTurno() {
    const agora = Date.now();
    const ids = obterIdsTokensTurnoAtivo();
    const temPings = limparPingsExpirados(agora);
    const temAtivo = ids.size > 0 || (focoDestaque && agora < focoDestaque.ate) || temPings;
    const tabVtt = document.getElementById('tab-vtt');
    const visivel = !tabVtt || tabVtt.classList.contains('active');

    if (temAtivo && visivel) {
      if (!animTurnoRaf) {
        const tick = () => {
          animTurnoRaf = null;
          const agoraTick = Date.now();
          const idsAgora = obterIdsTokensTurnoAtivo();
          const focoAtivo = focoDestaque && agoraTick < focoDestaque.ate;
          const pingsRestantes = limparPingsExpirados(agoraTick);
          const tabOk = !tabVtt || tabVtt.classList.contains('active');
          if (idsAgora.size > 0 || focoAtivo || pingsRestantes) {
            if (tabOk) {
              desenhar();
              animTurnoRaf = requestAnimationFrame(tick);
            }
          } else {
            focoDestaque = null;
            desenhar();
          }
        };
        animTurnoRaf = requestAnimationFrame(tick);
      }
    } else if (animTurnoRaf) {
      cancelAnimationFrame(animTurnoRaf);
      animTurnoRaf = null;
    }
  }

  function focarToken(tokenId) {
    const tok = tokenId && RPG.state.tokens ? RPG.state.tokens[tokenId] : null;
    if (!tok) return false;
    const w = canvas.width || wrap.clientWidth || 800;
    const h = canvas.height || wrap.clientHeight || 600;
    if (camera.scale < 0.75) camera.scale = 1;
    camera.x = w / 2 - tok.x * camera.scale;
    camera.y = h / 2 - tok.y * camera.scale;
    focoDestaque = { tokenId: tok.id, ate: Date.now() + 1400 };
    desenhar();
    atualizarAnimacaoTurno();
    return true;
  }

  function redimensionar() {
    canvas.width = wrap.clientWidth || 800;
    canvas.height = wrap.clientHeight || 600;
    desenhar();
    atualizarAnimacaoTurno();
  }

  function telaParaMundo(cx, cy) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (cx - r.left - camera.x) / camera.scale,
      y: (cy - r.top - camera.y) / camera.scale
    };
  }

  function escalaToken(t) {
    return Math.max(1, Math.min(4, Number(t && t.escala) || 1));
  }

  function raioToken(t) {
    return GRID * escalaToken(t) * 0.42;
  }

  function snap(v, escala = 1) {
    if (escala % 2 === 0) return Math.round(v / GRID) * GRID;
    return Math.floor(v / GRID) * GRID + GRID / 2;
  }

  function encontrarToken(wx, wy) {
    return Object.values(RPG.state.tokens).reverse().find((t) => {
      if (RPG.conditions && !RPG.conditions.ehVisivelParaMim(t)) return false;
      return Math.hypot(wx - t.x, wy - t.y) <= raioToken(t);
    }) || null;
  }

  function gerarHashImagem(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'timg_' + (h >>> 0).toString(16) + '_' + str.length.toString(36);
  }

  function obterSrcImagemToken(t) {
    if (!t) return null;
    if (t.imgHash && RPG.state.tokenImages && RPG.state.tokenImages[t.imgHash]) {
      return { chave: t.imgHash, src: RPG.state.tokenImages[t.imgHash], externa: false };
    }
    if (t.avatarUrl) {
      return { chave: t.avatarUrl, src: t.avatarUrl, externa: true };
    }
    return null;
  }

  function obterImagemTokenPronta(t) {
    const info = obterSrcImagemToken(t);
    if (!info) return null;

    let entry = cacheImagensToken.get(info.chave);
    if (!entry) {
      const img = new Image();
      if (info.externa) img.crossOrigin = 'anonymous';
      entry = { img, pronta: false, erro: false };
      cacheImagensToken.set(info.chave, entry);

      img.onload = () => {
        entry.pronta = true;
        entry.erro = false;
        desenhar();
      };
      img.onerror = () => {
        // Fallback silencioso para a bolinha colorida caso esteja offline ou a URL falhe
        entry.pronta = false;
        entry.erro = true;
        desenhar();
      };
      img.src = info.src;
    }

    if (entry.pronta && !entry.erro && entry.img.naturalWidth > 0) {
      return entry.img;
    }
    return null;
  }

  function receberImagemToken(hash, dataUrl) {
    if (!hash || !dataUrl) return;
    RPG.state.tokenImages = RPG.state.tokenImages || {};
    RPG.state.tokenImages[hash] = dataUrl;
    cacheImagensToken.delete(hash);
    RPG.saveLocal();
    desenhar();
    if (RPG.net && RPG.net.renderizarParticipantes) RPG.net.renderizarParticipantes();
    if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
  }

  function desenhar() {
    if (!canvas.width || !canvas.height) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(camera.x, camera.y);
    ctx.scale(camera.scale, camera.scale);

    const wArea = mapaImg ? mapaImg.width : 1800;
    const hArea = mapaImg ? mapaImg.height : 1200;

    // 1. Mapa
    if (mapaImg) ctx.drawImage(mapaImg, 0, 0);
    else { ctx.fillStyle = '#1b1d21'; ctx.fillRect(0, 0, wArea, hArea); }

    // 2. Grid
    if (mostrarGrid) {
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1 / camera.scale;
      ctx.beginPath();
      for (let x = 0; x <= wArea; x += GRID) { ctx.moveTo(x, 0); ctx.lineTo(x, hArea); }
      for (let y = 0; y <= hArea; y += GRID) { ctx.moveTo(0, y); ctx.lineTo(wArea, y); }
      ctx.stroke();
    }

    // 2b. Medidores de Área de Magia (abaixo dos tokens para não atrapalhar leitura nem cliques)
    if (Array.isArray(RPG.state.templates) && RPG.state.templates.length) {
      RPG.state.templates.forEach((tpl) => desenharTemplate(tpl, false));
    }
    if (modo === 'area' && areaEmColocacao) {
      desenharTemplate(areaEmColocacao, true);
    }

    // 3. Tokens
    const idsTurnoAtivo = obterIdsTokensTurnoAtivo();
    const agoraMs = Date.now();
    const pulso = 0.5 + 0.5 * Math.sin(agoraMs / 240);

    Object.values(RPG.state.tokens).forEach((t) => {
      if (RPG.conditions && !RPG.conditions.ehVisivelParaMim(t)) return;

      const esc = escalaToken(t);
      const raio = raioToken(t);
      const ehTurnoAtivo = idsTurnoAtivo.has(t.id);
      const ehFocado = focoDestaque && focoDestaque.tokenId === t.id && agoraMs < focoDestaque.ate;
      const condIds = RPG.conditions ? RPG.conditions.obterDoToken(t) : [];
      const ehInvisivel = condIds.includes('invisivel');

      ctx.save();
      if (ehInvisivel) {
        ctx.globalAlpha = 0.42;
      }

      // Halo/anel dourado pulsante para o token cujo turno está ativo na Iniciativa
      if (ehTurnoAtivo) {
        const raioHalo = raio + 6 + pulso * 5;
        ctx.save();
        ctx.beginPath();
        ctx.arc(t.x, t.y, raioHalo, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(251, 191, 36, ${(0.12 + pulso * 0.14).toFixed(3)})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(t.x, t.y, raio + 4 + pulso * 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 191, 36, ${(0.68 + pulso * 0.32).toFixed(3)})`;
        ctx.lineWidth = 3.5;
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 12 + pulso * 10;
        ctx.stroke();

        ctx.beginPath();
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -(agoraMs / 45);
        ctx.arc(t.x, t.y, raio + 9 + pulso * 2.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
        ctx.lineWidth = 2;
        ctx.shadowBlur = 0;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      } else if (ehFocado) {
        const prog = Math.max(0, (focoDestaque.ate - agoraMs) / 1400);
        ctx.save();
        ctx.beginPath();
        ctx.arc(t.x, t.y, raio + 4 + (1 - prog) * 14, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(prog * 0.95).toFixed(3)})`;
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.arc(t.x, t.y + 3, raio, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fill();

      const retrato = obterImagemTokenPronta(t);
      if (retrato) {
        // Fundo colorido (para PNG/WebP/SVG com transparência) + recorte circular object-fit: cover
        ctx.save();
        ctx.beginPath();
        ctx.arc(t.x, t.y, raio, 0, Math.PI * 2);
        ctx.fillStyle = t.cor;
        ctx.fill();
        ctx.clip();

        const iw = retrato.naturalWidth;
        const ih = retrato.naturalHeight;
        const lado = Math.min(iw, ih);
        const sx = (iw - lado) / 2;
        const sy = (ih - lado) / 2;
        ctx.drawImage(retrato, sx, sy, lado, lado, t.x - raio, t.y - raio, raio * 2, raio * 2);
        ctx.restore();

        // Borda na cor do token + anel dourado quando selecionado
        ctx.beginPath();
        ctx.arc(t.x, t.y, raio, 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = t.cor;
        ctx.stroke();

        if (t.id === tokenSelId) {
          ctx.beginPath();
          ctx.arc(t.x, t.y, raio + 2.5, 0, Math.PI * 2);
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#fbbf24';
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.arc(t.x, t.y, raio, 0, Math.PI * 2);
        ctx.fillStyle = t.cor;
        ctx.fill();
        ctx.lineWidth = t.id === tokenSelId ? 4 : 2;
        ctx.strokeStyle = t.id === tokenSelId ? '#fbbf24' : '#ffffff';
        ctx.stroke();

        ctx.fillStyle = '#fff';
        const fontSize = Math.round(15 + (esc - 1) * 7);
        ctx.font = `bold ${fontSize}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((t.nome || '?').slice(0, 2).toUpperCase(), t.x, t.y);
      }

      if (t.hpMax > 0) {
        const bw = GRID * esc * 0.84, bh = esc > 1 ? 8 : 6, bx = t.x - bw / 2, by = t.y - raio - (bh + 6);
        const pct = Math.max(0, Math.min(1, t.hp / t.hpMax));
        ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = pct > 0.5 ? '#22c55e' : pct > 0.25 ? '#eab308' : '#ef4444';
        ctx.fillRect(bx, by, bw * pct, bh);
      }

      ctx.font = '600 12px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelNome = ehTurnoAtivo ? `⚔️ ${t.nome}` : t.nome;
      const tw = ctx.measureText(labelNome).width + 10;
      ctx.fillStyle = ehTurnoAtivo ? 'rgba(120, 53, 15, 0.92)' : 'rgba(0,0,0,0.72)';
      ctx.fillRect(t.x - tw / 2, t.y + raio + 4, tw, 18);
      if (ehTurnoAtivo) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(t.x - tw / 2, t.y + raio + 4, tw, 18);
      }
      ctx.fillStyle = ehTurnoAtivo ? '#fef08a' : '#f2f3f5';
      ctx.fillText(labelNome, t.x, t.y + raio + 13);

      // Contorno fantasma discreto quando invisível (visível só para Mestre e dono)
      if (ehInvisivel) {
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.setLineDash([5, 4]);
        ctx.arc(t.x, t.y, raio + 2, 0, Math.PI * 2);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Selos circulares de condições no canto superior/borda direita (máx 4 + "+N")
      if (condIds.length > 0 && RPG.conditions) {
        ctx.save();
        ctx.globalAlpha = ehInvisivel ? 0.82 : 1;
        const visiveis = condIds.slice(0, 4);
        const extras = condIds.length - visiveis.length;
        const itens = visiveis.map((cid) => RPG.conditions.obter(cid)).filter(Boolean);
        if (extras > 0) {
          itens.push({ cor: '#1e1f22', texto: `+${extras}`, ehExtra: true });
        }

        const rBadge = esc > 1 ? 10.5 : 9;
        const distArco = raio + 2;
        const angInicio = -Math.PI * 0.34; // canto superior direito (livre da barra de HP no topo)
        const passoAng = Math.max(0.46, (rBadge * 2.08) / Math.max(20, distArco));

        itens.forEach((item, idx) => {
          const ang = angInicio + idx * passoAng;
          const bx = t.x + Math.cos(ang) * distArco;
          const by = t.y + Math.sin(ang) * distArco;

          ctx.beginPath();
          ctx.arc(bx, by, rBadge, 0, Math.PI * 2);
          ctx.fillStyle = item.cor || '#5865f2';
          ctx.fill();
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = item.ehExtra ? '#fbbf24' : '#111214';
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (item.ehExtra) {
            ctx.fillStyle = '#fef08a';
            ctx.font = `bold ${esc > 1 ? 10 : 9}px system-ui`;
            ctx.fillText(item.texto, bx, by + 0.5);
          } else {
            ctx.fillStyle = '#fff';
            ctx.font = `${esc > 1 ? 11 : 10}px system-ui`;
            ctx.fillText(item.icone, bx, by + 0.5);
          }
        });
        ctx.restore();
      }

      ctx.restore();
    });

    // 3b. Previews fantasmas de movimento (Modo Batalha)
    const desenharPreviewMovimento = (tok, tx, ty, etiqueta, corLinha = '#fbbf24') => {
      if (!tok) return;
      const raio = raioToken(tok);
      const dist = Math.hypot(tx - tok.x, ty - tok.y);
      const metros = (dist / GRID * 1.5).toFixed(1);
      const quads = (dist / GRID).toFixed(1);

      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([8, 6]);
      ctx.moveTo(tok.x, tok.y);
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = corLinha;
      ctx.lineWidth = 3 / camera.scale;
      ctx.stroke();
      ctx.setLineDash([]);

      // Token fantasma translúcido no destino
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.arc(tx, ty, raio, 0, Math.PI * 2);
      ctx.fillStyle = tok.cor;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = corLinha;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((tok.nome || '?').slice(0, 2).toUpperCase(), tx, ty);
      ctx.restore();

      // Rótulo de distância em metros
      const label = etiqueta || `${metros}m (${quads} q)`;
      const mx = (tok.x + tx) / 2;
      const my = (tok.y + ty) / 2 - 14;
      ctx.font = 'bold 12px system-ui';
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillRect(mx - w / 2, my - 10, w, 20);
      ctx.fillStyle = corLinha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, mx, my);
    };

    if (arrastandoPreview && RPG.state.tokens[arrastandoPreview.tokenId]) {
      const tk = RPG.state.tokens[arrastandoPreview.tokenId];
      desenharPreviewMovimento(tk, arrastandoPreview.x, arrastandoPreview.y, null, '#fbbf24');
    }
    if (RPG.state.myPendingAction && RPG.state.myPendingAction.kind === 'move') {
      const req = RPG.state.myPendingAction;
      const tk = RPG.state.tokens[req.tokenId];
      if (tk) desenharPreviewMovimento(tk, req.toX, req.toY, `⏳ ${req.distMeters}m (${req.distSquares} q)`, '#fbbf24');
    }
    if (RPG.permissions && RPG.permissions.isGM() && Array.isArray(RPG.state.pendingActions)) {
      RPG.state.pendingActions.forEach((req) => {
        if (req.kind !== 'move') return;
        const tk = RPG.state.tokens[req.tokenId];
        if (tk) desenharPreviewMovimento(tk, req.toX, req.toY, `⏳ ${req.tokenName}: ${req.distMeters}m`, '#38bdf8');
      });
    }

    // 4. Névoa de Guerra (Fog of War)
    if (RPG.state.fogEnabled) {
      if (fogCanvas.width !== wArea || fogCanvas.height !== hArea) {
        fogCanvas.width = wArea;
        fogCanvas.height = hArea;
      }
      fogCtx.globalCompositeOperation = 'source-over';
      fogCtx.clearRect(0, 0, wArea, hArea);
      fogCtx.fillStyle = RPG.state.souMestre ? 'rgba(0, 0, 0, 0.52)' : 'rgba(5, 5, 8, 0.98)';
      fogCtx.fillRect(0, 0, wArea, hArea);

      fogCtx.globalCompositeOperation = 'destination-out';
      RPG.state.fogRevealed.forEach((c) => {
        fogCtx.beginPath();
        fogCtx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        fogCtx.fill();
      });
      ctx.drawImage(fogCanvas, 0, 0);
    }

    // 5. Régua (1 quadrado = 1,5m)
    if (regua) {
      ctx.beginPath();
      ctx.setLineDash([8, 6]);
      ctx.moveTo(regua.x1, regua.y1);
      ctx.lineTo(regua.x2, regua.y2);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3 / camera.scale;
      ctx.stroke();
      ctx.setLineDash([]);

      const dist = Math.hypot(regua.x2 - regua.x1, regua.y2 - regua.y1);
      const label = `${(dist / GRID * 1.5).toFixed(1)}m (${(dist / GRID).toFixed(1)} q)`;
      const mx = (regua.x1 + regua.x2) / 2, my = (regua.y1 + regua.y2) / 2 - 14;
      ctx.font = 'bold 13px system-ui';
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(mx - w / 2, my - 10, w, 22);
      ctx.fillStyle = '#fbbf24'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, mx, my + 1);
    }

    // 6. Pings animados no mapa (sempre acima para destacar para toda a mesa)
    desenharPings(agoraMs);

    ctx.restore();
  }

  function carregarMapaDataUrl(dataUrl, customId = null) {
    RPG.state.mapaPresetId = null;
    RPG.state.mapaDataUrl = dataUrl;
    mapaCustomAtivoId = customId;
    RPG.saveLocal();
    const img = new Image();
    img.onload = () => { mapaImg = img; desenhar(); };
    img.src = dataUrl;
  }

  function carregarMapaPreset(presetId) {
    if (!presetId || !RPG.presetMaps) return false;
    const canvasPreset = RPG.presetMaps.renderizarCanvas(presetId);
    if (!canvasPreset) return false;
    RPG.state.mapaPresetId = presetId;
    RPG.state.mapaDataUrl = null;
    mapaCustomAtivoId = null;
    mapaImg = canvasPreset;
    RPG.saveLocal();
    desenhar();
    return true;
  }

  function limparMapa() {
    RPG.state.mapaPresetId = null;
    RPG.state.mapaDataUrl = null;
    mapaCustomAtivoId = null;
    mapaImg = null;
    RPG.saveLocal();
    desenhar();
  }

  // ===== BIBLIOTECA LOCAL "MEUS MAPAS" (INDEXEDDB) =====
  function abrirDbMapas() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB indisponível')); return; }
      const req = indexedDB.open('rpg_maps_db', 1);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains('meus_mapas')) {
          db.createObjectStore('meus_mapas', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function listarMeusMapas() {
    try {
      const db = await abrirDbMapas();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('meus_mapas', 'readonly');
        const req = tx.objectStore('meus_mapas').getAll();
        req.onsuccess = () => {
          const arr = Array.isArray(req.result) ? req.result : [];
          arr.sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0));
          db.close();
          resolve(arr);
        };
        req.onerror = () => { db.close(); reject(req.error); };
      });
    } catch (e) {
      return [];
    }
  }

  async function salvarMeuMapa(registro) {
    try {
      const db = await abrirDbMapas();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('meus_mapas', 'readwrite');
        tx.objectStore('meus_mapas').put(registro);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  async function excluirMeuMapa(id) {
    try {
      const db = await abrirDbMapas();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('meus_mapas', 'readwrite');
        tx.objectStore('meus_mapas').delete(id);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  async function substituirMeusMapas(lista) {
    if (!Array.isArray(lista)) return false;
    try {
      const db = await abrirDbMapas();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('meus_mapas', 'readwrite');
        const store = tx.objectStore('meus_mapas');
        store.clear();
        lista.forEach((m) => {
          if (m && m.id && m.dataUrl) store.put(m);
        });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  function getGridConfig() {
    return { mostrarGrid: !!mostrarGrid, grudarGrid: !!grudarGrid };
  }

  function setGridConfig(cfg = {}) {
    if (typeof cfg.mostrarGrid === 'boolean') {
      mostrarGrid = cfg.mostrarGrid;
      const elG = document.getElementById('chk-grid');
      if (elG) elG.checked = mostrarGrid;
    }
    if (typeof cfg.grudarGrid === 'boolean') {
      grudarGrid = cfg.grudarGrid;
      const elS = document.getElementById('chk-snap');
      if (elS) elS.checked = grudarGrid;
    }
    desenhar();
  }

  function gerarMiniaturaDataUrl(img, maxW = 300, maxH = 200) {
    const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
    const w = Math.max(1, Math.round(img.width * ratio));
    const h = Math.max(1, Math.round(img.height * ratio));
    const tc = document.createElement('canvas');
    tc.width = w;
    tc.height = h;
    tc.getContext('2d').drawImage(img, 0, 0, w, h);
    let u = tc.toDataURL('image/webp', 0.76);
    if (!u || !u.startsWith('data:image/webp')) u = tc.toDataURL('image/jpeg', 0.76);
    return u;
  }

  function comprimirMapaComMiniatura(file, maxDim, qualidade, callback) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio); h = Math.round(h * ratio);
        }
        const off = document.createElement('canvas');
        off.width = w; off.height = h;
        off.getContext('2d').drawImage(img, 0, 0, w, h);
        const dataUrl = off.toDataURL('image/jpeg', qualidade);
        const thumbUrl = gerarMiniaturaDataUrl(img, 300, 200);
        callback({ dataUrl, thumbUrl });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function fecharGaleriaMapas() {
    const modal = document.getElementById('maps-modal');
    if (modal) modal.classList.add('hidden');
  }

  async function renderizarGaleriaMapas() {
    const presetGrid = document.getElementById('preset-maps-grid');
    const myGrid = document.getElementById('my-maps-grid');
    if (!presetGrid || !myGrid) return;
    const esc = RPG.esc;

    // 1. Terrenos pré-prontos (Baldur's Gate 3 Dark Fantasy)
    const presets = (RPG.DATA && RPG.DATA.PRESET_MAPS) || [];
    presetGrid.innerHTML = presets.map((m) => {
      const thumb = RPG.presetMaps ? RPG.presetMaps.renderizarMiniatura(m.id) : '';
      const ativo = RPG.state.mapaPresetId === m.id;
      return `
        <article class="map-card${ativo ? ' ativo' : ''}" data-preset-map="${esc(m.id)}">
          <img class="map-thumb" src="${thumb}" alt="${esc(m.nome)}" />
          <div class="map-card-info">
            <div class="row between">
              <span class="map-card-title">${esc(m.nome)}</span>
              <span class="pill" style="background:${m.corTema};">${ativo ? '✓ Ativo' : '⚡ Leve'}</span>
            </div>
            <div class="map-card-sub">${esc(m.subtitulo)}</div>
          </div>
        </article>
      `;
    }).join('');

    presetGrid.querySelectorAll('[data-preset-map]').forEach((card) => {
      card.onclick = () => {
        const presetId = card.dataset.presetMap;
        if (carregarMapaPreset(presetId)) {
          if (RPG.net) RPG.net.enviarParaTodos({ tipo: 'MAP_PRESET', presetId });
          const meta = RPG.presetMaps && RPG.presetMaps.obterPreset(presetId);
          RPG.logSistema(`🗺️ Terreno carregado: ${meta ? meta.nome : presetId} (sync instantâneo)`);
          fecharGaleriaMapas();
        }
      };
    });

    // 2. Meus Mapas (IndexedDB)
    const meus = await listarMeusMapas();
    if (!meus.length) {
      myGrid.innerHTML = '<div class="meta-line" style="grid-column:1/-1;">Nenhum mapa importado ainda. Clique em "➕ Importar Mapa" para salvar PNG, JPG ou WebP aqui e reutilizar nas próximas sessões.</div>';
      return;
    }

    myGrid.innerHTML = meus.map((m) => {
      const ativo = !RPG.state.mapaPresetId && mapaCustomAtivoId === m.id;
      return `
        <article class="map-card${ativo ? ' ativo' : ''}" data-my-map="${esc(m.id)}">
          <img class="map-thumb" src="${m.thumbUrl || m.dataUrl}" alt="${esc(m.nome)}" />
          <div class="map-card-info">
            <div class="row between">
              <span class="map-card-title" title="${esc(m.nome)}">${esc(m.nome)}</span>
              <button class="btn-red btn-xs" data-del-my-map="${esc(m.id)}" title="Excluir de Meus Mapas">🗑️</button>
            </div>
            <div class="map-card-sub">${m.kb || Math.round((m.dataUrl || '').length / 1024)} KB • Salvo localmente</div>
          </div>
        </article>
      `;
    }).join('');

    myGrid.querySelectorAll('[data-my-map]').forEach((card) => {
      card.onclick = () => {
        const alvo = meus.find((x) => x.id === card.dataset.myMap);
        if (!alvo) return;
        carregarMapaDataUrl(alvo.dataUrl, alvo.id);
        if (RPG.net) RPG.net.enviarImagemEmChunks('mapa', alvo.dataUrl);
        RPG.logSistema(`🗺️ Mapa enviado: ${alvo.nome} (${alvo.kb || Math.round(alvo.dataUrl.length / 1024)} KB).`);
        fecharGaleriaMapas();
      };
    });

    myGrid.querySelectorAll('[data-del-my-map]').forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        await excluirMeuMapa(btn.dataset.delMyMap);
        renderizarGaleriaMapas();
      };
    });
  }

  function abrirGaleriaMapas() {
    const modal = document.getElementById('maps-modal');
    if (!modal) return Promise.resolve();
    modal.classList.remove('hidden');
    return renderizarGaleriaMapas();
  }

  function comprimirImagem(file, maxDim, qualidade, callback) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio); h = Math.round(h * ratio);
        }
        const off = document.createElement('canvas');
        off.width = w; off.height = h;
        off.getContext('2d').drawImage(img, 0, 0, w, h);
        callback(off.toDataURL('image/jpeg', qualidade));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function comprimirAvatarToken(file, callback) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        // Recorte quadrado central (cover) limitado a 256x256px
        const lado = Math.min(img.width, img.height);
        const sx = (img.width - lado) / 2;
        const sy = (img.height - lado) / 2;
        const dim = Math.max(1, Math.min(256, lado));

        const off = document.createElement('canvas');
        off.width = dim;
        off.height = dim;
        off.getContext('2d').drawImage(img, sx, sy, lado, lado, 0, 0, dim, dim);

        let dataUrl = off.toDataURL('image/webp', 0.82);
        if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
          dataUrl = off.toDataURL('image/jpeg', 0.82);
        }
        callback({
          dataUrl,
          hash: gerarHashImagem(dataUrl),
          width: dim,
          height: dim
        });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function abrirHandout(dataUrl, titulo = 'Handout da Mesa') {
    document.getElementById('handout-title').textContent = titulo;
    document.getElementById('handout-img').src = dataUrl;
    document.getElementById('handout-modal').classList.remove('hidden');
  }

  function atualizarBotaoLimparImagem(t) {
    if (!btnTokenImgClear) return;
    btnTokenImgClear.disabled = !(t && (t.imgHash || t.avatarUrl));
  }

  function atualizarOpcoesDonoToken() {
    if (!editDono) return;
    const atual = tokenSelId && RPG.state.tokens[tokenSelId] ? (RPG.state.tokens[tokenSelId].ownerPeerId || '') : '';
    const esc = RPG.esc;
    const opts = ['<option value="">Só Mestre</option>'];
    Object.entries(RPG.state.participantes || {}).forEach(([pid, info]) => {
      if (pid === RPG.state.peerId) return;
      opts.push(`<option value="${esc(pid)}">${esc(info.nome || pid)}</option>`);
    });
    if (atual && !RPG.state.participantes[atual]) {
      opts.push(`<option value="${esc(atual)}">Jogador (${esc(atual.slice(0, 6))})</option>`);
    }
    editDono.innerHTML = opts.join('');
    editDono.value = atual;
  }

  function selecionarToken(id) {
    tokenSelId = id;
    const t = RPG.state.tokens[id];
    if (!t || (RPG.permissions && !RPG.permissions.podeControlarToken(t, RPG.state.peerId))) {
      tokenSelId = null;
      painelToken.classList.remove('ativo');
      atualizarBotaoLimparImagem(null);
      if (RPG.conditions) {
        RPG.conditions.atualizarBotaoToken(null);
        RPG.conditions.fecharPopover();
      }
      if (RPG.combatBar && RPG.combatBar.render) RPG.combatBar.render();
      return;
    }
    editNome.value = t.nome; editHp.value = t.hp; editHpMax.value = t.hpMax; editCor.value = t.cor;
    if (editTipo) editTipo.value = RPG.permissions ? RPG.permissions.tipoToken(t) : (t.tipo || 'player');
    atualizarOpcoesDonoToken();
    atualizarBotaoLimparImagem(t);
    if (RPG.conditions) {
      RPG.conditions.atualizarBotaoToken(t);
      if (RPG.conditions.getPopoverTokenId && RPG.conditions.getPopoverTokenId() && RPG.conditions.getPopoverTokenId() !== t.id) {
        RPG.conditions.abrirPopover(t.id);
      }
    }
    painelToken.classList.add('ativo');
    if (RPG.combatBar && RPG.combatBar.render) RPG.combatBar.render();
  }

  function sincronizarPainelToken() {
    if (!tokenSelId) return;
    if (!RPG.state.tokens[tokenSelId]) {
      selecionarToken(null);
    } else {
      selecionarToken(tokenSelId);
    }
  }

  function aplicarImagemNoTokenSelecionado(resultado) {
    const t = RPG.state.tokens[tokenSelId];
    if (!t || !resultado || !resultado.dataUrl) return;
    RPG.state.tokenImages = RPG.state.tokenImages || {};
    RPG.state.tokenImages[resultado.hash] = resultado.dataUrl;
    cacheImagensToken.delete(resultado.hash);

    t.imgHash = resultado.hash;
    t.avatarUrl = '';
    atualizarBotaoLimparImagem(t);
    RPG.saveLocal();
    desenhar();

    if (RPG.net) {
      RPG.net.enviarParaTodos({ tipo: 'TOKEN_UPSERT', token: t });
      RPG.net.enviarImagemEmChunks('token_img', resultado.dataUrl, resultado.hash);
      if (RPG.net.renderizarParticipantes) RPG.net.renderizarParticipantes();
    }
    if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
    RPG.logSistema(`🖼️ Retrato aplicado em ${t.nome} (${resultado.width}x${resultado.height}px, ${Math.round(resultado.dataUrl.length / 1024)} KB).`);
  }

  function gerarRetratoDiceBearNoSelecionado() {
    const t = RPG.state.tokens[tokenSelId];
    if (!t) return;
    dicebearSalt++;
    const base = (t.nome || 'Aventureiro').trim();
    const seed = encodeURIComponent(dicebearSalt === 1 && !t.avatarUrl ? base : `${base}_${dicebearSalt}`);
    const url = `https://api.dicebear.com/9.x/adventurer/svg?seed=${seed}`;
    cacheImagensToken.delete(url);
    t.imgHash = '';
    t.avatarUrl = url;
    atualizarBotaoLimparImagem(t);
    RPG.saveLocal();
    desenhar();

    if (RPG.net) {
      RPG.net.enviarParaTodos({ tipo: 'TOKEN_UPSERT', token: t });
      if (RPG.net.renderizarParticipantes) RPG.net.renderizarParticipantes();
    }
    if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
    RPG.logSistema(`🎲 Retrato gerado (DiceBear) para ${t.nome}.`);
  }

  function removerImagemDoTokenSelecionado() {
    const t = RPG.state.tokens[tokenSelId];
    if (!t) return;
    t.imgHash = '';
    t.avatarUrl = '';
    atualizarBotaoLimparImagem(t);
    RPG.saveLocal();
    desenhar();

    if (RPG.net) {
      RPG.net.enviarParaTodos({ tipo: 'TOKEN_UPSERT', token: t });
      if (RPG.net.renderizarParticipantes) RPG.net.renderizarParticipantes();
    }
    if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
  }

  function definirModo(m) {
    modo = m;
    if (m !== 'area') {
      areaConfigAtual = null;
      areaEmColocacao = null;
      atualizarBannerArea('');
    }
    document.getElementById('btn-modo-mover').className = m === 'mover' ? 'btn-amber' : 'btn-sec';
    document.getElementById('btn-modo-regua').className = m === 'regua' ? 'btn-amber' : 'btn-sec';
    const btnArea = document.getElementById('btn-modo-area');
    if (btnArea) btnArea.className = m === 'area' ? 'btn-amber' : 'btn-sec';
    document.getElementById('btn-modo-fog').className = m === 'fog' ? 'btn-amber' : 'btn-sec';
    canvas.className = (m === 'regua' || m === 'area') ? 'modo-regua' : m === 'fog' ? 'modo-fog' : '';
  }

  function revelarFogEm(wx, wy) {
    if (!RPG.state.fogEnabled) {
      RPG.state.fogEnabled = true;
      document.getElementById('chk-fog').checked = true;
    }
    const circle = { x: Math.round(wx), y: Math.round(wy), r: 95 };
    RPG.state.fogRevealed.push(circle);
    desenhar();
    RPG.net.enviarParaTodos({ tipo: 'FOG_ADD', circle, fogEnabled: RPG.state.fogEnabled });
  }

  function init() {
    window.addEventListener('resize', redimensionar);
    canvas.style.touchAction = 'none';

    // Encaminha toque (1 dedo) para os mesmos eventos de interação do Canvas (mover, arrastar tokens, régua, áreas e toque longo para Ping)
    let touchAtivoId = null;
    const despacharMouseDeToque = (target, mouseType, touch) => {
      if (!touch) return;
      target.dispatchEvent(new MouseEvent(mouseType, {
        bubbles: true,
        cancelable: true,
        clientX: touch.clientX,
        clientY: touch.clientY,
        button: 0,
        buttons: mouseType === 'mouseup' ? 0 : 1
      }));
    };
    canvas.addEventListener('touchstart', (e) => {
      if (!e.changedTouches || !e.changedTouches.length) return;
      if (e.touches.length > 1) {
        cancelarLongPressPing();
        return;
      }
      e.preventDefault();
      const t = e.changedTouches[0];
      touchAtivoId = t.identifier;
      despacharMouseDeToque(canvas, 'mousedown', t);
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      if (touchAtivoId === null) return;
      const t = Array.from(e.touches).find((x) => x.identifier === touchAtivoId);
      if (!t) return;
      e.preventDefault();
      despacharMouseDeToque(window, 'mousemove', t);
    }, { passive: false });
    const finalizarToque = (e) => {
      if (touchAtivoId === null) return;
      const t = Array.from(e.changedTouches || []).find((x) => x.identifier === touchAtivoId);
      if (!t) return;
      e.preventDefault();
      touchAtivoId = null;
      despacharMouseDeToque(window, 'mouseup', t);
    };
    canvas.addEventListener('touchend', finalizarToque, { passive: false });
    canvas.addEventListener('touchcancel', finalizarToque, { passive: false });

    canvas.addEventListener('mousedown', (e) => {
      if (RPG.conditions) RPG.conditions.esconderTooltip();
      fecharMenuAreas();
      cancelarLongPressPing();
      const pos = telaParaMundo(e.clientX, e.clientY);
      ultimoMouse = { x: e.clientX, y: e.clientY };

      // Alt + Clique esquerdo: Ping instantâneo no mapa (em qualquer modo, sem arrastar tokens)
      if (e.altKey && e.button === 0) {
        e.preventDefault();
        dispararPing(pos.x, pos.y);
        return;
      }

      if (modo === 'area' && areaConfigAtual && e.button === 0) {
        const direcional = areaConfigAtual.forma === 'cone' || areaConfigAtual.forma === 'linha';
        if (direcional) {
          if (!areaEmColocacao || !areaEmColocacao.origemFixada) {
            areaEmColocacao = {
              forma: areaConfigAtual.forma,
              metros: areaConfigAtual.metros,
              larguraMetros: areaConfigAtual.larguraMetros || 1.5,
              label: areaConfigAtual.label,
              cor: corAreaAtual,
              x: Math.round(pos.x),
              y: Math.round(pos.y),
              angle: 0,
              origemFixada: true
            };
            atualizarBannerArea(`📐 ${areaConfigAtual.label}: mova o mouse para girar a direção e clique novamente para fixar (Esc cancela).`);
            desenhar();
            return;
          }
          // Segundo clique: fixa a área direcional e sincroniza via P2P
          const ang = Math.atan2(pos.y - areaEmColocacao.y, pos.x - areaEmColocacao.x);
          const tpl = {
            id: 'tpl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            forma: areaEmColocacao.forma,
            metros: areaEmColocacao.metros,
            larguraMetros: areaEmColocacao.larguraMetros || 1.5,
            label: areaEmColocacao.label,
            cor: areaEmColocacao.cor,
            x: areaEmColocacao.x,
            y: areaEmColocacao.y,
            angle: Number.isFinite(ang) ? ang : 0,
            autor: RPG.getNome ? RPG.getNome() : 'Jogador'
          };
          adicionarTemplateRemoto(tpl);
          if (RPG.net) RPG.net.enviarParaTodos({ tipo: 'TEMPLATE_ADD', template: tpl });
          cancelarColocacaoArea(true);
          return;
        }
        // Esfera ou Cubo: posiciona imediatamente no clique
        const tpl = {
          id: 'tpl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          forma: areaConfigAtual.forma,
          metros: areaConfigAtual.metros,
          larguraMetros: areaConfigAtual.larguraMetros || 1.5,
          label: areaConfigAtual.label,
          cor: corAreaAtual,
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          angle: 0,
          autor: RPG.getNome ? RPG.getNome() : 'Jogador'
        };
        adicionarTemplateRemoto(tpl);
        if (RPG.net) RPG.net.enviarParaTodos({ tipo: 'TEMPLATE_ADD', template: tpl });
        cancelarColocacaoArea(true);
        return;
      }

      if (modo === 'regua') { regua = { x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y }; desenhar(); return; }
      if (modo === 'fog') {
        if (RPG.permissions && !RPG.permissions.isGM()) return;
        pintandoFog = true; revelarFogEm(pos.x, pos.y); return;
      }

      const tok = encontrarToken(pos.x, pos.y);
      if (tok) {
        if (RPG.permissions && !RPG.permissions.podeControlarToken(tok, RPG.state.peerId)) {
          selecionarToken(null);
          arrastandoCam = true;
          const ehMon = RPG.permissions.ehMonstroOuNpc(tok);
          RPG.logSistema(ehMon ? '🔒 Apenas o Mestre pode mover ou editar Monstros/NPCs.' : '🔒 Este token pertence a outro participante.');
        } else {
          selecionarToken(tok.id);
          if (!RPG.permissions || RPG.permissions.podeMoverTokenDireto(tok)) {
            arrastandoToken = tok.id;
          } else {
            // Jogador no Modo Batalha: arrasta apenas preview fantasma
            arrastandoPreview = { tokenId: tok.id, x: tok.x, y: tok.y };
          }
        }
      } else {
        selecionarToken(null);
        arrastandoCam = true;
        // Clique longo (~500ms) sem arrastar dispara Ping no mapa
        if (e.button === 0) {
          const sx = e.clientX;
          const sy = e.clientY;
          const wx = pos.x;
          const wy = pos.y;
          longPressPing = {
            startClientX: sx,
            startClientY: sy,
            wx,
            wy,
            timer: setTimeout(() => {
              longPressPing = null;
              arrastandoCam = false;
              dispararPing(wx, wy);
            }, 500)
          };
        }
      }
      desenhar();
    });

    window.addEventListener('mousemove', (e) => {
      if (longPressPing) {
        const moveDist = Math.hypot(e.clientX - longPressPing.startClientX, e.clientY - longPressPing.startClientY);
        if (moveDist > 6) cancelarLongPressPing();
      }
      if (modo === 'area' && areaConfigAtual) {
        const p = telaParaMundo(e.clientX, e.clientY);
        if (areaEmColocacao && areaEmColocacao.origemFixada) {
          areaEmColocacao.angle = Math.atan2(p.y - areaEmColocacao.y, p.x - areaEmColocacao.x);
        } else {
          areaEmColocacao = {
            forma: areaConfigAtual.forma,
            metros: areaConfigAtual.metros,
            larguraMetros: areaConfigAtual.larguraMetros || 1.5,
            label: areaConfigAtual.label,
            cor: corAreaAtual,
            x: Math.round(p.x),
            y: Math.round(p.y),
            angle: 0,
            origemFixada: false
          };
        }
        desenhar();
        return;
      }
      if (regua) { const p = telaParaMundo(e.clientX, e.clientY); regua.x2 = p.x; regua.y2 = p.y; desenhar(); return; }
      if (pintandoFog) {
        const agora = Date.now();
        if (agora - ultimoEnvio > 120) { ultimoEnvio = agora; const p = telaParaMundo(e.clientX, e.clientY); revelarFogEm(p.x, p.y); }
        return;
      }
      if (arrastandoPreview && RPG.state.tokens[arrastandoPreview.tokenId]) {
        const p = telaParaMundo(e.clientX, e.clientY);
        arrastandoPreview.x = p.x;
        arrastandoPreview.y = p.y;
        desenhar();
        return;
      }
      if (arrastandoToken && RPG.state.tokens[arrastandoToken]) {
        const p = telaParaMundo(e.clientX, e.clientY);
        RPG.state.tokens[arrastandoToken].x = p.x; RPG.state.tokens[arrastandoToken].y = p.y;
        desenhar();
        const agora = Date.now();
        if (agora - ultimoEnvio > 40) { ultimoEnvio = agora; RPG.net.enviarParaTodos({ tipo: 'TOKEN_MOVE', id: arrastandoToken, x: p.x, y: p.y }); }
        return;
      }
      if (arrastandoCam) {
        camera.x += e.clientX - ultimoMouse.x; camera.y += e.clientY - ultimoMouse.y;
        ultimoMouse = { x: e.clientX, y: e.clientY }; desenhar();
      }
    });

    canvas.addEventListener('mousemove', (e) => {
      if (!RPG.conditions) return;
      if (arrastandoToken || arrastandoPreview || arrastandoCam || regua || pintandoFog) {
        RPG.conditions.esconderTooltip();
        return;
      }
      const pos = telaParaMundo(e.clientX, e.clientY);
      const tok = encontrarToken(pos.x, pos.y);
      if (tok && RPG.conditions.obterDoToken(tok).length > 0) {
        RPG.conditions.mostrarTooltip(tok, e.clientX, e.clientY);
      } else {
        RPG.conditions.esconderTooltip();
      }
    });
    canvas.addEventListener('mouseleave', () => {
      if (RPG.conditions) RPG.conditions.esconderTooltip();
    });

    window.addEventListener('mouseup', () => {
      cancelarLongPressPing();
      if (arrastandoPreview && RPG.state.tokens[arrastandoPreview.tokenId]) {
        const t = RPG.state.tokens[arrastandoPreview.tokenId];
        const esc = escalaToken(t);
        const destX = grudarGrid ? snap(arrastandoPreview.x, esc) : arrastandoPreview.x;
        const destY = grudarGrid ? snap(arrastandoPreview.y, esc) : arrastandoPreview.y;
        const dist = Math.hypot(destX - t.x, destY - t.y);
        arrastandoPreview = null;
        if (dist > 8 && RPG.permissions) {
          const distSquares = dist / GRID;
          const distMeters = distSquares * 1.5;
          RPG.permissions.solicitarMovimento(t, destX, destY, distMeters, distSquares);
        }
        desenhar();
      }
      if (arrastandoToken && RPG.state.tokens[arrastandoToken]) {
        const t = RPG.state.tokens[arrastandoToken];
        const esc = escalaToken(t);
        if (grudarGrid) { t.x = snap(t.x, esc); t.y = snap(t.y, esc); desenhar(); }
        RPG.saveLocal();
        RPG.net.enviarParaTodos({ tipo: 'TOKEN_MOVE', id: t.id, x: t.x, y: t.y });
      }
      arrastandoToken = null; arrastandoPreview = null; arrastandoCam = false; pintandoFog = false;
      if (regua) { regua = null; desenhar(); }
    });

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const fator = e.deltaY < 0 ? 1.1 : 0.9;
      const nova = Math.max(0.3, Math.min(3, camera.scale * fator));
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      camera.x = mx - (mx - camera.x) * (nova / camera.scale);
      camera.y = my - (my - camera.y) * (nova / camera.scale);
      camera.scale = nova;
      desenhar();
    }, { passive: false });

    // Toolbar e Galeria de Mapas (controles de mapa/handout/token/névoa restritos ao Mestre)
    document.getElementById('btn-mapa').onclick = () => {
      if (RPG.permissions && !RPG.permissions.isGM()) return;
      abrirGaleriaMapas();
    };
    document.getElementById('btn-fechar-mapas').onclick = fecharGaleriaMapas;
    document.getElementById('btn-importar-mapa').onclick = () => {
      if (RPG.permissions && !RPG.permissions.isGM()) return;
      document.getElementById('input-mapa').click();
    };
    document.getElementById('btn-limpar-mapa').onclick = () => {
      if (RPG.permissions && !RPG.permissions.isGM()) return;
      limparMapa();
      if (RPG.net) RPG.net.enviarParaTodos({ tipo: 'MAP_PRESET', presetId: '' });
      RPG.logSistema('🗺️ Mapa limpo (grid padrão).');
      fecharGaleriaMapas();
    };
    document.getElementById('maps-modal').addEventListener('click', (e) => {
      if (e.target && e.target.id === 'maps-modal') fecharGaleriaMapas();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        fecharGaleriaMapas();
        fecharMenuAreas();
        if (modo === 'area' || areaEmColocacao) cancelarColocacaoArea(true);
      }
    });

    document.getElementById('input-mapa').onchange = (e) => {
      if (RPG.permissions && !RPG.permissions.isGM()) { e.target.value = ''; return; }
      const f = e.target.files[0]; if (!f) return;
      comprimirMapaComMiniatura(f, 1400, 0.78, async ({ dataUrl, thumbUrl }) => {
        const id = 'map_' + Date.now();
        const nome = (f.name || 'Mapa personalizado').replace(/\.[^.]+$/, '');
        const kb = Math.round(dataUrl.length / 1024);
        await salvarMeuMapa({ id, nome, dataUrl, thumbUrl, kb, criadoEm: Date.now() });
        carregarMapaDataUrl(dataUrl, id);
        if (RPG.net) RPG.net.enviarImagemEmChunks('mapa', dataUrl);
        RPG.logSistema(`🗺️ Mapa "${nome}" salvo em Meus Mapas e enviado (${kb} KB).`);
        fecharGaleriaMapas();
      });
      e.target.value = '';
    };

    document.getElementById('btn-handout').onclick = () => {
      if (RPG.permissions && !RPG.permissions.isGM()) return;
      document.getElementById('input-handout').click();
    };
    document.getElementById('input-handout').onchange = (e) => {
      if (RPG.permissions && !RPG.permissions.isGM()) { e.target.value = ''; return; }
      const f = e.target.files[0]; if (!f) return;
      comprimirImagem(f, 1100, 0.8, (url) => {
        abrirHandout(url, f.name);
        RPG.net.enviarImagemEmChunks('handout', url, f.name);
        RPG.logSistema(`Handout projetado: ${f.name}`);
      });
      e.target.value = '';
    };
    document.getElementById('btn-fechar-handout').onclick = () => document.getElementById('handout-modal').classList.add('hidden');

    document.getElementById('btn-add-token').onclick = () => {
      if (RPG.permissions && !RPG.permissions.isGM()) return;
      const cores = ['#3b82f6', '#ef4444', '#10b981', '#a855f7', '#f59e0b', '#ec4899'];
      const id = 'tok_' + Date.now();
      const cx = (canvas.width / 2 - camera.x) / camera.scale;
      const cy = (canvas.height / 2 - camera.y) / camera.scale;
      const tok = {
        id, nome: RPG.state.sheet.nome || RPG.getNome(),
        x: grudarGrid ? snap(cx) : cx, y: grudarGrid ? snap(cy) : cy,
        cor: cores[Math.floor(Math.random() * cores.length)],
        hp: Number(RPG.state.sheet.pvAtual) || 20, hpMax: Number(RPG.state.sheet.pvMax) || 20,
        tipo: 'player', ownerPeerId: '', conditions: []
      };
      RPG.state.tokens[id] = tok; selecionarToken(id); RPG.saveLocal(); desenhar();
      RPG.net.enviarParaTodos({ tipo: 'TOKEN_UPSERT', token: tok });
      if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
    };

    document.getElementById('btn-modo-mover').onclick = () => { fecharMenuAreas(); definirModo('mover'); };
    document.getElementById('btn-modo-regua').onclick = () => { fecharMenuAreas(); definirModo('regua'); };
    const btnModoArea = document.getElementById('btn-modo-area');
    const areaMenu = document.getElementById('vtt-area-menu');
    if (btnModoArea && areaMenu) {
      btnModoArea.onclick = (e) => {
        e.stopPropagation();
        const abrir = areaMenu.classList.contains('hidden');
        areaMenu.classList.toggle('hidden', !abrir);
      };
      areaMenu.querySelectorAll('[data-area-preset]').forEach((btn) => {
        btn.onclick = () => selecionarAreaPreset(btn.dataset.areaPreset);
      });
      areaMenu.querySelectorAll('[data-area-cor]').forEach((btn) => {
        btn.onclick = () => {
          corAreaAtual = btn.dataset.areaCor || '#f97316';
          areaMenu.querySelectorAll('[data-area-cor]').forEach((b) => {
            b.classList.toggle('ativo', b === btn);
          });
          if (areaEmColocacao) {
            areaEmColocacao.cor = corAreaAtual;
            desenhar();
          }
        };
      });
      document.addEventListener('click', (e) => {
        if (!areaMenu.classList.contains('hidden') && !areaMenu.contains(e.target) && e.target !== btnModoArea) {
          fecharMenuAreas();
        }
      });
    }
    const btnClearAreas = document.getElementById('btn-clear-areas');
    if (btnClearAreas) btnClearAreas.onclick = () => { limparTemplates(true); fecharMenuAreas(); };
    const btnClearAreasBar = document.getElementById('btn-clear-areas-bar');
    if (btnClearAreasBar) btnClearAreasBar.onclick = () => limparTemplates(true);
    const btnCancelArea = document.getElementById('btn-cancel-area');
    if (btnCancelArea) btnCancelArea.onclick = () => cancelarColocacaoArea(true);

    document.getElementById('btn-modo-fog').onclick = () => {
      if (RPG.permissions && !RPG.permissions.isGM()) return;
      fecharMenuAreas();
      definirModo('fog');
    };
    document.getElementById('chk-grid').onchange = (e) => { mostrarGrid = e.target.checked; desenhar(); };
    document.getElementById('chk-snap').onchange = (e) => { grudarGrid = e.target.checked; };
    document.getElementById('chk-fog').onchange = (e) => {
      if (RPG.permissions && !RPG.permissions.isGM()) { e.target.checked = RPG.state.fogEnabled; return; }
      RPG.state.fogEnabled = e.target.checked; desenhar();
      RPG.net.enviarParaTodos({ tipo: 'FOG_UPDATE', fogEnabled: RPG.state.fogEnabled, fogRevealed: RPG.state.fogRevealed });
    };
    document.getElementById('btn-fog-reset').onclick = () => {
      if (RPG.permissions && !RPG.permissions.isGM()) return;
      RPG.state.fogRevealed = []; desenhar();
      RPG.net.enviarParaTodos({ tipo: 'FOG_UPDATE', fogEnabled: RPG.state.fogEnabled, fogRevealed: [] });
    };
    document.getElementById('btn-zoom-in').onclick = () => { camera.scale = Math.min(3, camera.scale * 1.2); desenhar(); };
    document.getElementById('btn-zoom-out').onclick = () => { camera.scale = Math.max(0.3, camera.scale / 1.2); desenhar(); };
    document.getElementById('btn-zoom-reset').onclick = () => { camera.x = 0; camera.y = 0; camera.scale = 1; desenhar(); };

    const salvarTok = () => {
      const t = RPG.state.tokens[tokenSelId]; if (!t) return;
      if (RPG.permissions && !RPG.permissions.podeControlarToken(t, RPG.state.peerId)) return;
      t.nome = editNome.value || 'Token'; t.hp = Number(editHp.value) || 0;
      t.hpMax = Number(editHpMax.value) || 0; t.cor = editCor.value;
      if (RPG.permissions && RPG.permissions.isGM()) {
        if (editTipo) t.tipo = editTipo.value;
        if (editDono) t.ownerPeerId = editDono.value;
      }
      RPG.saveLocal();
      desenhar(); RPG.net.enviarParaTodos({ tipo: 'TOKEN_UPSERT', token: t });
      if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
    };
    [editNome, editHp, editHpMax, editCor].forEach((el) => el.addEventListener('input', salvarTok));
    if (editTipo) editTipo.addEventListener('change', salvarTok);
    if (editDono) editDono.addEventListener('change', salvarTok);

    const btnTokAcao = document.getElementById('btn-token-acao');
    if (btnTokAcao) {
      btnTokAcao.onclick = () => {
        if (RPG.permissions) RPG.permissions.abrirModalAcao(tokenSelId || '');
      };
    }

    document.getElementById('btn-token-img').onclick = () => {
      if (!tokenSelId) return;
      document.getElementById('input-token-img').click();
    };
    document.getElementById('input-token-img').onchange = (e) => {
      const f = e.target.files[0];
      if (f && tokenSelId) {
        comprimirAvatarToken(f, aplicarImagemNoTokenSelecionado);
      }
      e.target.value = '';
    };
    document.getElementById('btn-token-dicebear').onclick = gerarRetratoDiceBearNoSelecionado;
    document.getElementById('btn-token-img-clear').onclick = removerImagemDoTokenSelecionado;

    document.getElementById('btn-del-token').onclick = () => {
      if (!tokenSelId || (RPG.permissions && !RPG.permissions.isGM())) return;
      const id = tokenSelId; delete RPG.state.tokens[id]; selecionarToken(null); RPG.saveLocal(); desenhar();
      RPG.net.enviarParaTodos({ tipo: 'TOKEN_DELETE', id });
      if (RPG.net && RPG.net.renderizarParticipantes) RPG.net.renderizarParticipantes();
      if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
    };

    if (RPG.state.mapaPresetId) carregarMapaPreset(RPG.state.mapaPresetId);
    atualizarBadgeAreas();
    redimensionar();
  }

  function posicaoLivre(baseX, baseY, escala) {
    const passo = GRID * escala;
    const ocupada = (px, py) => Object.values(RPG.state.tokens).some((t) => {
      const distMin = (raioToken(t) + GRID * escala * 0.42) * 0.85;
      return Math.hypot(t.x - px, t.y - py) < distMin;
    });

    const sx0 = grudarGrid ? snap(baseX, escala) : baseX;
    const sy0 = grudarGrid ? snap(baseY, escala) : baseY;
    if (!ocupada(sx0, sy0)) return { x: sx0, y: sy0 };

    // Espiral em grade a partir do centro da câmera para evitar sobreposição
    for (let anel = 1; anel <= 8; anel++) {
      for (let dy = -anel; dy <= anel; dy++) {
        for (let dx = -anel; dx <= anel; dx++) {
          if (Math.abs(dx) !== anel && Math.abs(dy) !== anel) continue;
          const cx = sx0 + dx * passo;
          const cy = sy0 + dy * passo;
          if (!ocupada(cx, cy)) return { x: cx, y: cy };
        }
      }
    }
    return { x: sx0 + passo, y: sy0 + passo };
  }

  function invocarTokens(lista) {
    const w = canvas.width || wrap.clientWidth || 800;
    const h = canvas.height || wrap.clientHeight || 600;
    const baseX = (w / 2 - camera.x) / camera.scale;
    const baseY = (h / 2 - camera.y) / camera.scale;
    const criados = [];

    lista.forEach((spec, idx) => {
      const esc = Math.max(1, Math.min(4, Number(spec.escala) || 1));
      const pos = posicaoLivre(baseX, baseY, esc);
      const id = 'tok_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 1000);
      const tok = {
        id,
        nome: spec.nome || 'Monstro',
        x: pos.x,
        y: pos.y,
        cor: spec.cor || '#ef4444',
        hp: Number(spec.hp) || 10,
        hpMax: Number(spec.hpMax || spec.hp) || 10,
        escala: esc,
        tipo: spec.tipo || 'monster',
        ownerPeerId: spec.ownerPeerId || '',
        avatarUrl: spec.avatarUrl || '',
        sheetLinked: Boolean(spec.sheetLinked),
        conditions: Array.isArray(spec.conditions) ? spec.conditions.slice() : []
      };
      RPG.state.tokens[id] = tok;
      criados.push(tok);
      if (RPG.net) RPG.net.enviarParaTodos({ tipo: 'TOKEN_UPSERT', token: tok });
    });

    RPG.saveLocal();
    desenhar();
    if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
    return criados;
  }

  function criarOuAtualizarTokenDaFicha(sheet) {
    if (!sheet) return null;
    const nome = (sheet.nome || RPG.getNome() || 'Aventureiro').trim();
    const hp = Number(sheet.pvAtual) || 10;
    const hpMax = Math.max(1, Number(sheet.pvMax) || hp);
    const cls = (RPG.DATA && RPG.DATA.CLASSES || []).find((c) => c.id === sheet.classeId);
    const cor = (cls && cls.corCard) || '#3b82f6';
    const avatarUrl = sheet.avatarUrl || '';

    const tokens = Object.values(RPG.state.tokens || {});
    const meuId = RPG.state.peerId;
    const souMestre = !RPG.permissions || RPG.permissions.isGM();

    let existente = tokens.find((t) => t.sheetLinked && (!RPG.permissions || RPG.permissions.podeControlarToken(t, meuId)));
    if (!existente && !souMestre && meuId) {
      existente = tokens.find((t) => t.ownerPeerId === meuId && (!RPG.permissions || !RPG.permissions.ehMonstroOuNpc(t)));
    }
    if (!existente && souMestre) {
      existente = tokens.find((t) => (t.nome || '').trim().toLowerCase() === nome.toLowerCase() && (!RPG.permissions || !RPG.permissions.ehMonstroOuNpc(t)));
    }

    if (existente) {
      existente.nome = nome;
      existente.hp = hp;
      existente.hpMax = hpMax;
      existente.cor = cor;
      if (avatarUrl && !existente.imgHash) existente.avatarUrl = avatarUrl;
      existente.sheetLinked = true;
      RPG.saveLocal();
      selecionarToken(existente.id);
      desenhar();
      if (RPG.net) {
        RPG.net.enviarParaTodos({ tipo: 'TOKEN_UPSERT', token: existente });
        if (RPG.net.renderizarParticipantes) RPG.net.renderizarParticipantes();
      }
      if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
      return { acao: 'atualizado', token: existente };
    }

    if (!souMestre) {
      return { acao: 'sem_permissao', token: null };
    }

    const criados = invocarTokens([{
      nome,
      hp,
      hpMax,
      cor,
      escala: 1,
      tipo: 'player',
      ownerPeerId: '',
      avatarUrl,
      sheetLinked: true
    }]);
    if (criados.length) selecionarToken(criados[0].id);
    if (RPG.net && RPG.net.renderizarParticipantes) RPG.net.renderizarParticipantes();
    return { acao: 'criado', token: criados[0] || null };
  }

  return {
    init,
    desenhar,
    redimensionar,
    carregarMapaDataUrl,
    carregarMapaPreset,
    limparMapa,
    abrirGaleriaMapas,
    listarMeusMapas,
    salvarMeuMapa,
    substituirMeusMapas,
    getGridConfig,
    setGridConfig,
    abrirHandout,
    invocarTokens,
    criarOuAtualizarTokenDaFicha,
    receberImagemToken,
    sincronizarPainelToken,
    atualizarOpcoesDonoToken,
    comprimirAvatarToken,
    obterSrcImagemToken,
    focarToken,
    atualizarAnimacaoTurno,
    adicionarTemplateRemoto,
    limparTemplates,
    receberPing,
    dispararPing,
    selecionarAreaPreset,
    getTokenSelecionadoId: () => tokenSelId
  };
})();
