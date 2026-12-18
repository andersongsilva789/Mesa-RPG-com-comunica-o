window.RPG = window.RPG || {};

window.RPG.permissions = (function () {
  let toastTimer = null;

  function isGM() {
    return RPG.state.souMestre === true && RPG.state.role === 'GM';
  }

  function tipoToken(tok) {
    if (!tok) return 'player';
    if (tok.tipo === 'monster' || tok.tipo === 'npc' || tok.tipo === 'player') return tok.tipo;
    return 'player';
  }

  function ehMonstroOuNpc(tok) {
    const t = tipoToken(tok);
    return t === 'monster' || t === 'npc';
  }

  function podeControlarToken(tok, peerId = RPG.state.peerId) {
    if (!tok) return false;
    if (isGM() && (!peerId || peerId === RPG.state.peerId)) return true;
    if (ehMonstroOuNpc(tok)) return false;
    return Boolean(peerId && tok.ownerPeerId && tok.ownerPeerId === peerId);
  }

  function podeMoverTokenDireto(tok) {
    if (!tok) return false;
    if (isGM()) return true;
    if (!podeControlarToken(tok, RPG.state.peerId)) return false;
    return !RPG.state.battleMode;
  }

  function obterMeuTokenPrincipal() {
    const tokens = Object.values(RPG.state.tokens || {});
    const meuId = RPG.state.peerId;
    const proprio = tokens.find((t) => tipoToken(t) === 'player' && meuId && t.ownerPeerId === meuId);
    if (proprio) return proprio;
    const nomeFicha = (RPG.state.sheet && RPG.state.sheet.nome || '').trim().toLowerCase();
    if (nomeFicha) {
      const porNome = tokens.find((t) => tipoToken(t) === 'player' && (t.nome || '').trim().toLowerCase() === nomeFicha);
      if (porNome) return porNome;
    }
    return null;
  }

  function definirPapel(papel) {
    const ehMestre = papel === 'GM';
    RPG.state.role = ehMestre ? 'GM' : 'PLAYER';
    RPG.state.souMestre = ehMestre;
    aplicarPermissoesUI();
  }

  function aplicarPermissoesUI() {
    const gm = isGM();
    const batalha = !!RPG.state.battleMode;

    const badge = document.getElementById('role-badge');
    if (badge) {
      badge.textContent = gm ? '👑 Mestre' : '⚔️ Jogador';
      badge.className = gm ? 'badge badge-gm' : 'badge badge-player';
      badge.title = gm ? 'Você é o Mestre (Host) com controle total da sala' : 'Você está conectado como Jogador';
    }

    // Controles exclusivos do Mestre na sala e VTT
    const somenteMestre = [
      'btn-copiar-link',
      'chk-aprovar-entrada-wrap',
      'btn-mapa',
      'btn-handout',
      'btn-add-token',
      'btn-modo-fog',
      'chk-fog-wrap',
      'btn-fog-reset',
      'btn-modo-batalha',
      'token-gm-fields',
      'btn-del-token'
    ];
    somenteMestre.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', !gm);
    });

    // Modo Batalha: botão do Mestre, banner global e botão de pedir ação do Jogador
    const btnBat = document.getElementById('btn-modo-batalha');
    if (btnBat) {
      btnBat.textContent = batalha ? '⚔️ Batalha: ATIVA' : '⚔️ Modo Batalha';
      btnBat.className = batalha ? 'btn-red' : 'btn-sec';
    }
    const banner = document.getElementById('battle-mode-banner');
    if (banner) banner.classList.toggle('hidden', !batalha);

    const btnPedir = document.getElementById('btn-pedir-acao');
    if (btnPedir) btnPedir.classList.toggle('hidden', gm || !batalha);

    const btnTokAcao = document.getElementById('btn-token-acao');
    if (btnTokAcao) btnTokAcao.classList.toggle('hidden', gm || !batalha);

    const btnSair = document.getElementById('btn-sair-sala');
    if (btnSair) btnSair.classList.toggle('hidden', gm);

    if (!gm) {
      const joinBox = document.getElementById('gm-join-requests');
      if (joinBox) joinBox.classList.add('hidden');
      const apprPanel = document.getElementById('gm-approval-panel');
      if (apprPanel) apprPanel.classList.add('hidden');
    } else {
      renderFilaAprovacao();
      renderPedidosEntrada();
    }

    atualizarBarraPendenteJogador();

    if (RPG.audio && RPG.audio.atualizarPermissoes) RPG.audio.atualizarPermissoes();
    if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
    if (RPG.combatBar && RPG.combatBar.render) RPG.combatBar.render();
    if (RPG.conditions && RPG.conditions.getPopoverTokenId && RPG.conditions.getPopoverTokenId()) {
      RPG.conditions.renderPopover();
    }
    if (RPG.npcGen && RPG.npcGen.render) RPG.npcGen.render();
    if (RPG.levelup && RPG.levelup.renderPainelMestre) RPG.levelup.renderPainelMestre();
    if (RPG.backup && RPG.backup.renderPainelMestre) RPG.backup.renderPainelMestre();
    if (RPG.monsters && RPG.monsters.render) RPG.monsters.render();
    if (RPG.compendium && RPG.compendium.renderGM) RPG.compendium.renderGM();
    if (RPG.sheet && RPG.sheet.render) RPG.sheet.render();
    if (RPG.vtt && RPG.vtt.sincronizarPainelToken) RPG.vtt.sincronizarPainelToken();
  }

  // ===== MODO BATALHA =====
  function definirModoBatalha(ativo, propagar = true) {
    RPG.state.battleMode = !!ativo;
    if (!RPG.state.battleMode) {
      RPG.state.pendingActions = [];
      RPG.state.myPendingAction = null;
    }

    if (propagar && isGM() && RPG.net) {
      RPG.net.enviarParaTodos({ tipo: 'BATTLE_MODE', enabled: RPG.state.battleMode });
      const msg = RPG.state.battleMode
        ? '⚔️ Modo Batalha ATIVADO: movimentos e ações de jogadores agora passam por aprovação do Mestre.'
        : '🕊️ Modo Batalha DESATIVADO: jogadores podem mover seus próprios tokens livremente.';
      const pacote = { tipo: 'chat', autor: 'Sistema', texto: msg };
      RPG.mostrarNoChat(pacote);
      RPG.net.enviarParaTodos(pacote);
    }

    aplicarPermissoesUI();
    if (RPG.vtt) RPG.vtt.desenhar();
  }

  function mostrarToastJogador(texto, tipo = '') {
    const el = document.getElementById('player-decision-toast');
    if (!el) return;
    el.textContent = texto;
    el.className = 'player-toast' + (tipo ? ' ' + tipo : '');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 4500);
  }

  function atualizarBarraPendenteJogador() {
    const bar = document.getElementById('player-pending-bar');
    const txt = document.getElementById('player-pending-text');
    if (!bar || !txt) return;
    const req = RPG.state.myPendingAction;
    if (!req || isGM()) {
      bar.classList.add('hidden');
      return;
    }
    txt.textContent = `⏳ Aguardando aprovação do Mestre... (${req.summary})`;
    bar.classList.remove('hidden');
  }

  // ===== SOLICITAÇÕES DO JOGADOR (ACTION_REQUEST) =====
  function enviarSolicitacaoAoMestre(req) {
    if (isGM()) return false;
    if (!RPG.state.battleMode) return false;

    // Se já tinha um pedido pendente, cancela o anterior para manter fila limpa
    if (RPG.state.myPendingAction && RPG.net) {
      RPG.net.enviarParaMestre({ tipo: 'ACTION_CANCEL', requestId: RPG.state.myPendingAction.id });
    }

    RPG.state.myPendingAction = req;
    atualizarBarraPendenteJogador();
    if (RPG.net) RPG.net.enviarParaMestre({ tipo: 'ACTION_REQUEST', request: req });
    if (RPG.vtt) RPG.vtt.desenhar();
    return true;
  }

  function solicitarMovimento(tok, toX, toY, distMeters, distSquares) {
    if (!tok || isGM() || !RPG.state.battleMode) return false;
    if (!podeControlarToken(tok, RPG.state.peerId)) return false;

    const req = {
      id: 'act_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      peerId: RPG.state.peerId,
      playerName: RPG.getNome(),
      tokenId: tok.id,
      tokenName: tok.nome || 'Personagem',
      kind: 'move',
      fromX: tok.x,
      fromY: tok.y,
      toX,
      toY,
      distMeters: Number(distMeters.toFixed(1)),
      distSquares: Number(distSquares.toFixed(1)),
      economySlot: 'movement',
      summary: `Movimento de ${tok.nome} (${distMeters.toFixed(1)}m / ${distSquares.toFixed(1)} q)`
    };
    return enviarSolicitacaoAoMestre(req);
  }

  function solicitarAcao({ tokenId = '', tokenName = '', actionType = 'Ação', targetName = '', description = '', rollFormula = '', rollLabel = '', economySlot = 'action' }) {
    if (isGM() || !RPG.state.battleMode) return false;
    const tok = (tokenId && RPG.state.tokens[tokenId]) || obterMeuTokenPrincipal();
    const charName = tokenName || (tok && tok.nome) || (RPG.state.sheet && RPG.state.sheet.nome) || RPG.getNome();
    const alvoTxt = targetName ? ` em ${targetName}` : '';
    const descLimpa = String(description || actionType).trim();

    const req = {
      id: 'act_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      peerId: RPG.state.peerId,
      playerName: RPG.getNome(),
      tokenId: tok ? tok.id : '',
      tokenName: charName,
      kind: 'action',
      actionType,
      targetName,
      description: descLimpa,
      rollFormula: String(rollFormula || '').trim(),
      rollLabel: String(rollLabel || '').trim(),
      economySlot: economySlot || 'action',
      summary: `${actionType}${alvoTxt}: ${descLimpa}`
    };
    return enviarSolicitacaoAoMestre(req);
  }

  function cancelarMeuPedido() {
    const req = RPG.state.myPendingAction;
    if (!req) return;
    RPG.state.myPendingAction = null;
    atualizarBarraPendenteJogador();
    if (RPG.net) RPG.net.enviarParaMestre({ tipo: 'ACTION_CANCEL', requestId: req.id });
    if (RPG.vtt) RPG.vtt.desenhar();
    RPG.logSistema('Pedido de ação cancelado.');
  }

  function receberDecisao(pacote) {
    if (!pacote) return;
    if (RPG.state.myPendingAction && (!pacote.requestId || RPG.state.myPendingAction.id === pacote.requestId)) {
      RPG.state.myPendingAction = null;
    }
    atualizarBarraPendenteJogador();
    if (RPG.vtt) RPG.vtt.desenhar();

    if (pacote.approved) {
      const slot = pacote.economySlot || (pacote.kind === 'move' ? 'movement' : 'action');
      if (slot && RPG.combatBar && RPG.combatBar.marcarEconomia) {
        RPG.combatBar.marcarEconomia(slot, true);
      }
      mostrarToastJogador(`✅ Aprovado pelo Mestre: ${pacote.summary || 'ação executada'}`, 'aprovado');
    } else {
      const mot = pacote.reason ? ` — Motivo: ${pacote.reason}` : '';
      const msg = `❌ Recusado pelo Mestre${mot}`;
      mostrarToastJogador(msg, 'recusado');
      RPG.logSistema(msg);
    }
  }

  // ===== FILA DE APROVAÇÃO NO HOST (MESTRE) =====
  function receberPedidoNoHost(req, peerOrigem) {
    if (!isGM() || !RPG.state.battleMode || !req || !req.id) return false;

    // Garante identidade real do remetente (nunca confia no peerId declarado pelo cliente)
    const seguro = Object.assign({}, req, {
      peerId: peerOrigem,
      playerName: (RPG.state.participantes[peerOrigem] && RPG.state.participantes[peerOrigem].nome) || req.playerName || 'Jogador'
    });

    if (seguro.kind === 'move') {
      const tok = RPG.state.tokens[seguro.tokenId];
      if (!tok || !podeControlarToken(tok, peerOrigem)) return false;
      seguro.tokenName = tok.nome;
      seguro.fromX = tok.x;
      seguro.fromY = tok.y;
    }

    // Evita duplicata por ID
    const idx = RPG.state.pendingActions.findIndex((p) => p.id === seguro.id);
    if (idx !== -1) RPG.state.pendingActions[idx] = seguro;
    else RPG.state.pendingActions.push(seguro);

    renderFilaAprovacao();
    if (RPG.vtt) RPG.vtt.desenhar();
    return true;
  }

  function cancelarPedidoNoHost(requestId, peerOrigem) {
    if (!isGM()) return;
    RPG.state.pendingActions = RPG.state.pendingActions.filter(
      (p) => !(p.id === requestId && p.peerId === peerOrigem)
    );
    renderFilaAprovacao();
    if (RPG.vtt) RPG.vtt.desenhar();
  }

  function limparPedidosDePeer(peerId) {
    if (!isGM()) return;
    const antes = RPG.state.pendingActions.length;
    RPG.state.pendingActions = RPG.state.pendingActions.filter((p) => p.peerId !== peerId);
    if (RPG.state.pendingActions.length !== antes) {
      renderFilaAprovacao();
      if (RPG.vtt) RPG.vtt.desenhar();
    }
  }

  async function decidirPedido(requestId, aprovado, motivo = '') {
    if (!isGM()) return;
    const idx = RPG.state.pendingActions.findIndex((p) => p.id === requestId);
    if (idx === -1) return;
    const req = RPG.state.pendingActions.splice(idx, 1)[0];

    if (aprovado) {
      if (req.kind === 'move') {
        const tok = RPG.state.tokens[req.tokenId];
        if (tok && podeControlarToken(tok, req.peerId)) {
          tok.x = Number(req.toX);
          tok.y = Number(req.toY);
          RPG.saveLocal();
          if (RPG.net) RPG.net.enviarParaTodos({ tipo: 'TOKEN_MOVE', id: tok.id, x: tok.x, y: tok.y });
          const chatPkt = {
            tipo: 'chat',
            autor: '⚔️ Batalha',
            texto: `Mestre aprovou movimento de ${tok.nome} (${req.playerName}) — ${req.distMeters}m (${req.distSquares} q).`
          };
          RPG.mostrarNoChat(chatPkt);
          if (RPG.net) RPG.net.enviarParaTodos(chatPkt);
        }
      } else {
        let textoChat = `Mestre aprovou ${req.actionType} de ${req.tokenName} (${req.playerName})${req.targetName ? ' em ' + req.targetName : ''}: ${req.description}`;
        let tipoPkt = req.actionType === 'Magia' ? 'magia' : 'chat';
        let rollData = null;
        let resRoll = null;
        if (req.rollFormula) {
          resRoll = RPG.rolarExpressaoCom3D
            ? await RPG.rolarExpressaoCom3D(req.rollFormula, { segredo: false })
            : RPG.rolarExpressao(req.rollFormula);
          if (resRoll) {
            tipoPkt = 'dado';
            textoChat += ` • Rolagem: ${resRoll.texto}`;
            rollData = {
              autor: req.tokenName || req.playerName,
              label: req.rollLabel || req.actionType || 'Ação',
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
        const chatPkt = { tipo: tipoPkt, autor: req.playerName, texto: textoChat };
        if (rollData) chatPkt.rollData = rollData;
        RPG.mostrarNoChat(chatPkt);
        if (rollData && RPG.dice3d) {
          if (resRoll && resRoll.origem === '3d') {
            RPG.dice3d.exibirResultadoAposFisica(rollData, resRoll.diceSeq);
          } else {
            RPG.dice3d.mostrarResultadoRemoto(rollData);
          }
        }
        if (RPG.net) RPG.net.enviarParaTodos(chatPkt);
      }
    } else {
      RPG.logSistema(`❌ Você recusou o pedido de ${req.playerName} (${req.summary})${motivo ? ': ' + motivo : ''}`);
    }

    if (RPG.net && RPG.net.enviarParaPeer) {
      RPG.net.enviarParaPeer(req.peerId, {
        tipo: 'ACTION_DECISION',
        requestId: req.id,
        approved: !!aprovado,
        reason: String(motivo || '').trim(),
        summary: req.summary,
        kind: req.kind,
        economySlot: req.economySlot || (req.kind === 'move' ? 'movement' : 'action')
      });
    }

    renderFilaAprovacao();
    if (RPG.vtt) RPG.vtt.desenhar();
  }

  function renderFilaAprovacao() {
    const panel = document.getElementById('gm-approval-panel');
    const list = document.getElementById('gm-approval-list');
    const count = document.getElementById('gm-approval-count');
    if (!panel || !list || !count) return;

    const fila = RPG.state.pendingActions || [];
    if (!isGM() || !fila.length) {
      panel.classList.add('hidden');
      list.innerHTML = '';
      count.textContent = '0';
      return;
    }

    const esc = RPG.esc;
    count.textContent = String(fila.length);
    panel.classList.remove('hidden');

    list.innerHTML = fila.map((req) => {
      const badgeTipo = req.kind === 'move' ? '👣 Movimento' : `⚔️ ${esc(req.actionType || 'Ação')}`;
      const detalhe = req.kind === 'move'
        ? `Distância: <strong>${req.distMeters}m</strong> (${req.distSquares} quadrados)`
        : `${req.targetName ? `Alvo: <strong>${esc(req.targetName)}</strong> • ` : ''}${esc(req.description)}${req.rollFormula ? ` <code>${esc(req.rollFormula)}</code>` : ''}`;

      return `
        <div class="gm-approval-item" data-req-card="${esc(req.id)}">
          <div class="row between">
            <strong>${esc(req.playerName)} <span class="meta-line">(${esc(req.tokenName)})</span></strong>
            <span class="pill" style="background:${req.kind === 'move' ? 'var(--primary)' : 'var(--amber)'};">${badgeTipo}</span>
          </div>
          <div>${detalhe}</div>
          <input type="text" data-req-reason="${esc(req.id)}" placeholder="Motivo curto (opcional ao recusar)..." />
          <div class="row between">
            <button class="btn-green btn-xs flex1" data-req-approve="${esc(req.id)}">✅ Aprovar</button>
            <button class="btn-red btn-xs flex1" data-req-reject="${esc(req.id)}">❌ Recusar</button>
          </div>
        </div>
      `;
    }).join('');

    list.querySelectorAll('[data-req-approve]').forEach((btn) => {
      btn.onclick = () => decidirPedido(btn.dataset.reqApprove, true);
    });
    list.querySelectorAll('[data-req-reject]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.reqReject;
        const inp = list.querySelector(`[data-req-reason="${CSS.escape(id)}"]`);
        decidirPedido(id, false, inp ? inp.value : '');
      };
    });
  }

  // ===== GESTÃO DE ENTRADA NA SALA (HOST) =====
  function renderPedidosEntrada() {
    const box = document.getElementById('gm-join-requests');
    if (!box) return;
    const fila = RPG.state.pendingJoinRequests || [];
    if (!isGM() || !fila.length) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    const esc = RPG.esc;
    box.classList.remove('hidden');
    box.innerHTML = fila.map((p) => `
      <div class="join-req-item">
        <span>👤 <strong>${esc(p.nome)}</strong> quer entrar</span>
        <div class="row" style="gap:4px;">
          <button class="btn-green btn-xs" data-join-ok="${esc(p.peerId)}" title="Aprovar entrada">✅</button>
          <button class="btn-red btn-xs" data-join-no="${esc(p.peerId)}" title="Recusar entrada">❌</button>
        </div>
      </div>
    `).join('');

    box.querySelectorAll('[data-join-ok]').forEach((b) => {
      b.onclick = () => {
        if (RPG.net && RPG.net.decidirEntrada) RPG.net.decidirEntrada(b.dataset.joinOk, true);
      };
    });
    box.querySelectorAll('[data-join-no]').forEach((b) => {
      b.onclick = () => {
        if (RPG.net && RPG.net.decidirEntrada) RPG.net.decidirEntrada(b.dataset.joinNo, false);
      };
    });
  }

  // ===== MODAL DE PEDIR AÇÃO DO JOGADOR =====
  let modalTokenId = '';

  function abrirModalAcao(tokenId = '') {
    if (isGM() || !RPG.state.battleMode) return;
    modalTokenId = tokenId;
    const modal = document.getElementById('action-request-modal');
    const selAlvo = document.getElementById('act-alvo');
    if (!modal || !selAlvo) return;

    const esc = RPG.esc;
    const tokens = Object.values(RPG.state.tokens || {});
    selAlvo.innerHTML = '<option value="">Sem alvo específico</option>' +
      tokens.map((t) => `<option value="${esc(t.nome)}">${esc(t.nome)} (${tipoToken(t) === 'monster' ? 'Monstro' : tipoToken(t) === 'npc' ? 'NPC' : 'Jogador'})</option>`).join('');

    document.getElementById('act-desc').value = '';
    document.getElementById('act-formula').value = '';
    modal.classList.remove('hidden');
  }

  function fecharModalAcao() {
    const modal = document.getElementById('action-request-modal');
    if (modal) modal.classList.add('hidden');
  }

  function init() {
    const btnBat = document.getElementById('btn-modo-batalha');
    if (btnBat) {
      btnBat.onclick = () => {
        if (!isGM()) return;
        definirModoBatalha(!RPG.state.battleMode, true);
      };
    }

    const chkAprovar = document.getElementById('chk-aprovar-entrada');
    if (chkAprovar) {
      chkAprovar.checked = !!RPG.state.requireJoinApproval;
      chkAprovar.onchange = (e) => {
        if (!isGM()) return;
        RPG.state.requireJoinApproval = e.target.checked;
        RPG.logSistema(
          RPG.state.requireJoinApproval
            ? '🔒 Aprovação de entrada ativada: novos jogadores aguardam seu aceite.'
            : '🔓 Entrada aberta ativada.'
        );
      };
    }

    const btnCancel = document.getElementById('btn-cancel-action');
    if (btnCancel) btnCancel.onclick = cancelarMeuPedido;

    const btnPedir = document.getElementById('btn-pedir-acao');
    if (btnPedir) btnPedir.onclick = () => abrirModalAcao('');

    const btnFecharAct = document.getElementById('btn-act-fechar');
    if (btnFecharAct) btnFecharAct.onclick = fecharModalAcao;

    const modalAct = document.getElementById('action-request-modal');
    if (modalAct) {
      modalAct.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'action-request-modal') fecharModalAcao();
      });
    }

    const btnEnviarAct = document.getElementById('btn-act-enviar');
    if (btnEnviarAct) {
      btnEnviarAct.onclick = () => {
        const tipo = document.getElementById('act-tipo').value;
        const alvo = document.getElementById('act-alvo').value;
        const desc = document.getElementById('act-desc').value.trim();
        const formula = document.getElementById('act-formula').value.trim();
        if (!desc) {
          RPG.logSistema('Descreva a ação antes de enviar ao Mestre.');
          return;
        }
        solicitarAcao({
          tokenId: modalTokenId,
          actionType: tipo,
          targetName: alvo,
          description: desc,
          rollFormula: formula
        });
        fecharModalAcao();
      };
    }

    aplicarPermissoesUI();
  }

  return {
    init,
    isGM,
    tipoToken,
    ehMonstroOuNpc,
    podeControlarToken,
    podeMoverTokenDireto,
    obterMeuTokenPrincipal,
    definirPapel,
    aplicarPermissoesUI,
    definirModoBatalha,
    solicitarMovimento,
    solicitarAcao,
    cancelarMeuPedido,
    receberDecisao,
    receberPedidoNoHost,
    cancelarPedidoNoHost,
    limparPedidosDePeer,
    decidirPedido,
    renderFilaAprovacao,
    renderPedidosEntrada,
    abrirModalAcao,
    fecharModalAcao,
    mostrarToastJogador
  };
})();
