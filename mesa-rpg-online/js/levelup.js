window.RPG = window.RPG || {};

/**
 * Fase 3 — Sistema de Subir/Diminuir Nível (Level Up) controlado exclusivamente pelo Mestre
 * com histórico de snapshots para reversão segura e guia passo a passo D&D 5e / 2024.
 */
window.RPG.levelup = (function () {
  const ATTRS = ['FOR', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
  const NIVEIS_ASI = new Set([4, 8, 12, 16, 19]);
  const FULL_CASTERS = new Set(['bardo', 'clerigo', 'druida', 'feiticeiro', 'mago']);
  const HALF_CASTERS = new Set(['paladino', 'ranger']);

  // Tabela oficial D&D 5e / 2024 de Espaços de Magia (Conjuradores Plenos, níveis 1 a 20)
  const FULL_SLOTS = {
    1:  { 1: 2 },
    2:  { 1: 3 },
    3:  { 1: 4, 2: 2 },
    4:  { 1: 4, 2: 3 },
    5:  { 1: 4, 2: 3, 3: 2 },
    6:  { 1: 4, 2: 3, 3: 3 },
    7:  { 1: 4, 2: 3, 3: 3, 4: 1 },
    8:  { 1: 4, 2: 3, 3: 3, 4: 2 },
    9:  { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 },
    10: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 },
    11: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 },
    12: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 },
    13: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 },
    14: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 },
    15: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 },
    16: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 },
    17: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1, 9: 1 },
    18: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 1, 7: 1, 8: 1, 9: 1 },
    19: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 1, 8: 1, 9: 1 },
    20: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 }
  };

  // Tabela oficial de Espaços de Magia (Meio-Conjuradores: Paladino / Ranger)
  const HALF_SLOTS = {
    1: {},
    2:  { 1: 2 },
    3:  { 1: 3 },
    4:  { 1: 3 },
    5:  { 1: 4, 2: 2 },
    6:  { 1: 4, 2: 2 },
    7:  { 1: 4, 2: 3 },
    8:  { 1: 4, 2: 3 },
    9:  { 1: 4, 2: 3, 3: 2 },
    10: { 1: 4, 2: 3, 3: 2 },
    11: { 1: 4, 2: 3, 3: 3 },
    12: { 1: 4, 2: 3, 3: 3 },
    13: { 1: 4, 2: 3, 3: 3, 4: 1 },
    14: { 1: 4, 2: 3, 3: 3, 4: 1 },
    15: { 1: 4, 2: 3, 3: 3, 4: 2 },
    16: { 1: 4, 2: 3, 3: 3, 4: 2 },
    17: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 },
    18: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 },
    19: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 },
    20: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 }
  };

  let modalAberto = false;
  let luDraft = null;

  function obterClasse(id) {
    return (RPG.DATA && RPG.DATA.CLASSES || []).find((c) => c.id === id) || null;
  }

  function facesDadoVida(cls, dadoVidaStr) {
    const src = (cls && cls.dadoVida) || dadoVidaStr || '1d8';
    const m = String(src).match(/d(\d+)/i);
    return m ? parseInt(m[1], 10) : 8;
  }

  function calcularSpellSlots(classeId, nivel) {
    const nv = Math.max(1, Math.min(20, Number(nivel) || 1));
    if (FULL_CASTERS.has(classeId)) {
      const slots = Object.assign({}, FULL_SLOTS[nv] || {});
      const circuloMax = Math.max(0, ...Object.keys(slots).map(Number));
      return { tipo: 'slots', slots, circuloMax, ganhaTruque: nv === 4 || nv === 10 };
    }
    if (HALF_CASTERS.has(classeId)) {
      const slots = Object.assign({}, HALF_SLOTS[nv] || {});
      const circuloMax = Object.keys(slots).length ? Math.max(...Object.keys(slots).map(Number)) : 0;
      return { tipo: circuloMax > 0 ? 'slots' : 'none', slots, circuloMax, ganhaTruque: false };
    }
    if (classeId === 'bruxo') {
      const qtd = nv >= 17 ? 4 : nv >= 11 ? 3 : nv >= 2 ? 2 : 1;
      const circPacto = Math.min(5, Math.ceil(nv / 2));
      const slots = { pacto: qtd, circuloPacto: circPacto };
      let circuloMax = circPacto;
      if (nv >= 11) { slots[6] = 1; circuloMax = 6; }
      if (nv >= 13) { slots[7] = 1; circuloMax = 7; }
      if (nv >= 15) { slots[8] = 1; circuloMax = 8; }
      if (nv >= 17) { slots[9] = 1; circuloMax = 9; }
      return { tipo: 'pacto', slots, circuloMax, ganhaTruque: nv === 4 || nv === 10 };
    }
    return { tipo: 'none', slots: {}, circuloMax: 0, ganhaTruque: false };
  }

  function formatarSlotsTexto(info) {
    if (!info || info.tipo === 'none') return 'Sem espaços de magia';
    if (info.tipo === 'pacto') {
      const base = `${info.slots.pacto}x Magia de Pacto (${info.slots.circuloPacto}º círculo)`;
      const arcanas = [6, 7, 8, 9].filter((c) => info.slots[c]).map((c) => `${c}º (1x)`);
      return arcanas.length ? `${base} + Arcana Mística: ${arcanas.join(', ')}` : base;
    }
    const partes = Object.entries(info.slots)
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([c, q]) => `${c}º: ${q}`);
    return partes.length ? partes.join(' • ') : 'Sem espaços';
  }

  function habilidadesDoNivel(classeId, nivel) {
    const cls = obterClasse(classeId);
    const apiFeats = (RPG.DATA && RPG.DATA.CLASS_FEATURES || [])
      .filter((f) => f.classeId === classeId && Number(f.nivel) === Number(nivel))
      .filter((f, idx, arr) => arr.findIndex((x) => x.nome === f.nome) === idx);
    if (apiFeats.length) return apiFeats;
    if (!cls) return [];
    return (cls.caracteristicas || [])
      .filter((f) => Number(f.nivel) === Number(nivel))
      .map((f) => ({ nome: f.nome, desc: f.desc, tipoAcao: `Nível ${nivel}` }));
  }

  function reportarNivelLocal() {
    const s = RPG.state.sheet;
    if (!s) return;
    const info = {
      nivel: Number(s.nivel) || 1,
      nomePersonagem: s.nome || RPG.getNome(),
      classeId: s.classeId || 'guerreiro',
      pendingTarget: s.pendingLevelUp ? s.pendingLevelUp.targetLevel : null
    };
    const meuId = RPG.state.peerId || '__local__';
    RPG.state.playerLevels = RPG.state.playerLevels || {};
    RPG.state.playerLevels[meuId] = info;

    if (RPG.permissions && !RPG.permissions.isGM() && RPG.net) {
      RPG.net.enviarParaMestre({ tipo: 'LEVEL_REPORT', info });
    } else {
      renderPainelMestre();
    }
  }

  function sincronizarHpNoTokenVtt() {
    const s = RPG.state.sheet;
    if (!s || !RPG.vtt) return;
    const tokens = Object.values(RPG.state.tokens || {});
    const meuId = RPG.state.peerId;
    const nome = (s.nome || '').trim().toLowerCase();
    const alvo = tokens.find((t) => t.sheetLinked && (!RPG.permissions || RPG.permissions.podeControlarToken(t, meuId)))
      || tokens.find((t) => meuId && t.ownerPeerId === meuId && (!RPG.permissions || !RPG.permissions.ehMonstroOuNpc(t)))
      || (RPG.permissions && RPG.permissions.isGM()
        ? tokens.find((t) => nome && (t.nome || '').trim().toLowerCase() === nome && !RPG.permissions.ehMonstroOuNpc(t))
        : null);

    if (!alvo) return;
    alvo.hpMax = Math.max(1, Number(s.pvMax) || 1);
    alvo.hp = Math.min(alvo.hpMax, Math.max(0, Number(s.pvAtual) || alvo.hpMax));
    RPG.saveLocal();
    RPG.vtt.sincronizarPainelToken();
    RPG.vtt.desenhar();
    if (RPG.net) RPG.net.enviarParaTodos({ tipo: 'TOKEN_UPSERT', token: alvo });
  }

  // ===== AÇÕES EXCLUSIVAS DO MESTRE (ESCUDO DO MESTRE) =====
  function anunciarNoChatMesa(texto) {
    const pacote = { tipo: 'chat', autor: '👑 Mestre (Nível)', texto };
    RPG.mostrarNoChat(pacote);
    if (RPG.net) RPG.net.enviarParaTodos(pacote);
  }

  function liberarNivelParaPeer(targetPeerId) {
    if (RPG.permissions && !RPG.permissions.isGM()) return false;
    const meuId = RPG.state.peerId || '__local__';
    const ehLocal = targetPeerId === '__local__' || targetPeerId === meuId;

    if (ehLocal) {
      const s = RPG.state.sheet;
      if (Number(s.nivel) >= 20) {
        RPG.logSistema('A ficha local já está no nível máximo (Nível 20).');
        return false;
      }
      receberLiberacaoNivel();
      anunciarNoChatMesa(`liberou +1 Nível (Nível ${Number(s.nivel) + 1}) para ${s.nome || RPG.getNome()}!`);
      renderPainelMestre();
      return true;
    }

    const reg = RPG.state.playerLevels && RPG.state.playerLevels[targetPeerId];
    const nivelAtual = reg ? Number(reg.nivel) || 1 : 1;
    if (nivelAtual >= 20) {
      RPG.logSistema('Este jogador já está no nível máximo (Nível 20).');
      return false;
    }

    const nomeAlvo = (reg && reg.nomePersonagem)
      || (RPG.state.participantes[targetPeerId] && RPG.state.participantes[targetPeerId].nome)
      || 'Jogador';

    if (reg) reg.pendingTarget = Math.min(20, nivelAtual + 1);
    if (RPG.net && RPG.net.enviarParaPeer) {
      RPG.net.enviarParaPeer(targetPeerId, { tipo: 'LEVEL_GRANT', targetLevel: Math.min(20, nivelAtual + 1) });
    }
    anunciarNoChatMesa(`liberou +1 Nível (Nível ${Math.min(20, nivelAtual + 1)}) para ${nomeAlvo}!`);
    renderPainelMestre();
    return true;
  }

  function liberarNivelParaTodos() {
    if (RPG.permissions && !RPG.permissions.isGM()) return false;
    const meuId = RPG.state.peerId || '__local__';
    let liberados = 0;

    // Libera para todos os jogadores remotos conectados abaixo do nível 20
    Object.keys(RPG.state.participantes || {}).forEach((pid) => {
      if (pid === meuId) return;
      const reg = (RPG.state.playerLevels && RPG.state.playerLevels[pid]) || { nivel: 1 };
      if (Number(reg.nivel || 1) >= 20) return;
      const novoAlvo = Math.min(20, Number(reg.nivel || 1) + 1);
      RPG.state.playerLevels[pid] = Object.assign({}, reg, { pendingTarget: novoAlvo });
      if (RPG.net && RPG.net.enviarParaPeer) {
        RPG.net.enviarParaPeer(pid, { tipo: 'LEVEL_GRANT', targetLevel: novoAlvo });
      }
      liberados++;
    });

    // Também libera para a ficha local (útil em testes ou quando o Mestre joga junto)
    if (Number(RPG.state.sheet.nivel || 1) < 20) {
      receberLiberacaoNivel();
      liberados++;
    }

    if (liberados > 0) {
      anunciarNoChatMesa('liberou +1 Nível para toda a mesa! Abra a aba Ficha 2024 para evoluir.');
    } else {
      RPG.logSistema('Todos os participantes já estão no Nível 20.');
    }
    renderPainelMestre();
    return liberados > 0;
  }

  function reduzirNivelDePeer(targetPeerId) {
    if (RPG.permissions && !RPG.permissions.isGM()) return false;
    const meuId = RPG.state.peerId || '__local__';
    const ehLocal = targetPeerId === '__local__' || targetPeerId === meuId;

    if (ehLocal) {
      const s = RPG.state.sheet;
      if (Number(s.nivel) <= 1) {
        RPG.logSistema('A ficha local já está no Nível 1 (mínimo).');
        return false;
      }
      const nivelAnterior = Number(s.nivel);
      aplicarReducaoNivelLocal();
      anunciarNoChatMesa(`reduziu 1 nível de ${s.nome || RPG.getNome()} (Nível ${nivelAnterior} → Nível ${RPG.state.sheet.nivel}).`);
      renderPainelMestre();
      return true;
    }

    const reg = RPG.state.playerLevels && RPG.state.playerLevels[targetPeerId];
    const nivelAtual = reg ? Number(reg.nivel) || 1 : 1;
    if (nivelAtual <= 1) {
      RPG.logSistema('Este jogador já está no Nível 1 (mínimo).');
      return false;
    }

    const nomeAlvo = (reg && reg.nomePersonagem)
      || (RPG.state.participantes[targetPeerId] && RPG.state.participantes[targetPeerId].nome)
      || 'Jogador';

    if (reg) {
      reg.nivel = Math.max(1, nivelAtual - 1);
      reg.pendingTarget = null;
    }
    if (RPG.net && RPG.net.enviarParaPeer) {
      RPG.net.enviarParaPeer(targetPeerId, { tipo: 'LEVEL_REVERT' });
    }
    anunciarNoChatMesa(`reduziu 1 nível de ${nomeAlvo} (restaurando snapshot anterior).`);
    renderPainelMestre();
    return true;
  }

  function renderPainelMestre() {
    const root = document.getElementById('gm-level-root');
    if (!root) return;
    if (RPG.permissions && !RPG.permissions.isGM()) {
      root.innerHTML = '';
      return;
    }

    const esc = RPG.esc;
    const meuId = RPG.state.peerId || '__local__';
    const s = RPG.state.sheet || RPG.DEFAULT_SHEET;
    const clsLocal = obterClasse(s.classeId);

    const linhas = [
      {
        peerId: meuId,
        jogador: `${RPG.getNome()} (Ficha Local / Teste)`,
        personagem: s.nome || 'Sem nome',
        classeNome: clsLocal ? clsLocal.nome : (s.classeId || ''),
        nivel: Number(s.nivel) || 1,
        pendingTarget: s.pendingLevelUp ? s.pendingLevelUp.targetLevel : null,
        snapshots: Array.isArray(s.levelHistory) ? s.levelHistory.length : 0
      }
    ];

    Object.entries(RPG.state.participantes || {}).forEach(([pid, info]) => {
      if (pid === meuId) return;
      const reg = (RPG.state.playerLevels && RPG.state.playerLevels[pid]) || {};
      const clsP = obterClasse(reg.classeId);
      linhas.push({
        peerId: pid,
        jogador: info.nome || 'Jogador',
        personagem: reg.nomePersonagem || info.nome || 'Aventureiro',
        classeNome: clsP ? clsP.nome : '',
        nivel: Number(reg.nivel) || 1,
        pendingTarget: reg.pendingTarget || null,
        snapshots: null
      });
    });

    root.innerHTML = `
      <div class="card">
        <div class="row between">
          <div>
            <strong>⬆️ Controle de Nível da Mesa (Somente Mestre)</strong>
            <div class="meta-line">Libere evoluções (+1 Nível) ou reverta (-1 Nível) usando snapshots salvos com segurança.</div>
          </div>
          <button id="gm-lvl-all" class="btn-amber">⬆️ +1 Nível (Todos)</button>
        </div>

        <div class="gm-level-list">
          ${linhas.map((l) => `
            <div class="gm-level-row">
              <div>
                <strong>${esc(l.jogador)}</strong>
                <span class="meta-line"> • ${esc(l.personagem)}${l.classeNome ? ' (' + esc(l.classeNome) + ')' : ''}</span>
                <span class="pill" style="background:var(--primary);margin-left:6px;">Nv. ${l.nivel}</span>
                ${l.pendingTarget ? `<span class="pill" style="background:var(--amber);">⏳ Liberado Nv.${l.pendingTarget}</span>` : ''}
                ${l.snapshots !== null ? `<span class="meta-line" style="margin-left:6px;">(${l.snapshots} snapshot${l.snapshots === 1 ? '' : 's'})</span>` : ''}
              </div>
              <div class="row" style="gap:6px;">
                <button class="btn-green btn-xs" data-gm-lvl-up="${esc(l.peerId)}" ${l.nivel >= 20 ? 'disabled' : ''}>+1 Nível</button>
                <button class="btn-red btn-xs" data-gm-lvl-down="${esc(l.peerId)}" ${l.nivel <= 1 ? 'disabled' : ''}>-1 Nível</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    document.getElementById('gm-lvl-all').onclick = liberarNivelParaTodos;
    root.querySelectorAll('[data-gm-lvl-up]').forEach((b) => {
      b.onclick = () => liberarNivelParaPeer(b.dataset.gmLvlUp);
    });
    root.querySelectorAll('[data-gm-lvl-down]').forEach((b) => {
      b.onclick = () => reduzirNivelDePeer(b.dataset.gmLvlDown);
    });
  }

  // ===== RECEBIMENTO E REVERSÃO NO CLIENTE / FICHA LOCAL =====
  function receberLiberacaoNivel(targetLevel = null) {
    const s = RPG.state.sheet;
    if (!s) return;
    const nivelAtual = Number(s.nivel) || 1;
    if (nivelAtual >= 20) return;

    const alvo = Math.min(20, Math.max(nivelAtual + 1, Number(targetLevel) || (nivelAtual + 1)));
    s.pendingLevelUp = {
      targetLevel: alvo,
      grantedAt: Date.now()
    };
    RPG.saveLocal();
    if (RPG.sheet && RPG.sheet.render) RPG.sheet.render();
    reportarNivelLocal();
    RPG.logSistema(`🌟 O Mestre liberou o Nível ${alvo}! Abra a aba "Ficha 2024" para evoluir seu personagem.`);
  }

  function aplicarReducaoNivelLocal() {
    const s = RPG.state.sheet;
    if (!s || Number(s.nivel) <= 1) return false;

    s.pendingLevelUp = null;
    if (Array.isArray(s.levelHistory) && s.levelHistory.length > 0) {
      const historicoRestante = s.levelHistory.slice(0, -1);
      const snapAnterior = s.levelHistory[s.levelHistory.length - 1];
      const restaurada = RPG.mergeSheet(Object.assign({}, snapAnterior, {
        levelHistory: historicoRestante,
        level1Snapshot: s.level1Snapshot || snapAnterior.level1Snapshot || null,
        pendingLevelUp: null
      }));
      RPG.state.sheet = restaurada;
      RPG.logSistema(`↩️ Nível revertido com segurança para o Nível ${restaurada.nivel} (snapshot restaurado).`);
    } else {
      // Fallback seguro se a ficha começou em nível > 1 sem snapshot anterior
      const cls = obterClasse(s.classeId);
      const faces = facesDadoVida(cls, s.dadoVida);
      const media = Math.floor(faces / 2) + 1 + RPG.mod(s.atributos.CON);
      const novoNv = Math.max(1, Number(s.nivel) - 1);
      s.nivel = novoNv;
      s.dadoVida = `${novoNv}d${faces}`;
      const minPv = Math.max(1, (cls ? Number(cls.pvNivel1) : faces) + RPG.mod(s.atributos.CON));
      s.pvMax = Math.max(minPv, Number(s.pvMax) - Math.max(1, media));
      s.pvAtual = Math.min(s.pvAtual, s.pvMax);
      s.spellSlots = calcularSpellSlots(s.classeId, novoNv).slots;
      RPG.logSistema(`↩️ Nível reduzido para o Nível ${novoNv}.`);
    }

    RPG.saveLocal();
    sincronizarHpNoTokenVtt();
    if (RPG.sheet && RPG.sheet.render) RPG.sheet.render();
    reportarNivelLocal();
    if (modalAberto) fecharModal();
    return true;
  }

  // ===== ASSISTENTE GUIADO DE LEVEL UP (D&D 5e / 2024) =====
  function criarSnapshotAtual(sheet) {
    const copia = JSON.parse(JSON.stringify(sheet));
    delete copia.levelHistory;
    delete copia.pendingLevelUp;
    return copia;
  }

  function atributosAposAsi(s, d) {
    const res = Object.assign({}, s.atributos);
    if (!d.ehAsi) return res;
    if (d.asiModo === 'plus2') {
      if (d.asiAttr1 && res[d.asiAttr1] !== undefined) {
        res[d.asiAttr1] = Math.min(20, Number(res[d.asiAttr1]) + 2);
      }
    } else {
      if (d.asiAttr1 && res[d.asiAttr1] !== undefined) {
        res[d.asiAttr1] = Math.min(20, Number(res[d.asiAttr1]) + 1);
      }
      if (d.asiAttr2 && d.asiAttr2 !== d.asiAttr1 && res[d.asiAttr2] !== undefined) {
        res[d.asiAttr2] = Math.min(20, Number(res[d.asiAttr2]) + 1);
      }
    }
    return res;
  }

  function abrirModal() {
    const s = RPG.state.sheet;
    if (!s || !s.pendingLevelUp || Number(s.nivel) >= 20) return;

    const nivelAtual = Number(s.nivel) || 1;
    const novoNivel = Math.min(20, nivelAtual + 1);
    const cls = obterClasse(s.classeId);
    const cfg = RPG.wizard && RPG.wizard.obterConfigClasse ? RPG.wizard.obterConfigClasse(s.classeId) : null;
    const ordemAttr = (cfg && cfg.ordem) || ATTRS;
    const candidatosAsi = ordemAttr.filter((a) => Number(s.atributos[a] || 10) < 20);

    luDraft = {
      nivelAtual,
      novoNivel,
      faces: facesDadoVida(cls, s.dadoVida),
      hpModo: 'media', // 'media' | 'rolar'
      hpDadoRolado: null,
      ehMarcoSubclasse: novoNivel === 3 || (novoNivel > 3 && !(s.subclasse || '').trim()),
      subclasse: s.subclasse || '',
      ehAsi: NIVEIS_ASI.has(novoNivel),
      asiModo: 'plus2', // 'plus2' | 'plus1x2'
      asiAttr1: candidatosAsi[0] || 'FOR',
      asiAttr2: candidatosAsi[1] || candidatosAsi[0] || 'CON',
      novosTruquesIds: [],
      novasMagiasIds: [],
      filtroMagia: ''
    };

    const modal = document.getElementById('levelup-modal');
    if (!modal) return;
    modalAberto = true;
    modal.classList.remove('hidden');
    renderModal();
  }

  function fecharModal() {
    const modal = document.getElementById('levelup-modal');
    if (modal) modal.classList.add('hidden');
    modalAberto = false;
    luDraft = null;
  }

  function renderModal() {
    const body = document.getElementById('lu-body');
    const title = document.getElementById('lu-title');
    const sub = document.getElementById('lu-subtitle');
    if (!body || !luDraft) return;

    const esc = RPG.esc;
    const s = RPG.state.sheet;
    const d = luDraft;
    const cls = obterClasse(s.classeId);
    const attrsDepois = atributosAposAsi(s, d);

    const modConAntes = RPG.mod(s.atributos.CON);
    const modConDepois = RPG.mod(attrsDepois.CON);
    const hpRetroativo = Math.max(0, (modConDepois - modConAntes) * d.nivelAtual);
    const mediaFixa = Math.floor(d.faces / 2) + 1;
    const valorBaseHp = d.hpModo === 'rolar' && d.hpDadoRolado !== null ? d.hpDadoRolado : mediaFixa;
    const ganhoHpNivel = Math.max(1, valorBaseHp + modConDepois);
    const ganhoHpTotal = ganhoHpNivel + hpRetroativo;

    const profAntes = RPG.profBonus(d.nivelAtual);
    const profDepois = RPG.profBonus(d.novoNivel);
    const profSubiu = profDepois > profAntes;

    const novasFeats = habilidadesDoNivel(s.classeId, d.novoNivel);
    const slotsAntes = calcularSpellSlots(s.classeId, d.nivelAtual);
    const slotsDepois = calcularSpellSlots(s.classeId, d.novoNivel);
    const ehConjurador = slotsDepois.tipo !== 'none';

    const conhecidasIds = new Set((s.magiasConhecidas || []).map((m) => m.id));
    const todasClasse = ehConjurador && cls
      ? (RPG.DATA.SPELLS || []).filter((m) => Array.isArray(m.classes) && m.classes.includes(cls.nome) && !conhecidasIds.has(m.id))
      : [];
    const limNovosTruques = slotsDepois.ganhaTruque ? 1 : 0;
    const limNovasMagias = ehConjurador ? 2 : 0;
    const q = d.filtroMagia.trim().toLowerCase();
    const truquesDisp = limNovosTruques
      ? todasClasse.filter((m) => m.nivel === 0 && (!q || `${m.nome} ${m.nomeEn || ''}`.toLowerCase().includes(q)))
      : [];
    const magiasDisp = ehConjurador
      ? todasClasse.filter((m) => m.nivel >= 1 && m.nivel <= slotsDepois.circuloMax && (!q || `${m.nome} ${m.nomeEn || ''} ${m.escola}`.toLowerCase().includes(q)))
      : [];

    if (title) title.textContent = `⬆️ Subir de Nível: Nível ${d.nivelAtual} → Nível ${d.novoNivel}`;
    if (sub) sub.textContent = `${s.nome || 'Aventureiro'} • ${cls ? cls.nome : s.classeId} • Dado de Vida 1d${d.faces}`;

    body.innerHTML = `
      <!-- Resumo de Marcos do Novo Nível -->
      <div class="lu-banner-summary">
        <span>❤️ PV: <strong>${s.pvMax} → ${s.pvMax + ganhoHpTotal}</strong> (+${ganhoHpTotal}${hpRetroativo ? `, inclui +${hpRetroativo} de CON` : ''})</span>
        <span>🎯 Proficiência: <strong>+${profAntes}${profSubiu ? ` → +${profDepois} 🎉` : ''}</strong></span>
        <span>🎲 Dado de Vida: <strong>${d.novoNivel}d${d.faces}</strong></span>
      </div>

      ${profSubiu ? `
        <div class="lu-highlight">
          🎯 <strong>Aumento de Bônus de Proficiência!</strong> No Nível ${d.novoNivel}, seu bônus sobe de <strong>+${profAntes}</strong> para <strong>+${profDepois}</strong> em ataques, perícias e salvaguardas com proficiência.
        </div>
      ` : ''}

      <!-- 1. Aumento de HP -->
      <div class="card">
        <strong>1) ❤️ Aumento de Pontos de Vida (Dado de Vida 1d${d.faces})</strong>
        <div class="grid-2">
          <label class="wizard-result-card${d.hpModo === 'media' ? ' ativo' : ''}" style="padding:10px;">
            <div class="row between">
              <span><input type="radio" name="lu-hp-modo" value="media" ${d.hpModo === 'media' ? 'checked' : ''}> <strong>Média Fixa (Livro)</strong></span>
              <span class="pill" style="background:var(--green);">+${Math.max(1, mediaFixa + modConDepois)} PV</span>
            </div>
            <div class="meta-line">Média arredondada para cima (${mediaFixa}) + mod. CON (${RPG.fmtMod(modConDepois)}), mínimo 1 PV.</div>
          </label>

          <label class="wizard-result-card${d.hpModo === 'rolar' ? ' ativo' : ''}" style="padding:10px;">
            <div class="row between">
              <span><input type="radio" name="lu-hp-modo" value="rolar" ${d.hpModo === 'rolar' ? 'checked' : ''}> <strong>Rolar 1d${d.faces}</strong></span>
              <button id="lu-roll-hp" type="button" class="btn-amber btn-xs">${d.hpDadoRolado !== null ? `🎲 Rolou ${d.hpDadoRolado}` : `🎲 Rolar 1d${d.faces}`}</button>
            </div>
            <div class="meta-line">
              ${d.hpDadoRolado !== null
                ? `Resultado: ${d.hpDadoRolado} + mod. CON (${RPG.fmtMod(modConDepois)}) = <strong>+${Math.max(1, d.hpDadoRolado + modConDepois)} PV</strong>`
                : 'Clique para rolar o Dado de Vida (mínimo 1 PV ganho).'}
            </div>
          </label>
        </div>
        ${hpRetroativo > 0 ? `<div class="meta-line" style="color:#4ade80;">✨ Bônus retroativo de Constituição: +${hpRetroativo} PV extras pelos ${d.nivelAtual} níveis anteriores!</div>` : ''}
      </div>

      <!-- 2. Marco de Subclasse (Nível 3 — D&D 2024) -->
      ${d.ehMarcoSubclasse ? `
        <div class="card" style="border-color:var(--gold);">
          <strong>2) 🌟 Marco de Subclasse (Nível ${d.novoNivel})</strong>
          <div class="meta-line">No D&amp;D 2024, o Nível 3 marca a escolha do seu Arquétipo / Subclasse! Escolha uma sugestão ou escreva a sua:</div>
          ${cls && Array.isArray(cls.subclasses) && cls.subclasses.length ? `
            <div class="row" style="gap:6px;">
              ${cls.subclasses.map((sc) => `
                <button type="button" class="${d.subclasse === sc.nome ? 'btn-amber' : 'btn-sec'} btn-xs" data-lu-sub="${esc(sc.nome)}" title="${esc(sc.desc)}">✦ ${esc(sc.nome)}</button>
              `).join('')}
            </div>
          ` : ''}
          <input id="lu-subclasse" type="text" value="${esc(d.subclasse)}" placeholder="Digite ou selecione sua Subclasse / Arquétipo..." />
        </div>
      ` : ''}

      <!-- 3. Aumento de Atributo (ASI nos níveis 4, 8, 12, 16, 19) -->
      ${d.ehAsi ? `
        <div class="card" style="border-color:var(--primary);">
          <strong>💪 Aumento de Atributo — ASI (Nível ${d.novoNivel})</strong>
          <div class="meta-line">Escolha +2 em um atributo ou +1 em dois atributos (máximo 20). Aumentar CON também recalcula seus PV retroativamente!</div>
          <div class="row">
            <label class="chk"><input type="radio" name="lu-asi-modo" value="plus2" ${d.asiModo === 'plus2' ? 'checked' : ''}> +2 em um atributo</label>
            <label class="chk"><input type="radio" name="lu-asi-modo" value="plus1x2" ${d.asiModo === 'plus1x2' ? 'checked' : ''}> +1 em dois atributos</label>
          </div>
          <div class="row">
            <label class="meta-line">Atributo 1:
              <select id="lu-asi-1">
                ${ATTRS.map((a) => {
                  const v = Number(s.atributos[a] || 10);
                  const maxd = v >= 20;
                  return `<option value="${a}" ${d.asiAttr1 === a ? 'selected' : ''} ${maxd ? 'disabled' : ''}>${a} (${v}${maxd ? ' MÁX' : ''})</option>`;
                }).join('')}
              </select>
            </label>
            ${d.asiModo === 'plus1x2' ? `
              <label class="meta-line">Atributo 2:
                <select id="lu-asi-2">
                  ${ATTRS.map((a) => {
                    const v = Number(s.atributos[a] || 10);
                    const inv = v >= 20 || a === d.asiAttr1;
                    return `<option value="${a}" ${d.asiAttr2 === a ? 'selected' : ''} ${inv ? 'disabled' : ''}>${a} (${v}${v >= 20 ? ' MÁX' : ''})</option>`;
                  }).join('')}
                </select>
              </label>
            ` : ''}
          </div>
          <div class="row" style="gap:5px;">
            ${ATTRS.map((a) => {
              const antes = Number(s.atributos[a] || 10);
              const depois = Number(attrsDepois[a] || 10);
              const mudou = depois !== antes;
              return `<span class="pill" style="${mudou ? 'background:var(--green);' : ''}">${a}: ${antes}${mudou ? ` → ${depois}` : ''} (${RPG.fmtMod(RPG.mod(depois))})</span>`;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <!-- 4. Novas Habilidades de Classe do Nível -->
      <div class="card">
        <strong>⚡ Novas Habilidades de Classe (Nível ${d.novoNivel})</strong>
        ${novasFeats.length ? `
          <div class="wiz-feats-list">
            ${novasFeats.map((f) => `
              <div class="wiz-feat-card">
                <div class="row between">
                  <strong>✦ ${esc(f.nome)}</strong>
                  <span class="pill">${esc(f.tipoAcao || `Nv. ${d.novoNivel}`)}</span>
                </div>
                <div class="meta-line" style="color:#cbd5e1;white-space:pre-line;">${esc(String(f.desc || '').slice(0, 320))}${String(f.desc || '').length > 320 ? '…' : ''}</div>
              </div>
            `).join('')}
          </div>
        ` : `<div class="meta-line">Neste nível, sua evolução foca no aumento de PV${ehConjurador ? ', novos Espaços de Magia' : ''}${d.ehAsi ? ' e Aumento de Atributo (ASI)' : ''}.</div>`}
      </div>

      <!-- 5. Espaços de Magia e Novas Magias (se conjurador) -->
      ${ehConjurador ? `
        <div class="card">
          <div class="row between">
            <strong>✨ Magias &amp; Espaços de Magia (até ${slotsDepois.circuloMax}º Círculo)</strong>
            <input id="lu-spell-search" type="text" value="${esc(d.filtroMagia)}" placeholder="Buscar nova magia..." style="width:180px;padding:4px 8px;">
          </div>
          <div class="meta-line">
            <strong>Espaços Antes:</strong> ${esc(formatarSlotsTexto(slotsAntes))}<br>
            <strong style="color:#4ade80;">Espaços Nível ${d.novoNivel}:</strong> ${esc(formatarSlotsTexto(slotsDepois))}
          </div>
          <div class="row" style="gap:6px;">
            ${limNovosTruques ? `<span class="pill" style="background:var(--primary);">Novos Truques: ${d.novosTruquesIds.length}/${limNovosTruques}</span>` : ''}
            <span class="pill" style="background:var(--amber);">Novas Magias (1º–${slotsDepois.circuloMax}º): ${d.novasMagiasIds.length}/${limNovasMagias}</span>
          </div>

          ${limNovosTruques ? `
            <div class="wiz-spell-scroll" style="max-height:130px;">
              ${truquesDisp.slice(0, 20).map((m) => {
                const mk = d.novosTruquesIds.includes(m.id);
                const tr = !mk && d.novosTruquesIds.length >= limNovosTruques;
                return `
                  <label class="wiz-spell-opt${mk ? ' marcada' : ''}${tr ? ' travada' : ''}">
                    <input type="checkbox" data-lu-truque="${esc(m.id)}" ${mk ? 'checked' : ''} ${tr ? 'disabled' : ''}>
                    <span><strong>${esc(m.nome)}</strong> <span class="meta-line">(Truque • ${esc(m.escola)})</span></span>
                  </label>
                `;
              }).join('')}
            </div>
          ` : ''}

          <div class="wiz-spell-scroll" style="max-height:190px;">
            ${magiasDisp.slice(0, 35).map((m) => {
              const mk = d.novasMagiasIds.includes(m.id);
              const tr = !mk && d.novasMagiasIds.length >= limNovasMagias;
              return `
                <label class="wiz-spell-opt${mk ? ' marcada' : ''}${tr ? ' travada' : ''}">
                  <input type="checkbox" data-lu-magia="${esc(m.id)}" ${mk ? 'checked' : ''} ${tr ? 'disabled' : ''}>
                  <div>
                    <strong>${esc(m.nome)}</strong> <span class="meta-line">(${m.nivel}º Círculo • ${esc(m.escola)})</span>
                    <div class="meta-line">${esc(String(m.desc || '').slice(0, 95))}…</div>
                  </div>
                </label>
              `;
            }).join('') || '<div class="meta-line">Nenhuma magia adicional encontrada com este filtro.</div>'}
          </div>
        </div>
      ` : ''}

      <div class="row between wizard-footer">
        <button id="lu-cancel" class="btn-sec">✖ Cancelar</button>
        <button id="lu-confirm" class="btn-green">✅ Confirmar Evolução para Nível ${d.novoNivel}</button>
      </div>
    `;

    // Bindings do modal
    body.querySelectorAll('input[name="lu-hp-modo"]').forEach((rad) => {
      rad.onchange = () => { d.hpModo = rad.value; renderModal(); };
    });

    const btnRollHp = document.getElementById('lu-roll-hp');
    if (btnRollHp) {
      btnRollHp.onclick = (e) => {
        e.preventDefault();
        d.hpModo = 'rolar';
        if (d.hpDadoRolado === null) {
          d.hpDadoRolado = Math.floor(Math.random() * d.faces) + 1;
        }
        renderModal();
      };
    }

    body.querySelectorAll('[data-lu-sub]').forEach((b) => {
      b.onclick = () => { d.subclasse = b.dataset.luSub; renderModal(); };
    });
    const inpSub = document.getElementById('lu-subclasse');
    if (inpSub) inpSub.oninput = (e) => { d.subclasse = e.target.value; };

    body.querySelectorAll('input[name="lu-asi-modo"]').forEach((rad) => {
      rad.onchange = () => {
        d.asiModo = rad.value;
        if (d.asiModo === 'plus1x2' && d.asiAttr2 === d.asiAttr1) {
          const outro = ATTRS.find((a) => a !== d.asiAttr1 && Number(s.atributos[a] || 10) < 20);
          if (outro) d.asiAttr2 = outro;
        }
        renderModal();
      };
    });
    const selAsi1 = document.getElementById('lu-asi-1');
    if (selAsi1) {
      selAsi1.onchange = (e) => {
        d.asiAttr1 = e.target.value;
        if (d.asiAttr2 === d.asiAttr1) {
          const outro = ATTRS.find((a) => a !== d.asiAttr1 && Number(s.atributos[a] || 10) < 20);
          if (outro) d.asiAttr2 = outro;
        }
        renderModal();
      };
    }
    const selAsi2 = document.getElementById('lu-asi-2');
    if (selAsi2) selAsi2.onchange = (e) => { d.asiAttr2 = e.target.value; renderModal(); };

    const inpSearch = document.getElementById('lu-spell-search');
    if (inpSearch) {
      inpSearch.oninput = (e) => {
        d.filtroMagia = e.target.value;
        renderModal();
        const el = document.getElementById('lu-spell-search');
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      };
    }

    body.querySelectorAll('[data-lu-truque]').forEach((chk) => {
      chk.onchange = () => {
        const id = chk.dataset.luTruque;
        if (chk.checked && d.novosTruquesIds.length < limNovosTruques && !d.novosTruquesIds.includes(id)) {
          d.novosTruquesIds.push(id);
        } else if (!chk.checked) {
          d.novosTruquesIds = d.novosTruquesIds.filter((x) => x !== id);
        }
        renderModal();
      };
    });

    body.querySelectorAll('[data-lu-magia]').forEach((chk) => {
      chk.onchange = () => {
        const id = chk.dataset.luMagia;
        if (chk.checked && d.novasMagiasIds.length < limNovasMagias && !d.novasMagiasIds.includes(id)) {
          d.novasMagiasIds.push(id);
        } else if (!chk.checked) {
          d.novasMagiasIds = d.novasMagiasIds.filter((x) => x !== id);
        }
        renderModal();
      };
    });

    document.getElementById('lu-cancel').onclick = fecharModal;
    document.getElementById('lu-confirm').onclick = confirmarEvolucao;
  }

  function confirmarEvolucao() {
    const s = RPG.state.sheet;
    const d = luDraft;
    if (!s || !d) return false;

    const cls = obterClasse(s.classeId);
    const attrsDepois = atributosAposAsi(s, d);
    const modConAntes = RPG.mod(s.atributos.CON);
    const modConDepois = RPG.mod(attrsDepois.CON);
    const hpRetroativo = Math.max(0, (modConDepois - modConAntes) * d.nivelAtual);
    const mediaFixa = Math.floor(d.faces / 2) + 1;

    if (d.hpModo === 'rolar' && d.hpDadoRolado === null) {
      d.hpDadoRolado = Math.floor(Math.random() * d.faces) + 1;
    }
    const baseHp = d.hpModo === 'rolar' ? d.hpDadoRolado : mediaFixa;
    const ganhoHpTotal = Math.max(1, baseHp + modConDepois) + hpRetroativo;

    // 1. Salva snapshot completo do estado anterior em levelHistory (para reversão segura via "-1 Nível")
    s.levelHistory = Array.isArray(s.levelHistory) ? s.levelHistory : [];
    s.levelHistory.push(criarSnapshotAtual(s));

    // 2. Aplica a evolução do Nível N para N+1
    s.nivel = d.novoNivel;
    s.atributos = attrsDepois;
    s.pvMax = Math.max(1, Number(s.pvMax || 1) + ganhoHpTotal);
    s.pvAtual = Math.min(s.pvMax, Number(s.pvAtual || 0) + ganhoHpTotal);
    s.dadoVida = `${d.novoNivel}d${d.faces}`;
    if (d.ehMarcoSubclasse && d.subclasse.trim()) s.subclasse = d.subclasse.trim();

    // Novas habilidades de classe
    const novasFeats = habilidadesDoNivel(s.classeId, d.novoNivel);
    if (novasFeats.length) {
      const bloco = novasFeats.map((f) => `[Nv.${d.novoNivel} ${f.nome}] ${String(f.desc || '').split('\n')[0]}`).join('\n\n');
      s.caracteristicas = s.caracteristicas ? `${s.caracteristicas}\n\n${bloco}` : bloco;
    }

    // Espaços de magia e novas magias
    const slotsInfo = calcularSpellSlots(s.classeId, d.novoNivel);
    s.spellSlots = slotsInfo.slots;

    const novasIds = [...d.novosTruquesIds, ...d.novasMagiasIds];
    if (novasIds.length) {
      s.magiasConhecidas = Array.isArray(s.magiasConhecidas) ? s.magiasConhecidas : [];
      const catalogo = RPG.DATA.SPELLS || [];
      novasIds.forEach((id) => {
        if (s.magiasConhecidas.some((m) => m.id === id)) return;
        const found = catalogo.find((m) => m.id === id);
        if (found) {
          s.magiasConhecidas.push({
            id: found.id, nome: found.nome, nivel: found.nivel,
            escola: found.escola, alcance: found.alcance, desc: found.desc
          });
        }
      });
      s.magiasConhecidas.sort((a, b) => a.nivel - b.nivel || a.nome.localeCompare(b.nome, 'pt-BR'));
    }

    // 3. Limpa liberação pendente, persiste, atualiza token VTT e notifica mesa
    s.pendingLevelUp = null;
    RPG.saveLocal();
    sincronizarHpNoTokenVtt();
    if (RPG.sheet && RPG.sheet.render) RPG.sheet.render();
    reportarNivelLocal();

    const pkt = {
      tipo: 'chat',
      autor: s.nome || RPG.getNome(),
      texto: `⬆️ evoluiu para o Nível ${d.novoNivel} (${cls ? cls.nome : ''})! +${ganhoHpTotal} PV (PV Máx: ${s.pvMax}).`
    };
    RPG.mostrarNoChat(pkt);
    if (RPG.net) RPG.net.enviarParaTodos(pkt);

    fecharModal();
    return true;
  }

  function init() {
    const btnClose = document.getElementById('lu-close');
    const modal = document.getElementById('levelup-modal');
    if (btnClose) btnClose.onclick = fecharModal;
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'levelup-modal') fecharModal();
      });
    }
    window.addEventListener('keydown', (e) => {
      if (modalAberto && e.key === 'Escape') fecharModal();
    });
    reportarNivelLocal();
  }

  return {
    init,
    abrirModal,
    fecharModal,
    renderPainelMestre,
    liberarNivelParaPeer,
    liberarNivelParaTodos,
    reduzirNivelDePeer,
    receberLiberacaoNivel,
    aplicarReducaoNivelLocal,
    reportarNivelLocal,
    calcularSpellSlots,
    formatarSlotsTexto
  };
})();
