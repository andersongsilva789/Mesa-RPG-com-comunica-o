window.RPG = window.RPG || {};

window.RPG.npcGen = (function () {
  let filtroArquetipo = 'qualquer';
  let npcAtual = null;
  let travas = {
    aparencia: false,
    mania: false,
    segredo: false
  };
  let feedbackTxt = '';

  function souMestre() {
    return !RPG.permissions || RPG.permissions.isGM();
  }

  function dados() {
    return (RPG.DATA && RPG.DATA.NPC_GEN) || null;
  }

  function pick(arr, evitar = null) {
    if (!Array.isArray(arr) || !arr.length) return '';
    if (arr.length === 1) return arr[0];
    let escolha = arr[Math.floor(Math.random() * arr.length)];
    let tentativas = 0;
    while (evitar !== null && escolha === evitar && tentativas < 6) {
      escolha = arr[Math.floor(Math.random() * arr.length)];
      tentativas++;
    }
    return escolha;
  }

  function randInt(min, max) {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    return Math.floor(Math.random() * (hi - lo + 1)) + lo;
  }

  function obterListaRacas() {
    const races = (RPG.DATA && RPG.DATA.RACES) || [];
    const nomes = races
      .filter((r) => r && r.id !== 'revenant' && r.nome)
      .map((r) => r.nome);
    if (nomes.length) return nomes;
    const d = dados();
    return (d && d.RACAS_FALLBACK) || ['Humano'];
  }

  function sortearNome() {
    const d = dados();
    if (!d || !d.NOMES) return 'Viajante Desconhecido';
    const grupos = [d.NOMES.masculinos || [], d.NOMES.femininos || [], d.NOMES.neutros || []];
    const pool = grupos.flat().filter(Boolean);
    const primeiro = pick(pool) || 'Aldric';
    const sobre = pick(d.SOBRENOMES || []);
    return sobre ? `${primeiro} ${sobre}` : primeiro;
  }

  function sortearSegredo(arqId, evitar = null) {
    const d = dados();
    if (!d || !d.SEGREDOS) return '';
    const especificos = d.SEGREDOS[arqId] || [];
    const gerais = d.SEGREDOS.geral || [];
    const combinado = [...especificos, ...especificos, ...gerais];
    return pick(combinado, evitar);
  }

  function gerarAvatarUrl(nome) {
    return `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(String(nome || 'NPC').trim())}`;
  }

  function gerar(arquetipoOverride = null) {
    if (!souMestre()) return null;
    const d = dados();
    if (!d || !Array.isArray(d.ARQUETIPOS) || !d.ARQUETIPOS.length) return null;

    const arqFiltro = arquetipoOverride || filtroArquetipo;
    const arq = arqFiltro === 'qualquer'
      ? pick(d.ARQUETIPOS)
      : (d.ARQUETIPOS.find((a) => a.id === arqFiltro) || pick(d.ARQUETIPOS));

    const nome = sortearNome();
    const raca = pick(obterListaRacas());
    const ocupacao = pick(arq.ocupacoes || [arq.nome]);
    const hp = randInt(arq.hpMin, arq.hpMax);
    const ca = randInt(arq.caMin, arq.caMax);
    const iniMod = randInt(arq.iniMin, arq.iniMax);
    const atqMod = randInt(arq.atqMin, arq.atqMax);

    const aparencia = (travas.aparencia && npcAtual && npcAtual.aparencia)
      ? npcAtual.aparencia
      : pick(d.APARENCIAS || []);
    const mania = (travas.mania && npcAtual && npcAtual.mania)
      ? npcAtual.mania
      : pick(d.MANIAS || []);
    const segredo = (travas.segredo && npcAtual && npcAtual.segredo)
      ? npcAtual.segredo
      : sortearSegredo(arq.id);

    npcAtual = {
      id: 'npc_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      nome,
      raca,
      arquetipoId: arq.id,
      arquetipoNome: arq.nome,
      ocupacao,
      cor: arq.cor || '#6366f1',
      tokenTipo: arq.tokenTipo === 'monster' ? 'monster' : 'npc',
      hp,
      ca,
      iniMod,
      atqMod,
      ataqueNome: arq.ataqueNome || 'Ataque básico',
      dano: arq.dano || '1d6',
      aparencia,
      mania,
      segredo,
      avatarUrl: gerarAvatarUrl(nome),
      criadoEm: Date.now()
    };

    feedbackTxt = '';
    render();
    return npcAtual;
  }

  function sortearCampo(campo) {
    if (!souMestre()) return false;
    if (!npcAtual) gerar();
    const d = dados();
    if (!npcAtual || !d) return false;

    if (campo === 'aparencia') {
      npcAtual.aparencia = pick(d.APARENCIAS || [], npcAtual.aparencia);
    } else if (campo === 'mania') {
      npcAtual.mania = pick(d.MANIAS || [], npcAtual.mania);
    } else if (campo === 'segredo') {
      npcAtual.segredo = sortearSegredo(npcAtual.arquetipoId, npcAtual.segredo);
    } else {
      return false;
    }

    render();
    return true;
  }

  function alternarTrava(campo) {
    if (!souMestre() || !Object.prototype.hasOwnProperty.call(travas, campo)) return;
    travas[campo] = !travas[campo];
    render();
  }

  function invocarToken(npcAlvo = npcAtual) {
    if (!souMestre() || !npcAlvo) return null;
    if (!RPG.vtt || !RPG.vtt.invocarTokens) return null;

    // PRIVACIDADE DO MESTRE: envia APENAS dados públicos do token para o mapa / P2P
    // (nunca envia segredo, mania, aparência ou lista de NPCs salvos!)
    const criados = RPG.vtt.invocarTokens([{
      nome: npcAlvo.nome,
      hp: Number(npcAlvo.hp) || 10,
      hpMax: Number(npcAlvo.hp) || 10,
      cor: npcAlvo.cor || '#6366f1',
      escala: 1,
      tipo: npcAlvo.tokenTipo === 'monster' ? 'monster' : 'npc',
      ownerPeerId: '',
      avatarUrl: npcAlvo.avatarUrl || ''
    }]);

    const tok = criados && criados[0] ? criados[0] : null;
    if (tok) {
      npcAlvo.ultimoTokenId = tok.id;
      feedbackTxt = `🎭 Token "${npcAlvo.nome}" (${npcAlvo.hp} PV, ${tok.tipo === 'monster' ? 'Monstro' : 'NPC'}) invocado no Tabuleiro VTT!`;
      RPG.logSistema(`🎭 NPC invocado no mapa: ${npcAlvo.nome} (${npcAlvo.hp} PV).`);
      render();
    }
    return tok;
  }

  function adicionarIniciativa(npcAlvo = npcAtual) {
    if (!souMestre() || !npcAlvo) return null;
    const mod = Number(npcAlvo.iniMod) || 0;
    const formula = `1d20${RPG.fmtMod(mod)}`;
    const res = RPG.rolarExpressao ? RPG.rolarExpressao(formula) : { total: 10 + mod, texto: formula };
    const total = res ? res.total : 10 + mod;

    let tokenId = npcAlvo.ultimoTokenId && RPG.state.tokens && RPG.state.tokens[npcAlvo.ultimoTokenId]
      ? npcAlvo.ultimoTokenId
      : '';
    if (!tokenId && RPG.state.tokens) {
      const alvoNorm = String(npcAlvo.nome || '').trim().toLowerCase();
      const match = Object.values(RPG.state.tokens).find((t) => String(t.nome || '').trim().toLowerCase() === alvoNorm);
      if (match) tokenId = match.id;
    }

    if (RPG.initiative && RPG.initiative.adicionarUm) {
      RPG.initiative.adicionarUm(npcAlvo.nome, total, { tokenId });
    } else if (RPG.compendium && RPG.compendium.adicionarIniciativa) {
      RPG.compendium.adicionarIniciativa(npcAlvo.nome, total);
    }

    feedbackTxt = `⚔️ ${npcAlvo.nome} entrou na Iniciativa com ${total} (${res.texto})!`;
    RPG.logSistema(`⚔️ Iniciativa do NPC ${npcAlvo.nome}: ${res.texto}`);
    render();
    return { total, res };
  }

  function salvarNpc(npcAlvo = npcAtual) {
    if (!souMestre() || !npcAlvo) return false;
    if (!Array.isArray(RPG.state.savedNpcs)) RPG.state.savedNpcs = [];

    const copia = JSON.parse(JSON.stringify(npcAlvo));
    const idx = RPG.state.savedNpcs.findIndex((n) => n.id === copia.id);
    if (idx >= 0) {
      RPG.state.savedNpcs[idx] = copia;
    } else {
      RPG.state.savedNpcs.unshift(copia);
    }
    RPG.saveLocal();
    feedbackTxt = `📌 "${copia.nome}" salvo em NPCs Salvos (privado do Mestre).`;
    render();
    return true;
  }

  function excluirSalvo(id) {
    if (!souMestre() || !id) return false;
    RPG.state.savedNpcs = (RPG.state.savedNpcs || []).filter((n) => n.id !== id);
    RPG.saveLocal();
    feedbackTxt = '🗑️ NPC removido da lista de NPCs Salvos.';
    render();
    return true;
  }

  function abrirSalvo(id) {
    if (!souMestre() || !id) return false;
    const alvo = (RPG.state.savedNpcs || []).find((n) => n.id === id);
    if (!alvo) return false;
    npcAtual = JSON.parse(JSON.stringify(alvo));
    feedbackTxt = `👁️ NPC "${alvo.nome}" carregado no gerador.`;
    render();
    return true;
  }

  function enviarAoCaderno(npcAlvo = npcAtual) {
    if (!souMestre() || !npcAlvo) return false;
    const bloco = [
      `=== NPC: ${npcAlvo.nome} (${npcAlvo.raca} • ${npcAlvo.ocupacao}) ===`,
      `Arquétipo: ${npcAlvo.arquetipoNome} | PV ${npcAlvo.hp} | CA ${npcAlvo.ca} | Ini ${RPG.fmtMod(npcAlvo.iniMod)} | Ataque ${RPG.fmtMod(npcAlvo.atqMod)} (${npcAlvo.ataqueNome}, ${npcAlvo.dano})`,
      `Aparência: ${npcAlvo.aparencia}`,
      `Jeito / Mania: ${npcAlvo.mania}`,
      `[SEGREDO DO MESTRE]: ${npcAlvo.segredo}`
    ].join('\n');

    const atual = String(RPG.state.gmNotes || '').trim();
    RPG.state.gmNotes = atual ? `${atual}\n\n${bloco}` : bloco;
    RPG.saveLocal();

    const ta = document.getElementById('gm-notes');
    if (ta) ta.value = RPG.state.gmNotes;
    feedbackTxt = `📓 "${npcAlvo.nome}" anotado no Caderno de Campanha!`;
    render();
    return true;
  }

  function render() {
    const root = document.getElementById('gm-npc-root');
    if (!root) return;

    if (!souMestre()) {
      root.innerHTML = '';
      return;
    }

    const d = dados();
    if (!d) return;
    const esc = RPG.esc;
    const salvos = Array.isArray(RPG.state.savedNpcs) ? RPG.state.savedNpcs : [];

    const optsArq = [
      `<option value="qualquer" ${filtroArquetipo === 'qualquer' ? 'selected' : ''}>Qualquer Arquétipo</option>`,
      ...(d.ARQUETIPOS || []).map((a) => `<option value="${esc(a.id)}" ${filtroArquetipo === a.id ? 'selected' : ''}>${esc(a.nome)}</option>`)
    ].join('');

    const cardAtualHtml = npcAtual ? `
      <div class="npc-gen-card" style="border-left:4px solid ${esc(npcAtual.cor)};">
        <div class="npc-gen-top">
          <div class="npc-avatar" data-inicial="${esc((npcAtual.nome || '?')[0].toUpperCase())}" style="background:${esc(npcAtual.cor)};">
            <img id="npc-avatar-img" src="${esc(npcAtual.avatarUrl)}" alt="${esc(npcAtual.nome)}" />
          </div>
          <div class="npc-head-info">
            <div class="row" style="gap:6px;">
              <strong id="npc-current-name" style="font-size:1rem;">${esc(npcAtual.nome)}</strong>
              <span class="pill" style="background:${esc(npcAtual.cor)};">${esc(npcAtual.arquetipoNome)}</span>
              <span class="pill">${esc(npcAtual.raca)}</span>
            </div>
            <div class="meta-line">💼 ${esc(npcAtual.ocupacao)} • Tipo no VTT: <strong>${npcAtual.tokenTipo === 'monster' ? 'Monstro' : 'NPC'}</strong></div>
            <div class="npc-stats-row">
              <span class="npc-stat-chip">❤️ PV <strong>${npcAtual.hp}</strong></span>
              <span class="npc-stat-chip">🛡️ CA <strong>${npcAtual.ca}</strong></span>
              <span class="npc-stat-chip">⚡ Ini <strong>${RPG.fmtMod(npcAtual.iniMod)}</strong></span>
              <span class="npc-stat-chip">⚔️ Atq <strong>${RPG.fmtMod(npcAtual.atqMod)}</strong> (${esc(npcAtual.ataqueNome)} • ${esc(npcAtual.dano)})</span>
            </div>
          </div>
        </div>

        <div class="npc-traits">
          <div class="npc-trait-row">
            <div class="flex1">
              <span class="npc-trait-label">👁️ Aparência:</span>
              <span id="npc-val-aparencia">${esc(npcAtual.aparencia)}</span>
            </div>
            <div class="row" style="gap:4px;flex-wrap:nowrap;">
              <button id="npc-lock-aparencia" type="button" class="${travas.aparencia ? 'btn-amber' : 'btn-sec'} btn-xs" title="${travas.aparencia ? 'Destravar aparência' : 'Travar aparência ao gerar novo NPC'}">${travas.aparencia ? '🔒' : '🔓'}</button>
              <button id="npc-reroll-aparencia" type="button" class="btn-sec btn-xs" title="Sortear apenas nova aparência">🎲</button>
            </div>
          </div>

          <div class="npc-trait-row">
            <div class="flex1">
              <span class="npc-trait-label">🗣️ Jeito / Mania:</span>
              <span id="npc-val-mania">${esc(npcAtual.mania)}</span>
            </div>
            <div class="row" style="gap:4px;flex-wrap:nowrap;">
              <button id="npc-lock-mania" type="button" class="${travas.mania ? 'btn-amber' : 'btn-sec'} btn-xs" title="${travas.mania ? 'Destravar mania' : 'Travar mania ao gerar novo NPC'}">${travas.mania ? '🔒' : '🔓'}</button>
              <button id="npc-reroll-mania" type="button" class="btn-sec btn-xs" title="Sortear apenas nova mania">🎲</button>
            </div>
          </div>

          <div class="npc-secret-box">
            <div class="row between">
              <span class="npc-secret-title">🔒 Segredo / Motivação (Privado do Mestre — nunca enviado via P2P)</span>
              <div class="row" style="gap:4px;flex-wrap:nowrap;">
                <button id="npc-lock-segredo" type="button" class="${travas.segredo ? 'btn-amber' : 'btn-sec'} btn-xs" title="${travas.segredo ? 'Destravar segredo' : 'Travar segredo ao gerar novo NPC'}">${travas.segredo ? '🔒' : '🔓'}</button>
                <button id="npc-reroll-segredo" type="button" class="btn-sec btn-xs" title="Sortear novo segredo">🎲</button>
              </div>
            </div>
            <div id="npc-val-segredo" class="npc-secret-text">${esc(npcAtual.segredo)}</div>
          </div>
        </div>

        <div class="row between npc-actions-bar">
          <div class="row">
            <button id="npc-btn-spawn" type="button" class="btn-green">➕ Invocar Token no VTT</button>
            <button id="npc-btn-init" type="button" class="btn-amber">⚔️ Adicionar à Iniciativa</button>
            <button id="npc-btn-save" type="button">📌 Salvar NPC</button>
            <button id="npc-btn-notebook" type="button" class="btn-sec" title="Copiar resumo + segredo para o Caderno de Campanha">📓 Enviar ao Caderno</button>
          </div>
        </div>
      </div>
    ` : '<div class="meta-line">Clique em <strong>"🎲 Gerar NPC"</strong> para criar um personagem instantâneo com nome, aparência, mania de interpretação, segredo privado do Mestre e ficha rápida de combate.</div>';

    const salvosHtml = salvos.length ? `
      <div class="npc-saved-section">
        <div class="row between">
          <strong style="font-size:0.84rem;">📌 NPCs Salvos (${salvos.length}) <span class="meta-line">• privado do Mestre</span></strong>
        </div>
        <div class="npc-saved-list">
          ${salvos.map((n) => `
            <div class="npc-saved-row" data-npc-saved="${esc(n.id)}">
              <div class="row" style="gap:8px;min-width:0;flex:1;">
                <span class="npc-mini-dot" style="background:${esc(n.cor || '#6366f1')};">${esc((n.nome || '?')[0].toUpperCase())}</span>
                <div style="min-width:0;flex:1;">
                  <div><strong>${esc(n.nome)}</strong> <span class="meta-line">• ${esc(n.raca)} • ${esc(n.ocupacao)}</span></div>
                  <div class="meta-line">❤️ ${n.hp} PV • 🛡️ CA ${n.ca} • ⚡ Ini ${RPG.fmtMod(n.iniMod)} • 🔒 ${esc(n.segredo).slice(0, 76)}${String(n.segredo || '').length > 76 ? '…' : ''}</div>
                </div>
              </div>
              <div class="row" style="gap:4px;flex-wrap:nowrap;">
                <button type="button" class="btn-sec btn-xs" data-npc-open="${esc(n.id)}" title="Abrir no card acima">👁️ Abrir</button>
                <button type="button" class="btn-green btn-xs" data-npc-spawn="${esc(n.id)}" title="Re-invocar token no VTT">➕ VTT</button>
                <button type="button" class="btn-amber btn-xs" data-npc-ini="${esc(n.id)}" title="Adicionar à Iniciativa">⚔️ Ini</button>
                <button type="button" class="btn-sec btn-xs" data-npc-note="${esc(n.id)}" title="Enviar ao Caderno">📓</button>
                <button type="button" class="btn-red btn-xs" data-npc-del="${esc(n.id)}" title="Excluir NPC salvo">🗑️</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    root.innerHTML = `
      <div class="card">
        <div class="row between">
          <div>
            <strong>🎭 Gerador de NPC Instantâneo (Somente Mestre • 100% Offline)</strong>
            <div class="meta-line" style="margin-top:2px;">Crie NPCs completos em 1 clique com mania de interpretação, segredo privado e invocação direta no VTT.</div>
          </div>
          <div class="row">
            <select id="gm-npc-arquetipo" title="Filtrar arquétipo do NPC">${optsArq}</select>
            <button id="gm-npc-gerar" type="button" class="btn-amber">🎲 Gerar NPC</button>
          </div>
        </div>

        ${feedbackTxt ? `<div id="gm-npc-feedback" class="monster-feedback">${esc(feedbackTxt)}</div>` : ''}
        ${cardAtualHtml}
        ${salvosHtml}
      </div>
    `;

    // Fallback silencioso para iniciais se DiceBear estiver offline
    const avatarImg = document.getElementById('npc-avatar-img');
    if (avatarImg) {
      avatarImg.onerror = () => {
        const box = avatarImg.parentElement;
        if (!box) return;
        const ini = box.dataset.inicial || '?';
        box.innerHTML = '';
        const sp = document.createElement('span');
        sp.textContent = ini;
        box.appendChild(sp);
      };
    }

    const selArq = document.getElementById('gm-npc-arquetipo');
    if (selArq) selArq.onchange = (e) => { filtroArquetipo = e.target.value; };

    const btnGerar = document.getElementById('gm-npc-gerar');
    if (btnGerar) btnGerar.onclick = () => gerar();

    if (npcAtual) {
      const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
      bind('npc-lock-aparencia', () => alternarTrava('aparencia'));
      bind('npc-reroll-aparencia', () => sortearCampo('aparencia'));
      bind('npc-lock-mania', () => alternarTrava('mania'));
      bind('npc-reroll-mania', () => sortearCampo('mania'));
      bind('npc-lock-segredo', () => alternarTrava('segredo'));
      bind('npc-reroll-segredo', () => sortearCampo('segredo'));
      bind('npc-btn-spawn', () => invocarToken(npcAtual));
      bind('npc-btn-init', () => adicionarIniciativa(npcAtual));
      bind('npc-btn-save', () => salvarNpc(npcAtual));
      bind('npc-btn-notebook', () => enviarAoCaderno(npcAtual));
    }

    root.querySelectorAll('[data-npc-open]').forEach((b) => {
      b.onclick = () => abrirSalvo(b.dataset.npcOpen);
    });
    root.querySelectorAll('[data-npc-spawn]').forEach((b) => {
      b.onclick = () => {
        const n = salvos.find((x) => x.id === b.dataset.npcSpawn);
        if (n) invocarToken(n);
      };
    });
    root.querySelectorAll('[data-npc-ini]').forEach((b) => {
      b.onclick = () => {
        const n = salvos.find((x) => x.id === b.dataset.npcIni);
        if (n) adicionarIniciativa(n);
      };
    });
    root.querySelectorAll('[data-npc-note]').forEach((b) => {
      b.onclick = () => {
        const n = salvos.find((x) => x.id === b.dataset.npcNote);
        if (n) enviarAoCaderno(n);
      };
    });
    root.querySelectorAll('[data-npc-del]').forEach((b) => {
      b.onclick = () => excluirSalvo(b.dataset.npcDel);
    });
  }

  return {
    render,
    gerar,
    sortearCampo,
    alternarTrava,
    invocarToken,
    adicionarIniciativa,
    salvarNpc,
    excluirSalvo,
    abrirSalvo,
    enviarAoCaderno,
    getNpcAtual: () => npcAtual,
    getTravas: () => Object.assign({}, travas)
  };
})();
