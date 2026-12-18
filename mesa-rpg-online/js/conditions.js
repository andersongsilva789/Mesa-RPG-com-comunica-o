window.RPG = window.RPG || {};

window.RPG.conditions = (function () {
  let popoverTokenId = null;

  function listarTodas() {
    return (RPG.DATA && RPG.DATA.CONDITIONS) || [];
  }

  function obter(id) {
    return (RPG.DATA && RPG.DATA.CONDITION_MAP && RPG.DATA.CONDITION_MAP[id]) || null;
  }

  function souMestre() {
    return !RPG.permissions || RPG.permissions.isGM();
  }

  function sanitizarLista(lista) {
    if (!Array.isArray(lista)) return [];
    const vistos = new Set();
    const out = [];
    lista.forEach((id) => {
      if (typeof id === 'string' && obter(id) && !vistos.has(id)) {
        vistos.add(id);
        out.push(id);
      }
    });
    return out;
  }

  function obterDoToken(tok) {
    if (!tok || !Array.isArray(tok.conditions)) return [];
    return sanitizarLista(tok.conditions);
  }

  function temCondicao(tok, condId) {
    return obterDoToken(tok).includes(condId);
  }

  function ehVisivelParaMim(tok) {
    if (!tok) return false;
    if (!temCondicao(tok, 'invisivel')) return true;
    if (souMestre()) return true;
    return !!(RPG.permissions && RPG.permissions.podeControlarToken(tok, RPG.state.peerId));
  }

  function podeAlterarCondicao(tok, condId, peerId = RPG.state.peerId) {
    if (!tok || !obter(condId)) return false;
    if (souMestre() && (!peerId || peerId === RPG.state.peerId)) return true;
    if (!RPG.permissions || !RPG.permissions.podeControlarToken(tok, peerId)) return false;
    return condId === 'concentrando';
  }

  function atualizarBotaoToken(tok) {
    const btn = document.getElementById('btn-token-condicoes');
    if (!btn) return;
    const qtd = tok ? obterDoToken(tok).length : 0;
    btn.textContent = qtd > 0 ? `✨ Condições (${qtd})` : '✨ Condições';
    btn.className = qtd > 0 ? 'btn-amber' : 'btn-sec';
  }

  function atualizarInterfaces(tok) {
    atualizarBotaoToken(tok);
    if (popoverTokenId) renderPopover();
    if (RPG.vtt && RPG.vtt.desenhar) RPG.vtt.desenhar();
    if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
  }

  function anunciarNoChat(nomeToken, cond, aplicada) {
    if (!cond) return;
    const texto = aplicada
      ? `${cond.icone} ${nomeToken} ficou ${cond.nome}.`
      : `${cond.icone} ${nomeToken} não está mais ${cond.nome}.`;
    const pacote = { tipo: 'chat', autor: '✨ Condição', texto };
    RPG.mostrarNoChat(pacote);
    if (RPG.net) RPG.net.enviarParaTodos(pacote);
  }

  function alternar(tokenId, condId) {
    const tok = tokenId && RPG.state.tokens ? RPG.state.tokens[tokenId] : null;
    const cond = obter(condId);
    if (!tok || !cond) return false;
    if (!podeAlterarCondicao(tok, condId, RPG.state.peerId)) return false;

    const atuais = obterDoToken(tok);
    const jaTem = atuais.includes(condId);
    const novas = jaTem ? atuais.filter((id) => id !== condId) : [...atuais, condId];
    tok.conditions = novas;
    RPG.saveLocal();

    if (souMestre()) {
      if (RPG.net) {
        RPG.net.enviarParaTodos({
          tipo: 'TOKEN_CONDITIONS',
          tokenId: tok.id,
          conditions: novas,
          changedId: condId,
          added: !jaTem
        });
      }
      anunciarNoChat(tok.nome, cond, !jaTem);
    } else if (RPG.net && RPG.net.enviarParaMestre) {
      RPG.net.enviarParaMestre({
        tipo: 'TOKEN_CONDITIONS',
        tokenId: tok.id,
        conditions: novas,
        changedId: condId,
        added: !jaTem
      });
    }

    atualizarInterfaces(tok);
    return true;
  }

  function limparTodas(tokenId) {
    if (!souMestre()) return false;
    const tok = tokenId && RPG.state.tokens ? RPG.state.tokens[tokenId] : null;
    if (!tok) return false;
    if (!obterDoToken(tok).length) return true;

    tok.conditions = [];
    RPG.saveLocal();
    if (RPG.net) {
      RPG.net.enviarParaTodos({
        tipo: 'TOKEN_CONDITIONS',
        tokenId: tok.id,
        conditions: []
      });
    }
    const pkt = { tipo: 'chat', autor: '✨ Condição', texto: `🧹 Todas as condições de ${tok.nome} foram removidas.` };
    RPG.mostrarNoChat(pkt);
    if (RPG.net) RPG.net.enviarParaTodos(pkt);

    atualizarInterfaces(tok);
    return true;
  }

  function receberDoPeerNoHost(pacote, peerRemetente) {
    if (!souMestre() || !pacote || !pacote.tokenId || !peerRemetente) return false;
    const tok = RPG.state.tokens && RPG.state.tokens[pacote.tokenId];
    if (!tok || !RPG.permissions || RPG.permissions.ehMonstroOuNpc(tok) || !RPG.permissions.podeControlarToken(tok, peerRemetente)) {
      return false;
    }

    // Validação estrita no Host: jogador só pode alternar 'concentrando' no próprio token
    const atuais = obterDoToken(tok);
    const recebidas = sanitizarLista(pacote.conditions);
    const tinhaConc = atuais.includes('concentrando');
    const querConc = recebidas.includes('concentrando');

    if (tinhaConc === querConc) {
      // Reenvia estado autoritativo caso jogador tenha tentado alterar outra condição
      if (RPG.net && RPG.net.enviarParaPeer && peerRemetente) {
        RPG.net.enviarParaPeer(peerRemetente, {
          tipo: 'TOKEN_CONDITIONS',
          tokenId: tok.id,
          conditions: atuais
        });
      }
      return false;
    }

    const semConc = atuais.filter((id) => id !== 'concentrando');
    tok.conditions = querConc ? [...semConc, 'concentrando'] : semConc;
    RPG.saveLocal();

    if (RPG.net) {
      RPG.net.enviarParaTodos({
        tipo: 'TOKEN_CONDITIONS',
        tokenId: tok.id,
        conditions: tok.conditions
      });
    }
    anunciarNoChat(tok.nome, obter('concentrando'), querConc);
    atualizarInterfaces(tok);
    return true;
  }

  function receberDoHost(pacote) {
    if (souMestre() || !pacote || !pacote.tokenId) return false;
    const tok = RPG.state.tokens && RPG.state.tokens[pacote.tokenId];
    if (!tok) return false;

    tok.conditions = sanitizarLista(pacote.conditions);
    const selId = RPG.vtt && RPG.vtt.getTokenSelecionadoId ? RPG.vtt.getTokenSelecionadoId() : null;
    if (selId === tok.id) atualizarBotaoToken(tok);
    if (popoverTokenId === tok.id) renderPopover();
    if (RPG.vtt && RPG.vtt.desenhar) RPG.vtt.desenhar();
    if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
    return true;
  }

  function definirDicaPopover(texto) {
    const el = document.getElementById('cond-popover-hint');
    if (el) el.textContent = texto || 'Passe o mouse em uma condição para ler o resumo da regra.';
  }

  function renderPopover() {
    const pop = document.getElementById('token-conditions-popover');
    const titleEl = document.getElementById('cond-popover-title');
    const gridEl = document.getElementById('cond-popover-grid');
    const btnClear = document.getElementById('cond-popover-clear');
    if (!pop || !gridEl) return;

    const tok = popoverTokenId && RPG.state.tokens ? RPG.state.tokens[popoverTokenId] : null;
    if (!tok) {
      fecharPopover();
      return;
    }

    const esc = RPG.esc;
    const gm = souMestre();
    const ativas = obterDoToken(tok);

    if (titleEl) titleEl.textContent = `✨ Condições — ${tok.nome}`;
    if (btnClear) btnClear.classList.toggle('hidden', !gm || !ativas.length);

    gridEl.innerHTML = listarTodas().map((c) => {
      const ativa = ativas.includes(c.id);
      const pode = podeAlterarCondicao(tok, c.id, RPG.state.peerId);
      const titleTxt = pode
        ? `${c.nome}: ${c.resumo}`
        : `${c.nome}: ${c.resumo} (Somente o Mestre pode alterar)`;
      return `
        <button type="button"
          class="cond-toggle-btn${ativa ? ' ativa' : ''}${pode ? '' : ' bloqueada'}"
          data-cond-id="${esc(c.id)}"
          aria-pressed="${ativa ? 'true' : 'false'}"
          ${pode ? '' : 'disabled'}
          style="--cond-color:${esc(c.cor)};"
          title="${esc(titleTxt)}">
          <span class="cond-toggle-ico">${c.icone}</span>
          <span class="cond-toggle-name">${esc(c.nome)}</span>
          ${pode ? '' : '<span class="cond-lock">🔒</span>'}
        </button>
      `;
    }).join('');

    gridEl.querySelectorAll('[data-cond-id]').forEach((btn) => {
      const c = obter(btn.dataset.condId);
      if (c) {
        btn.addEventListener('mouseenter', () => definirDicaPopover(`${c.icone} ${c.nome}: ${c.resumo}`));
        btn.addEventListener('focus', () => definirDicaPopover(`${c.icone} ${c.nome}: ${c.resumo}`));
      }
      btn.onclick = () => {
        if (!btn.disabled) alternar(tok.id, btn.dataset.condId);
      };
    });

    if (!gm) {
      definirDicaPopover('Você pode alternar "🧠 Concentrando" no seu token. Demais condições são controladas pelo Mestre.');
    } else {
      definirDicaPopover('Clique para aplicar ou remover condições em tempo real no mapa.');
    }
  }

  function abrirPopover(tokenId) {
    const id = tokenId || (RPG.vtt && RPG.vtt.getTokenSelecionadoId ? RPG.vtt.getTokenSelecionadoId() : null);
    if (!id || !RPG.state.tokens || !RPG.state.tokens[id]) return false;
    popoverTokenId = id;
    const pop = document.getElementById('token-conditions-popover');
    if (!pop) return false;
    renderPopover();
    pop.classList.remove('hidden');
    return true;
  }

  function fecharPopover() {
    popoverTokenId = null;
    const pop = document.getElementById('token-conditions-popover');
    if (pop) pop.classList.add('hidden');
  }

  function alternarPopover() {
    const selId = RPG.vtt && RPG.vtt.getTokenSelecionadoId ? RPG.vtt.getTokenSelecionadoId() : null;
    if (!selId) { fecharPopover(); return; }
    if (popoverTokenId === selId) fecharPopover();
    else abrirPopover(selId);
  }

  function mostrarTooltip(tok, clientX, clientY) {
    const tip = document.getElementById('vtt-condition-tooltip');
    if (!tip) return;
    if (!tok || !ehVisivelParaMim(tok)) {
      esconderTooltip();
      return;
    }
    const ativas = obterDoToken(tok);
    if (!ativas.length) {
      esconderTooltip();
      return;
    }

    const esc = RPG.esc;
    tip.innerHTML = `
      <div class="cond-tip-title">${esc(tok.nome)} — Condições Ativas (${ativas.length})</div>
      <div class="cond-tip-list">
        ${ativas.map((id) => {
          const c = obter(id);
          if (!c) return '';
          return `
            <div class="cond-tip-item">
              <span class="cond-tip-dot" style="background:${esc(c.cor)};">${c.icone}</span>
              <div>
                <strong>${esc(c.nome)}</strong>
                <div class="cond-tip-desc">${esc(c.resumo)}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    tip.classList.remove('hidden');

    // Posiciona próximo ao cursor sem vazar da janela
    const pad = 14;
    const rect = tip.getBoundingClientRect();
    const vw = window.innerWidth || 1000;
    const vh = window.innerHeight || 700;
    let x = (clientX || 0) + pad;
    let y = (clientY || 0) + pad;
    if (x + rect.width > vw - 10) x = Math.max(10, (clientX || 0) - rect.width - pad);
    if (y + rect.height > vh - 10) y = Math.max(10, (clientY || 0) - rect.height - pad);
    tip.style.left = Math.round(x) + 'px';
    tip.style.top = Math.round(y) + 'px';
  }

  function esconderTooltip() {
    const tip = document.getElementById('vtt-condition-tooltip');
    if (tip) tip.classList.add('hidden');
  }

  function init() {
    const btn = document.getElementById('btn-token-condicoes');
    if (btn) btn.onclick = alternarPopover;

    const btnClose = document.getElementById('cond-popover-close');
    if (btnClose) btnClose.onclick = fecharPopover;

    const btnClear = document.getElementById('cond-popover-clear');
    if (btnClear) {
      btnClear.onclick = () => {
        if (popoverTokenId) limparTodas(popoverTokenId);
      };
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        fecharPopover();
        esconderTooltip();
      }
    });
  }

  return {
    init,
    listarTodas,
    obter,
    sanitizarLista,
    obterDoToken,
    temCondicao,
    ehVisivelParaMim,
    podeAlterarCondicao,
    alternar,
    limparTodas,
    receberDoPeerNoHost,
    receberDoHost,
    abrirPopover,
    fecharPopover,
    alternarPopover,
    renderPopover,
    atualizarBotaoToken,
    mostrarTooltip,
    esconderTooltip,
    getPopoverTokenId: () => popoverTokenId
  };
})();
