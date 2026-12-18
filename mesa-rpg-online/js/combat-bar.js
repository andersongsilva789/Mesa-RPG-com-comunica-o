window.RPG = window.RPG || {};

window.RPG.combatBar = (function () {
  const ACOES = [
    {
      id: 'attack',
      icone: '⚔️',
      nome: 'Atacar',
      tipoAcao: 'Ataque',
      slotPadrao: 'action',
      precisaPopup: true,
      dica: 'Realiza um ataque com arma ou corpo a corpo contra um alvo.'
    },
    {
      id: 'spell',
      icone: '✨',
      nome: 'Conjurar Magia',
      tipoAcao: 'Magia',
      slotPadrao: 'action',
      precisaPopup: true,
      dica: 'Lança um truque ou magia da sua ficha (respeitando alcance e componentes).'
    },
    {
      id: 'dash',
      icone: '🏃',
      nome: 'Correr (Dash)',
      tipoAcao: 'Correr',
      slotPadrao: 'action',
      precisaPopup: false,
      dica: 'Gasta sua ação para ganhar deslocamento extra neste turno.'
    },
    {
      id: 'dodge',
      icone: '🛡️',
      nome: 'Esquivar (Dodge)',
      tipoAcao: 'Esquivar',
      slotPadrao: 'action',
      precisaPopup: false,
      dica: 'Foca em se defender: ataques contra você têm desvantagem até seu próximo turno.'
    },
    {
      id: 'help',
      icone: '🤝',
      nome: 'Ajudar (Help)',
      tipoAcao: 'Ajudar',
      slotPadrao: 'action',
      precisaPopup: true,
      dica: 'Auxilia um aliado para dar vantagem no próximo teste ou ataque dele.'
    },
    {
      id: 'disengage',
      icone: '💨',
      nome: 'Desengajar (Disengage)',
      tipoAcao: 'Desengajar',
      slotPadrao: 'action',
      precisaPopup: false,
      dica: 'Move-se sem provocar ataques de oportunidade neste turno.'
    },
    {
      id: 'end_turn',
      icone: '🏁',
      nome: 'Fim do Turno',
      tipoAcao: 'Fim do Turno',
      slotPadrao: '',
      precisaPopup: false,
      dica: 'Avisa a mesa que você terminou sua vez.'
    }
  ];

  const SLOTS_LABELS = {
    action: 'Ação',
    bonus: 'Ação Bônus',
    reaction: 'Reação',
    movement: 'Movimento'
  };

  let minimizada = false;
  let ultimoVisivel = false;
  let ultimoMinimizada = false;
  let popupAcaoAtual = null;
  let feedbackTimer = null;

  const economia = {
    action: false,
    bonus: false,
    reaction: false,
    movement: false
  };

  function souMestre() {
    return !RPG.permissions || RPG.permissions.isGM();
  }

  function obterTokenReferencia() {
    const selId = RPG.vtt && RPG.vtt.getTokenSelecionadoId ? RPG.vtt.getTokenSelecionadoId() : null;
    if (selId && RPG.state.tokens && RPG.state.tokens[selId]) {
      return RPG.state.tokens[selId];
    }
    if (souMestre() && RPG.initiative && RPG.initiative.obterAtivo && RPG.initiative.encontrarTokenPrincipal) {
      const ativo = RPG.initiative.obterAtivo();
      const tokAtivo = ativo ? RPG.initiative.encontrarTokenPrincipal(ativo) : null;
      if (tokAtivo) return tokAtivo;
    }
    if (RPG.permissions && RPG.permissions.obterMeuTokenPrincipal) {
      return RPG.permissions.obterMeuTokenPrincipal();
    }
    return null;
  }

  function obterNomeAtor() {
    const tok = obterTokenReferencia();
    if (tok && tok.nome) return tok.nome;
    if (RPG.state.sheet && RPG.state.sheet.nome) return RPG.state.sheet.nome;
    return RPG.getNome ? RPG.getNome() : 'Personagem';
  }

  function detectarSlotPorTempo(tempoStr) {
    const t = String(tempoStr || '').toLowerCase();
    if (t.includes('bônus') || t.includes('bonus')) return 'bonus';
    if (t.includes('reação') || t.includes('reacao') || t.includes('reaction')) return 'reaction';
    return 'action';
  }

  function marcarEconomia(slot, usado = true) {
    if (!slot || !Object.prototype.hasOwnProperty.call(economia, slot)) return false;
    economia[slot] = !!usado;
    renderEconomia();
    return true;
  }

  function alternarEconomia(slot) {
    if (!slot || !Object.prototype.hasOwnProperty.call(economia, slot)) return;
    economia[slot] = !economia[slot];
    renderEconomia();
  }

  function resetarEconomia() {
    economia.action = false;
    economia.bonus = false;
    economia.reaction = false;
    economia.movement = false;
    renderEconomia();
  }

  function mostrarFeedback(texto, tipo = '') {
    if (RPG.permissions && RPG.permissions.mostrarToastJogador) {
      RPG.permissions.mostrarToastJogador(texto, tipo);
      return;
    }
    const el = document.getElementById('player-decision-toast');
    if (!el) return;
    el.textContent = texto;
    el.className = 'player-toast' + (tipo ? ' ' + tipo : '');
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => el.classList.add('hidden'), 4200);
  }

  function definirLegenda(texto) {
    const el = document.getElementById('combat-bar-hint');
    if (!el) return;
    el.textContent = texto || 'Passe o mouse ou clique em uma ação para ver o que ela faz.';
  }

  function renderEconomia() {
    Object.keys(SLOTS_LABELS).forEach((slot) => {
      const btn = document.getElementById('eco-' + slot);
      if (!btn) return;
      const usado = !!economia[slot];
      btn.classList.toggle('usado', usado);
      btn.setAttribute('aria-pressed', usado ? 'true' : 'false');
      btn.title = `${SLOTS_LABELS[slot]}: ${usado ? 'Usada neste turno' : 'Disponível'} (clique para alternar manualmente)`;
    });
  }

  function deveExibirBarra() {
    const selId = RPG.vtt && RPG.vtt.getTokenSelecionadoId ? RPG.vtt.getTokenSelecionadoId() : null;
    const temTokenSel = !!(selId && RPG.state.tokens && RPG.state.tokens[selId]);
    return !!RPG.state.battleMode || temTokenSel;
  }

  function render() {
    const bar = document.getElementById('vtt-combat-bar');
    if (!bar) return;

    const mostrar = deveExibirBarra();
    bar.classList.toggle('hidden', !mostrar);
    bar.classList.toggle('minimizada', minimizada);

    if (!mostrar) {
      fecharPopup();
      if (ultimoVisivel) {
        ultimoVisivel = false;
        if (RPG.vtt && RPG.vtt.redimensionar) RPG.vtt.redimensionar();
      }
      return;
    }

    const atorEl = document.getElementById('combat-bar-actor');
    if (atorEl) {
      const ator = obterNomeAtor();
      const modoTxt = !souMestre() && RPG.state.battleMode ? ' • Aprovação do Mestre' : '';
      atorEl.textContent = `🎭 ${ator}${modoTxt}`;
    }

    const btnMin = document.getElementById('btn-combat-bar-toggle');
    if (btnMin) {
      btnMin.textContent = minimizada ? '▲ Expandir' : '▼ Minimizar';
      btnMin.title = minimizada ? 'Expandir Barra de Ações de Combate' : 'Minimizar Barra de Ações de Combate';
    }

    const body = document.getElementById('combat-bar-body');
    if (body) body.classList.toggle('hidden', minimizada);

    renderEconomia();

    if (ultimoVisivel !== mostrar || ultimoMinimizada !== minimizada) {
      ultimoVisivel = mostrar;
      ultimoMinimizada = minimizada;
      if (RPG.vtt && RPG.vtt.redimensionar) RPG.vtt.redimensionar();
    }
  }

  function alternarMinimizada() {
    minimizada = !minimizada;
    render();
  }

  async function executarOuSolicitarAcao({ acao, alvo = '', descricao = '', formula = '', slot = 'action' }) {
    const tok = obterTokenReferencia();
    const ator = obterNomeAtor();
    const precisaAprovacao = !souMestre() && !!RPG.state.battleMode && RPG.permissions;

    if (precisaAprovacao) {
      const ok = RPG.permissions.solicitarAcao({
        tokenId: tok ? tok.id : '',
        tokenName: ator,
        actionType: acao.tipoAcao,
        targetName: alvo,
        description: descricao,
        rollFormula: formula,
        rollLabel: acao.nome,
        economySlot: slot
      });
      if (ok) {
        mostrarFeedback(`📨 Pedido enviado ao Mestre: ${acao.icone} ${acao.nome}${alvo ? ' em ' + alvo : ''}.`);
      }
      return ok;
    }

    // Execução direta (Mestre ou fora do Modo Batalha) — rola física 3D primeiro se ativa
    let textoChat = `${acao.icone} ${ator} usou ${acao.nome}${alvo ? ' em ' + alvo : ''}: ${descricao}`;
    let tipoPkt = acao.id === 'spell' ? 'magia' : 'chat';
    let rollData = null;
    let resRoll = null;
    if (formula) {
      resRoll = RPG.rolarExpressaoCom3D
        ? await RPG.rolarExpressaoCom3D(formula, { segredo: false })
        : (RPG.rolarExpressao ? RPG.rolarExpressao(formula) : null);
      if (resRoll) {
        tipoPkt = 'dado';
        textoChat += ` • Rolagem: ${resRoll.texto}`;
        rollData = {
          autor: ator,
          label: acao.nome,
          formula: resRoll.formula,
          qtd: resRoll.qtd,
          lados: resRoll.lados,
          mod: resRoll.mod,
          rolls: resRoll.rolls,
          rollsTexto: resRoll.rollsTexto,
          total: resRoll.total,
          critTipo: resRoll.critTipo || '',
          segredo: false
        };
      }
    }

    const pacote = {
      tipo: tipoPkt,
      autor: souMestre() ? '⚔️ Combate' : RPG.getNome(),
      texto: textoChat
    };
    if (rollData) pacote.rollData = rollData;
    RPG.mostrarNoChat(pacote);
    if (rollData && RPG.dice3d) {
      if (resRoll && resRoll.origem === '3d') {
        RPG.dice3d.exibirResultadoAposFisica(rollData, resRoll.diceSeq);
      } else {
        RPG.dice3d.mostrarResultadoRemoto(rollData);
      }
    }
    if (RPG.net) RPG.net.enviarParaTodos(pacote);

    if (slot) marcarEconomia(slot, true);
    mostrarFeedback(`✅ ${acao.icone} ${acao.nome} registrada${alvo ? ' em ' + alvo : ''}!`, 'aprovado');
    return true;
  }

  function finalizarTurno() {
    const gm = souMestre();
    const ator = obterNomeAtor();

    if (gm) {
      const temIni = Array.isArray(RPG.state.iniciativa) && RPG.state.iniciativa.length > 0;
      if (temIni && RPG.initiative && RPG.initiative.proximoTurno) {
        RPG.initiative.proximoTurno();
        mostrarFeedback('🏁 Turno avançado para o próximo combatente!', 'aprovado');
      } else {
        const pkt = { tipo: 'chat', autor: '🏁 Turno', texto: `${ator} finalizou o turno.` };
        RPG.mostrarNoChat(pkt);
        if (RPG.net) RPG.net.enviarParaTodos(pkt);
        resetarEconomia();
        mostrarFeedback('🏁 Fim do turno registrado no chat.', 'aprovado');
      }
      return true;
    }

    // Jogador: avisa a mesa e destaca na barra de Iniciativa para o Mestre
    const playerName = RPG.getNome ? RPG.getNome() : 'Jogador';
    const aviso = {
      tipo: 'END_TURN_NOTICE',
      tokenName: ator,
      playerName
    };
    if (RPG.net && RPG.net.enviarParaMestre) {
      RPG.net.enviarParaMestre(aviso);
    }
    if (RPG.initiative && RPG.initiative.marcarFimDeTurno) {
      RPG.initiative.marcarFimDeTurno(ator, playerName, RPG.state.peerId);
    }
    RPG.logSistema(`🏁 Você avisou a mesa que terminou o turno de ${ator}.`);
    mostrarFeedback(`🏁 Aviso enviado: turno de ${ator} finalizado!`, 'aprovado');
    return true;
  }

  function preencherOpcoesEquipamentoPopup(acaoId) {
    const wrap = document.getElementById('cb-item-wrap');
    const lbl = document.getElementById('cb-item-label');
    const sel = document.getElementById('cb-item-select');
    const inpFormula = document.getElementById('cb-formula');
    const selSlot = document.getElementById('cb-slot');
    if (!wrap || !sel || !lbl) return;

    const esc = RPG.esc;
    const sheet = RPG.state.sheet || {};

    if (acaoId === 'attack') {
      const armas = Array.isArray(sheet.armas) ? sheet.armas : [];
      wrap.classList.remove('hidden');
      lbl.textContent = 'Arma / Ataque (da Ficha)';
      sel.innerHTML = '<option value="">Ataque genérico / corpo a corpo</option>' +
        armas.map((a, idx) => `<option value="arma:${idx}">${esc(a.nome)} (${esc(a.bonus || '+0')} • ${esc(a.dano || '1d4')})</option>`).join('');
      if (armas.length) {
        sel.value = 'arma:0';
        const b = String(armas[0].bonus || '').trim();
        const mod = b.startsWith('+') || b.startsWith('-') ? b : (b ? '+' + b : '');
        if (inpFormula) inpFormula.value = `1d20${mod}`;
      } else if (inpFormula) {
        inpFormula.value = '1d20';
      }
      if (selSlot) selSlot.value = 'action';
      return;
    }

    if (acaoId === 'spell') {
      const magias = Array.isArray(sheet.magiasConhecidas) ? sheet.magiasConhecidas : [];
      wrap.classList.remove('hidden');
      lbl.textContent = 'Magia / Truque (da Ficha)';
      sel.innerHTML = '<option value="">Outra magia / descrever na nota</option>' +
        magias.map((m, idx) => `<option value="magia:${idx}">${esc(m.nome)} (${m.nivel === 0 ? 'Truque' : m.nivel + 'º Círculo'})</option>`).join('');
      if (magias.length) {
        sel.value = 'magia:0';
        if (selSlot) selSlot.value = detectarSlotPorTempo(magias[0].tempo);
      } else if (selSlot) {
        selSlot.value = 'action';
      }
      if (inpFormula) inpFormula.value = '';
      return;
    }

    // Ajudar
    wrap.classList.add('hidden');
    sel.innerHTML = '';
    if (inpFormula) inpFormula.value = '';
    if (selSlot) selSlot.value = 'action';
  }

  function abrirPopup(acao) {
    const popup = document.getElementById('combat-action-popup');
    const titleEl = document.getElementById('cb-popup-title');
    const descHintEl = document.getElementById('cb-popup-hint');
    const selAlvo = document.getElementById('cb-target');
    const inpNota = document.getElementById('cb-note');
    const btnConfirm = document.getElementById('cb-confirm');
    if (!popup || !selAlvo || !titleEl) return;

    popupAcaoAtual = acao;
    titleEl.textContent = `${acao.icone} ${acao.nome}`;
    if (descHintEl) descHintEl.textContent = acao.dica;

    const esc = RPG.esc;
    const tokens = Object.values(RPG.state.tokens || {});
    const optPadrao = acao.id === 'help'
      ? '<option value="">Escolha um aliado...</option>'
      : '<option value="">Sem alvo específico</option>';
    selAlvo.innerHTML = optPadrao + tokens.map((t) => {
      const tipo = RPG.permissions ? RPG.permissions.tipoToken(t) : (t.tipo || 'player');
      const tag = tipo === 'monster' ? 'Monstro' : tipo === 'npc' ? 'NPC' : 'Jogador';
      return `<option value="${esc(t.nome)}">${esc(t.nome)} (${tag})</option>`;
    }).join('');

    preencherOpcoesEquipamentoPopup(acao.id);
    if (inpNota) {
      inpNota.value = '';
      inpNota.placeholder = acao.id === 'attack'
        ? 'Ex.: Golpe com espada longa (opcional)'
        : acao.id === 'spell'
          ? 'Ex.: 1º círculo / área ou efeito (opcional)'
          : 'Ex.: Distrair o inimigo para dar vantagem (opcional)';
    }

    if (btnConfirm) {
      const pedir = !souMestre() && !!RPG.state.battleMode;
      btnConfirm.textContent = pedir ? '📨 Enviar ao Mestre' : `${acao.icone} Executar Ação`;
    }

    popup.classList.remove('hidden');
  }

  function fecharPopup() {
    popupAcaoAtual = null;
    const popup = document.getElementById('combat-action-popup');
    if (popup) popup.classList.add('hidden');
  }

  function confirmarPopup() {
    if (!popupAcaoAtual) return;
    const acao = popupAcaoAtual;
    const selAlvo = document.getElementById('cb-target');
    const selItem = document.getElementById('cb-item-select');
    const inpNota = document.getElementById('cb-note');
    const inpFormula = document.getElementById('cb-formula');
    const selSlot = document.getElementById('cb-slot');

    const alvo = selAlvo ? selAlvo.value : '';
    const nota = inpNota ? inpNota.value.trim() : '';
    const formula = inpFormula ? inpFormula.value.trim() : '';
    const slot = selSlot ? selSlot.value : acao.slotPadrao;
    const itemVal = selItem ? selItem.value : '';

    let detalheItem = '';
    const sheet = RPG.state.sheet || {};
    if (itemVal.startsWith('arma:')) {
      const arma = (sheet.armas || [])[Number(itemVal.slice(5))];
      if (arma) detalheItem = `${arma.nome} (${arma.dano || '1d4'}${arma.tipo ? ' ' + arma.tipo : ''})`;
    } else if (itemVal.startsWith('magia:')) {
      const mag = (sheet.magiasConhecidas || [])[Number(itemVal.slice(6))];
      if (mag) detalheItem = `${mag.nome} (${mag.nivel === 0 ? 'Truque' : mag.nivel + 'º Círculo'}${mag.alcance ? ', ' + mag.alcance : ''})`;
    }

    let descricao = '';
    if (detalheItem && nota) descricao = `${detalheItem} — ${nota}`;
    else if (detalheItem) descricao = detalheItem;
    else if (nota) descricao = nota;
    else descricao = acao.dica;

    fecharPopup();
    executarOuSolicitarAcao({ acao, alvo, descricao, formula, slot });
  }

  function acionarBotao(acaoId) {
    const acao = ACOES.find((a) => a.id === acaoId);
    if (!acao) return;

    definirLegenda(`${acao.icone} ${acao.nome}: ${acao.dica}`);

    if (acao.id === 'end_turn') {
      fecharPopup();
      finalizarTurno();
      return;
    }

    if (acao.precisaPopup) {
      abrirPopup(acao);
      return;
    }

    // Ações rápidas de 1 clique (Correr, Esquivar, Desengajar)
    executarOuSolicitarAcao({
      acao,
      alvo: '',
      descricao: acao.dica,
      formula: '',
      slot: acao.slotPadrao
    });
  }

  function init() {
    const actionsRow = document.getElementById('combat-bar-actions');
    if (actionsRow) {
      const esc = RPG.esc;
      actionsRow.innerHTML = ACOES.map((a) => `
        <button type="button"
          id="btn-cb-${esc(a.id)}"
          class="combat-action-btn${a.id === 'end_turn' ? ' btn-end-turn' : ''}"
          data-combat-action="${esc(a.id)}"
          title="${esc(a.dica)}">
          <span class="cb-ico">${a.icone}</span>
          <span class="cb-lbl">${esc(a.nome)}</span>
        </button>
      `).join('');

      actionsRow.querySelectorAll('[data-combat-action]').forEach((btn) => {
        const acao = ACOES.find((a) => a.id === btn.dataset.combatAction);
        btn.onclick = () => acionarBotao(btn.dataset.combatAction);
        if (acao) {
          btn.addEventListener('mouseenter', () => definirLegenda(`${acao.icone} ${acao.nome}: ${acao.dica}`));
          btn.addEventListener('focus', () => definirLegenda(`${acao.icone} ${acao.nome}: ${acao.dica}`));
        }
      });
    }

    Object.keys(SLOTS_LABELS).forEach((slot) => {
      const el = document.getElementById('eco-' + slot);
      if (el) el.onclick = () => alternarEconomia(slot);
    });

    const btnToggle = document.getElementById('btn-combat-bar-toggle');
    if (btnToggle) btnToggle.onclick = alternarMinimizada;

    const btnClose = document.getElementById('cb-close');
    if (btnClose) btnClose.onclick = fecharPopup;

    const btnConfirm = document.getElementById('cb-confirm');
    if (btnConfirm) btnConfirm.onclick = confirmarPopup;

    const selItem = document.getElementById('cb-item-select');
    if (selItem) {
      selItem.onchange = () => {
        const val = selItem.value;
        const sheet = RPG.state.sheet || {};
        const inpFormula = document.getElementById('cb-formula');
        const selSlot = document.getElementById('cb-slot');
        if (val.startsWith('arma:')) {
          const arma = (sheet.armas || [])[Number(val.slice(5))];
          if (arma && inpFormula) {
            const b = String(arma.bonus || '').trim();
            const mod = b.startsWith('+') || b.startsWith('-') ? b : (b ? '+' + b : '');
            inpFormula.value = `1d20${mod}`;
          }
        } else if (val.startsWith('magia:')) {
          const mag = (sheet.magiasConhecidas || [])[Number(val.slice(6))];
          if (mag && selSlot) selSlot.value = detectarSlotPorTempo(mag.tempo);
        }
      };
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') fecharPopup();
    });

    render();
  }

  return {
    init,
    render,
    acionarBotao,
    abrirPopup,
    fecharPopup,
    confirmarPopup,
    marcarEconomia,
    alternarEconomia,
    resetarEconomia,
    alternarMinimizada,
    getEconomia: () => Object.assign({}, economia),
    isMinimizada: () => minimizada,
    ACOES
  };
})();
