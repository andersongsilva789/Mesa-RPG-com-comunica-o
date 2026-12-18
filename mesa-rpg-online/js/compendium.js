window.RPG = window.RPG || {};

window.RPG.compendium = (function () {
  const PAGINA_TAM = 30;
  const ESCOLAS = [
    'Abjuração', 'Adivinhação', 'Conjuração', 'Encantamento',
    'Evocação', 'Ilusão', 'Necromancia', 'Transmutação'
  ];

  let subAba = 'magias'; // 'magias' | 'habilidades' | 'racas_classes'
  let subRacasClasses = 'racas'; // 'racas' | 'classes'

  // Filtros de Magias & Truques
  let filtroTexto = '';
  let filtroNivel = 'todos';
  let filtroClasse = 'todas';
  let filtroEscola = 'todas';
  let filtroConc = false;
  let filtroRitual = false;
  let limiteMagias = PAGINA_TAM;

  // Filtros de Habilidades de Classe
  let filtroFeatTexto = '';
  let filtroFeatClasse = 'todas';
  let filtroFeatNivel = 'todos';
  let limiteFeats = PAGINA_TAM;

  function normBusca(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function todasMagias() {
    return [...(RPG.DATA.SPELLS || []), ...(RPG.state.customSpells || [])];
  }

  function todasHabilidades() {
    return RPG.DATA.CLASS_FEATURES || [];
  }

  function estiloCardPorClasse(nomeClasse) {
    const alvo = normBusca(nomeClasse || 'Mago');
    const cls = (RPG.DATA.CLASSES || []).find((c) => {
      const nc = normBusca(c.nome);
      return nc === alvo || nc.includes(alvo) || alvo.includes(nc);
    });
    return {
      cor: (cls && cls.corCard) || '#334155',
      img: (cls && cls.cardImg) || ''
    };
  }

  function estiloCardParaMagia(magia) {
    const classeRef = filtroClasse !== 'todas'
      ? filtroClasse
      : ((magia.classes && magia.classes[0]) || 'Mago');
    return estiloCardPorClasse(classeRef);
  }

  function renderCompendium() {
    const root = document.getElementById('compendium-root');
    if (!root) return;

    root.innerHTML = `
      <div class="subtabs">
        <button class="${subAba === 'magias' ? 'btn-amber' : 'btn-sec'}" data-sub="magias">✨ Magias &amp; Truques (${todasMagias().length})</button>
        <button class="${subAba === 'habilidades' ? 'btn-amber' : 'btn-sec'}" data-sub="habilidades">⚡ Habilidades de Classe (${todasHabilidades().length})</button>
        <button class="${subAba === 'racas_classes' ? 'btn-amber' : 'btn-sec'}" data-sub="racas_classes">🧬 Raças &amp; Classes (${RPG.DATA.RACES.length} / ${RPG.DATA.CLASSES.length})</button>
      </div>
      <div id="comp-body" style="display:flex;flex-direction:column;gap:14px;"></div>
    `;

    root.querySelectorAll('[data-sub]').forEach((btn) => {
      btn.onclick = () => { subAba = btn.dataset.sub; renderCompendium(); };
    });

    const body = document.getElementById('comp-body');
    if (subAba === 'magias') renderMagias(body);
    else if (subAba === 'habilidades') renderHabilidades(body);
    else renderRacasEClasses(body);
  }

  function renderListaMagias(gridEl, footerEl) {
    const esc = RPG.esc;
    const q = normBusca(filtroTexto.trim());
    const escFiltro = normBusca(filtroEscola);

    const filtradas = todasMagias().filter((m) => {
      const okTxt = !q || normBusca(`${m.nome} ${m.nomeEn || ''} ${m.escola} ${m.fonte || ''} ${m.desc}`).includes(q);
      const okNv = filtroNivel === 'todos' || String(m.nivel) === filtroNivel;
      const okCls = filtroClasse === 'todas' || (m.classes || []).includes(filtroClasse);
      const okEsc = filtroEscola === 'todas' || normBusca(m.escola).includes(escFiltro);
      const okConc = !filtroConc || Boolean(m.concentracao || normBusca(m.duracao).includes('concentra'));
      const okRit = !filtroRitual || Boolean(m.ritual);
      return okTxt && okNv && okCls && okEsc && okConc && okRit;
    });

    const countEl = document.getElementById('spell-count');
    const visiveis = filtradas.slice(0, limiteMagias);
    if (countEl) {
      countEl.textContent = `Exibindo ${visiveis.length} de ${filtradas.length} magia(s)`;
    }

    if (!filtradas.length) {
      gridEl.innerHTML = '<div class="meta-line">Nenhuma magia encontrada para os filtros selecionados.</div>';
      if (footerEl) footerEl.innerHTML = '';
      return;
    }

    gridEl.innerHTML = visiveis.map((m) => {
      const st = estiloCardParaMagia(m);
      const isConc = Boolean(m.concentracao || normBusca(m.duracao).includes('concentra'));
      const isRit = Boolean(m.ritual);
      const subEn = m.nomeEn && m.nomeEn.toLowerCase() !== m.nome.toLowerCase()
        ? ` <span class="meta-line">(${esc(m.nomeEn)})</span>`
        : '';
      return `
        <article class="spell-card" style="border-color:${st.cor};">
          <div class="spell-card-bg" style="background-image:url('${st.img}'), linear-gradient(135deg, ${st.cor}, #111);"></div>
          <div class="spell-card-body">
            <div class="row between">
              <div><strong>${esc(m.nome)}</strong>${subEn}</div>
              <span class="pill" style="background:${st.cor}">${m.nivel === 0 ? 'Truque' : m.nivel + 'º Círculo'}</span>
            </div>
            <div class="row" style="gap:4px;">
              <span class="meta-line">${esc(m.escola)} • ${esc(m.fonte || '')}</span>
              ${isConc ? '<span class="pill" style="background:rgba(217,119,6,0.35);">🧠 Conc.</span>' : ''}
              ${isRit ? '<span class="pill" style="background:rgba(56,189,248,0.28);">🕯️ Ritual</span>' : ''}
            </div>
            <div class="spell-meta">
              <span>⏱️ ${esc(m.tempo)}</span><span>🎯 ${esc(m.alcance)}</span>
              <span>🧪 ${esc(m.componentes)}</span><span>⏳ ${esc(m.duracao)}</span>
            </div>
            <div class="spell-desc">${esc(m.desc)}</div>
            <div class="row between">
              <span class="meta-line">${esc((m.classes || []).join(', '))}</span>
              <button class="btn-amber btn-xs" data-cast="${esc(m.id)}">💬 Enviar ao Chat</button>
            </div>
          </div>
        </article>`;
    }).join('');

    gridEl.querySelectorAll('[data-cast]').forEach((btn) => {
      btn.onclick = () => {
        const m = todasMagias().find((x) => x.id === btn.dataset.cast);
        if (!m) return;
        const resumo = `${m.nome} (${m.nivel === 0 ? 'Truque' : m.nivel + 'º Círculo'}, ${m.alcance}) — ${m.desc}`;
        if (RPG.permissions && !RPG.permissions.isGM() && RPG.state.battleMode) {
          RPG.permissions.solicitarAcao({
            actionType: 'Magia',
            description: resumo.slice(0, 320)
          });
          return;
        }
        const pacote = {
          tipo: 'magia',
          autor: RPG.getNome(),
          texto: `conjurou ${resumo}`
        };
        RPG.mostrarNoChat(pacote);
        RPG.net.enviarParaTodos(pacote);
      };
    });

    if (footerEl) {
      const restantes = filtradas.length - visiveis.length;
      footerEl.innerHTML = restantes > 0
        ? `<button id="btn-more-spells" class="btn-sec">➕ Carregar mais (+${Math.min(PAGINA_TAM, restantes)} de ${restantes} restantes)</button>`
        : '';
      const btnMore = document.getElementById('btn-more-spells');
      if (btnMore) {
        btnMore.onclick = () => {
          limiteMagias += PAGINA_TAM;
          renderListaMagias(gridEl, footerEl);
        };
      }
    }
  }

  function renderMagias(body) {
    const todasClasses = (RPG.DATA.CLASSES || []).map((c) => c.nome);

    body.innerHTML = `
      <div class="card">
        <div class="row">
          <input id="f-txt" class="flex1" value="${RPG.esc(filtroTexto)}" placeholder="Buscar magia em PT-BR ou inglês (ex: Bola de Fogo, Fireball, Eldritch)...">
          <select id="f-cls">
            <option value="todas">Todas as Classes</option>
            ${todasClasses.map((c) => `<option value="${RPG.esc(c)}" ${filtroClasse === c ? 'selected' : ''}>${RPG.esc(c)}</option>`).join('')}
          </select>
          <select id="f-nv">
            <option value="todos">Todos os Círculos</option>
            <option value="0" ${filtroNivel === '0' ? 'selected' : ''}>Truque (0º)</option>
            ${[1,2,3,4,5,6,7,8,9].map((n) => `<option value="${n}" ${filtroNivel === String(n) ? 'selected' : ''}>${n}º Círculo</option>`).join('')}
          </select>
          <select id="f-esc">
            <option value="todas">Todas as Escolas</option>
            ${ESCOLAS.map((e) => `<option value="${e}" ${filtroEscola === e ? 'selected' : ''}>${e}</option>`).join('')}
          </select>
        </div>
        <div class="row between">
          <div class="row">
            <label class="chk"><input id="f-conc" type="checkbox" ${filtroConc ? 'checked' : ''}> 🧠 Concentração</label>
            <label class="chk"><input id="f-rit" type="checkbox" ${filtroRitual ? 'checked' : ''}> 🕯️ Ritual</label>
            <span id="spell-count" class="meta-line" style="margin-left:8px;"></span>
          </div>
          <div>
            <button id="btn-import-spells" class="btn-sec btn-xs">📥 Importar JSON</button>
            <input id="input-import-spells" type="file" accept=".json" hidden />
          </div>
        </div>
      </div>
      <div id="spell-grid" class="grid-3"></div>
      <div id="spell-footer" class="comp-load-more"></div>
    `;

    const gridEl = document.getElementById('spell-grid');
    const footerEl = document.getElementById('spell-footer');
    renderListaMagias(gridEl, footerEl);

    const atualizar = () => { limiteMagias = PAGINA_TAM; renderListaMagias(gridEl, footerEl); };
    document.getElementById('f-txt').oninput = (e) => { filtroTexto = e.target.value; atualizar(); };
    document.getElementById('f-cls').onchange = (e) => { filtroClasse = e.target.value; atualizar(); };
    document.getElementById('f-nv').onchange = (e) => { filtroNivel = e.target.value; atualizar(); };
    document.getElementById('f-esc').onchange = (e) => { filtroEscola = e.target.value; atualizar(); };
    document.getElementById('f-conc').onchange = (e) => { filtroConc = e.target.checked; atualizar(); };
    document.getElementById('f-rit').onchange = (e) => { filtroRitual = e.target.checked; atualizar(); };

    document.getElementById('btn-import-spells').onclick = () => document.getElementById('input-import-spells').click();
    document.getElementById('input-import-spells').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const arr = JSON.parse(r.result);
          if (Array.isArray(arr)) {
            RPG.state.customSpells.push(...arr);
            RPG.saveLocal();
            renderCompendium();
            RPG.logSistema(`${arr.length} magias importadas ao Compêndio!`);
          }
        } catch (err) { alert('JSON de magias inválido.'); }
      };
      r.readAsText(f);
      e.target.value = '';
    };
  }

  function renderListaHabilidades(gridEl, footerEl) {
    const esc = RPG.esc;
    const q = normBusca(filtroFeatTexto.trim());

    const filtradas = todasHabilidades().filter((h) => {
      const okTxt = !q || normBusca(`${h.nome} ${h.nomeEn || ''} ${h.classeNome} ${h.subclasse || ''} ${h.desc}`).includes(q);
      const okCls = filtroFeatClasse === 'todas' || h.classeNome === filtroFeatClasse;
      const okNv = filtroFeatNivel === 'todos' || String(h.nivel) === filtroFeatNivel;
      return okTxt && okCls && okNv;
    });

    const countEl = document.getElementById('feat-count');
    const visiveis = filtradas.slice(0, limiteFeats);
    if (countEl) {
      countEl.textContent = `Exibindo ${visiveis.length} de ${filtradas.length} habilidade(s)`;
    }

    if (!filtradas.length) {
      gridEl.innerHTML = '<div class="meta-line">Nenhuma habilidade encontrada para os filtros selecionados.</div>';
      if (footerEl) footerEl.innerHTML = '';
      return;
    }

    gridEl.innerHTML = visiveis.map((h) => {
      const st = estiloCardPorClasse(h.classeNome);
      return `
        <article class="spell-card" style="border-color:${st.cor};">
          <div class="spell-card-bg" style="background-image:url('${st.img}'), linear-gradient(135deg, ${st.cor}, #111);"></div>
          <div class="spell-card-body">
            <div class="row between">
              <strong>${esc(h.nome)}</strong>
              <span class="pill" style="background:${st.cor}">Nv. ${h.nivel}</span>
            </div>
            <div class="row" style="gap:4px;">
              <span class="pill">${esc(h.classeNome)}</span>
              ${h.subclasse ? `<span class="pill" style="background:rgba(168,85,247,0.3);">${esc(h.subclasse)}</span>` : ''}
              <span class="meta-line">${esc(h.tipoAcao || 'Característica')}</span>
            </div>
            <div class="spell-desc">${esc(h.desc)}</div>
            <div class="row between">
              <span class="meta-line">${esc(h.fonte || '')}</span>
              <button class="btn-amber btn-xs" data-feat-chat="${esc(h.id)}">💬 Enviar ao Chat</button>
            </div>
          </div>
        </article>`;
    }).join('');

    gridEl.querySelectorAll('[data-feat-chat]').forEach((btn) => {
      btn.onclick = () => {
        const h = todasHabilidades().find((x) => x.id === btn.dataset.featChat);
        if (!h) return;
        const resumo = `${h.nome} (${h.classeNome} Nv.${h.nivel}${h.subclasse ? ' • ' + h.subclasse : ''}) — ${h.desc}`;
        if (RPG.permissions && !RPG.permissions.isGM() && RPG.state.battleMode) {
          RPG.permissions.solicitarAcao({
            actionType: 'Habilidade',
            description: resumo.slice(0, 320)
          });
          return;
        }
        const pacote = {
          tipo: 'magia',
          autor: RPG.getNome(),
          texto: `usou habilidade ${resumo}`
        };
        RPG.mostrarNoChat(pacote);
        RPG.net.enviarParaTodos(pacote);
      };
    });

    if (footerEl) {
      const restantes = filtradas.length - visiveis.length;
      footerEl.innerHTML = restantes > 0
        ? `<button id="btn-more-feats" class="btn-sec">➕ Carregar mais (+${Math.min(PAGINA_TAM, restantes)} de ${restantes} restantes)</button>`
        : '';
      const btnMore = document.getElementById('btn-more-feats');
      if (btnMore) {
        btnMore.onclick = () => {
          limiteFeats += PAGINA_TAM;
          renderListaHabilidades(gridEl, footerEl);
        };
      }
    }
  }

  function renderHabilidades(body) {
    const todasClasses = (RPG.DATA.CLASSES || []).map((c) => c.nome);
    body.innerHTML = `
      <div class="card">
        <div class="row">
          <input id="fh-txt" class="flex1" value="${RPG.esc(filtroFeatTexto)}" placeholder="Buscar habilidade (ex: Rage, Action Surge, Sneak Attack, Golpe Preciso)...">
          <select id="fh-cls">
            <option value="todas">Todas as Classes (${todasClasses.length})</option>
            ${todasClasses.map((c) => `<option value="${RPG.esc(c)}" ${filtroFeatClasse === c ? 'selected' : ''}>${RPG.esc(c)}</option>`).join('')}
          </select>
          <select id="fh-nv">
            <option value="todos">Todos os Níveis (1–20)</option>
            ${Array.from({ length: 20 }, (_, i) => i + 1).map((n) => `<option value="${n}" ${filtroFeatNivel === String(n) ? 'selected' : ''}>Nível ${n}</option>`).join('')}
          </select>
        </div>
        <div id="feat-count" class="meta-line"></div>
      </div>
      <div id="feat-grid" class="grid-3"></div>
      <div id="feat-footer" class="comp-load-more"></div>
    `;

    const gridEl = document.getElementById('feat-grid');
    const footerEl = document.getElementById('feat-footer');
    renderListaHabilidades(gridEl, footerEl);

    const atualizar = () => { limiteFeats = PAGINA_TAM; renderListaHabilidades(gridEl, footerEl); };
    document.getElementById('fh-txt').oninput = (e) => { filtroFeatTexto = e.target.value; atualizar(); };
    document.getElementById('fh-cls').onchange = (e) => { filtroFeatClasse = e.target.value; atualizar(); };
    document.getElementById('fh-nv').onchange = (e) => { filtroFeatNivel = e.target.value; atualizar(); };
  }

  function renderRacasEClasses(body) {
    body.innerHTML = `
      <div class="row">
        <button id="btn-rc-racas" class="${subRacasClasses === 'racas' ? 'btn-amber' : 'btn-sec'}">🧬 Raças &amp; Espécies (${RPG.DATA.RACES.length})</button>
        <button id="btn-rc-classes" class="${subRacasClasses === 'classes' ? 'btn-amber' : 'btn-sec'}">⚔️ Classes &amp; Homebrews (${RPG.DATA.CLASSES.length})</button>
      </div>
      <div id="rc-body"></div>
    `;
    document.getElementById('btn-rc-racas').onclick = () => { subRacasClasses = 'racas'; renderRacasEClasses(body); };
    document.getElementById('btn-rc-classes').onclick = () => { subRacasClasses = 'classes'; renderRacasEClasses(body); };
    const rcBody = document.getElementById('rc-body');
    if (subRacasClasses === 'racas') renderRacas(rcBody);
    else renderClasses(rcBody);
  }

  function renderRacas(body) {
    const esc = RPG.esc;
    body.innerHTML = `<div class="grid-2">
      ${RPG.DATA.RACES.map((r) => `
        <div class="card">
          <div class="row between"><strong>${esc(r.nome)}</strong><span class="pill">${esc(r.deslocamento)} • ${esc(r.tamanho)}</span></div>
          <div class="meta-line">${esc(r.fonte)} • Visão no Escuro: ${esc(r.visaoEscuro)}</div>
          <div style="font-size:0.84rem;"><strong>Atributos:</strong> ${esc(r.bonus)}</div>
          <ul style="margin:4px 0;padding-left:18px;font-size:0.83rem;">
            ${r.tracos.map((t) => `<li>${esc(t)}</li>`).join('')}
          </ul>
          ${r.subracas.length ? `
            <div style="font-size:0.82rem;border-top:1px solid var(--border);padding-top:6px;">
              <strong>Sub-raças / Variações:</strong>
              ${r.subracas.map((sr) => `<div style="margin-top:4px;">• <b>${esc(sr.nome)}:</b> ${esc(sr.desc)}</div>`).join('')}
            </div>` : ''}
        </div>
      `).join('')}
    </div>`;
  }

  function renderClasses(body) {
    const esc = RPG.esc;
    body.innerHTML = `<div class="grid-2">
      ${RPG.DATA.CLASSES.map((c) => `
        <div class="card" style="border-top:4px solid ${c.corCard};">
          <div class="row between"><strong>${esc(c.nome)}</strong><span class="pill" style="background:${c.corCard}">DV ${esc(c.dadoVida)}</span></div>
          <div class="meta-line">${esc(c.fonte)}</div>
          <div style="font-size:0.82rem;">
            <b>Resistências:</b> ${esc(c.resistencias.join(', '))} • <b>Armaduras:</b> ${esc(c.armaduras)}<br>
            <b>Armas:</b> ${esc(c.armas)}
          </div>
          <div style="font-size:0.82rem;">
            ${c.caracteristicas.map((f) => `<div style="margin-top:3px;">• <b>Nv.${f.nivel} ${esc(f.nome)}:</b> ${esc(f.desc)}</div>`).join('')}
          </div>
          <div style="font-size:0.82rem;border-top:1px solid var(--border);padding-top:6px;">
            <strong>Arquétipos / Subclasses:</strong>
            ${c.subclasses.map((sc) => `<div style="margin-top:3px;">✦ <b>${esc(sc.nome)}:</b> ${esc(sc.desc)}</div>`).join('')}
          </div>
        </div>
      `).join('')}
    </div>`;
  }

  // ===== ESCUDO DO MESTRE (GUIA DO MESTRE + INICIATIVA) =====
  function adicionarIniciativas(lista) {
    if (RPG.initiative && RPG.initiative.adicionar) {
      RPG.initiative.adicionar(lista);
      return;
    }
    if (!Array.isArray(lista) || !lista.length) return;
    if (RPG.permissions && !RPG.permissions.isGM()) return;
    lista.forEach((item, idx) => {
      RPG.state.iniciativa.push({
        id: 'ini_' + Date.now() + '_' + idx + '_' + Math.random(),
        nome: item.nome,
        valor: Number(item.valor),
        ativo: false
      });
    });
    RPG.state.iniciativa.sort((a, b) => b.valor - a.valor);
    if (!RPG.state.iniciativa.some((i) => i.ativo) && RPG.state.iniciativa.length) RPG.state.iniciativa[0].ativo = true;
    if (RPG.net) RPG.net.enviarParaTodos({ tipo: 'INITIATIVE_SYNC', iniciativa: RPG.state.iniciativa, rodada: RPG.state.iniciativaRodada || 1 });
    renderGM();
  }

  function adicionarIniciativa(nome, valor, extra = {}) {
    adicionarIniciativas([Object.assign({ nome, valor }, extra || {})]);
  }

  function sortearFaixa(lista, lados) {
    const r = Math.floor(Math.random() * lados) + 1;
    const item = lista.find((a) => r >= a.min && r <= a.max);
    return { r, texto: item ? item.texto : '' };
  }

  function renderGM() {
    const root = document.getElementById('gm-root');
    if (!root) return;
    const ini = RPG.state.iniciativa || [];
    const rodada = RPG.initiative ? RPG.initiative.obterRodada() : (RPG.state.iniciativaRodada || 1);
    const esc = RPG.esc;
    const souMestre = !RPG.permissions || RPG.permissions.isGM();

    root.innerHTML = `
      <div class="grid-2">
        <!-- Rastreador de Iniciativa Sincronizado -->
        <div class="card">
          <div class="row between">
            <div class="row" style="gap:6px;">
              <strong>⚔️ Rastreador de Iniciativa (P2P)</strong>
              ${ini.length ? `<span class="ini-round-pill">Rodada ${rodada}</span>` : ''}
            </div>
            <div class="row${souMestre ? '' : ' hidden'}">
              <button id="gm-prev-turn" class="btn-sec btn-xs" title="Turno anterior">⏮</button>
              <button id="gm-next-turn" class="btn-amber btn-xs">▶ Próximo</button>
              <button id="gm-clear-ini" class="btn-red btn-xs" title="Zerar iniciativa">🗑️</button>
            </div>
          </div>
          <div class="row${souMestre ? '' : ' hidden'}">
            <input id="gm-ini-nome" class="flex1" placeholder="Personagem ou Monstro">
            <input id="gm-ini-val" type="number" style="width:72px" placeholder="Valor">
            <button id="gm-add-ini" class="btn-green">➕</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${ini.length ? ini.map((c, idx) => `
              <div class="row between" style="padding:7px 10px;border-radius:6px;background:${c.ativo ? '#3b2f1e' : 'var(--bg-input)'};border:1px solid ${c.ativo ? 'var(--gold)' : 'var(--border)'};">
                <div class="row" style="gap:6px;">
                  <span>${c.ativo ? '👉 ' : ''}</span>
                  ${souMestre
                    ? `<input type="number" class="gm-ini-val-input" data-edit-ini="${esc(c.id)}" value="${c.valor}" title="Editar valor de iniciativa" />`
                    : `<strong>${c.valor}</strong>`}
                  <span>— ${esc(c.nome)}</span>
                </div>
                ${souMestre ? `<button class="btn-sec btn-xs" data-del-ini="${esc(c.id)}" title="Remover da iniciativa">✖</button>` : ''}
              </div>
            `).join('') : '<div class="meta-line">Nenhum combatente na ordem. Dica: clique em "⚡ Iniciativa" na Ficha 2024 ou adicione acima (Iniciativa Passiva = 10 + DES).</div>'}
          </div>
        </div>

        <!-- Geradores do Guia do Mestre -->
        <div class="card">
          <strong>🎲 Geradores do Guia do Mestre</strong>
          <div class="row">
            <button id="gen-loja" class="btn-amber">🏪 Loja (d20)</button>
            <button id="gen-armazem" class="btn-amber">📦 Armazém (d20)</button>
            <button id="gen-masmorra" class="btn-amber">🏰 Sala Inicial (d10)</button>
            <button id="gen-armadilha" class="btn-amber">☠️ Câmara Armadilha (d20)</button>
            <button id="gen-covil" class="btn-amber">🐉 Câmara Covil (d20)</button>
          </div>
          <div class="row" style="margin-top:6px;">
            <select id="tel-fam" class="flex1">
              ${Object.keys(RPG.DATA.GM_TABLES.teleporte).map((k) => `<option value="${k}">${k}</option>`).join('')}
            </select>
            <button id="gen-teleporte" class="btn-sec">🌀 Teleporte (d100)</button>
          </div>
          <div id="gm-gen-out" class="msg sistema" style="background:var(--bg-input);padding:10px;border-radius:8px;min-height:68px;">
            Clique em um gerador acima para rolar nas tabelas do Guia do Mestre.
          </div>
        </div>
      </div>

      <!-- Gerador de NPC Instantâneo (somente Mestre) -->
      <div id="gm-npc-root"></div>

      <!-- Controle de Nível da Mesa (somente Mestre) -->
      <div id="gm-level-root"></div>

      <!-- Backup & Restauração da Campanha (somente Mestre) -->
      <div id="gm-backup-root"></div>

      <!-- Bestiário Open5e v2 (somente Mestre) -->
      <div id="gm-monsters-root"></div>

      <!-- Caderno de Campanha -->
      <div class="card">
        <strong>📓 Caderno de Campanha (Cidade Sede, PdMs, Facções/Renome e Registro de Sessões)</strong>
        <textarea id="gm-notes" rows="9" placeholder="Anote aqui sua Cidade Sede, PdMs importantes, pontos de Renome das facções e o resumo de cada sessão...">${esc(RPG.state.gmNotes)}</textarea>
      </div>
    `;

    document.getElementById('gm-add-ini').onclick = () => {
      const n = document.getElementById('gm-ini-nome').value.trim();
      const v = document.getElementById('gm-ini-val').value;
      if (!n) return;
      adicionarIniciativa(n, v === '' ? Math.floor(Math.random() * 20) + 1 : Number(v));
    };
    const btnPrev = document.getElementById('gm-prev-turn');
    if (btnPrev) {
      btnPrev.onclick = () => {
        if (RPG.initiative) RPG.initiative.turnoAnterior();
      };
    }
    document.getElementById('gm-next-turn').onclick = () => {
      if (RPG.initiative) RPG.initiative.proximoTurno();
    };
    document.getElementById('gm-clear-ini').onclick = () => {
      if (RPG.initiative) RPG.initiative.zerar();
    };
    root.querySelectorAll('[data-edit-ini]').forEach((inp) => {
      inp.onchange = () => {
        if (RPG.initiative) RPG.initiative.editarValor(inp.dataset.editIni, Number(inp.value));
      };
    });
    root.querySelectorAll('[data-del-ini]').forEach((b) => {
      b.onclick = () => {
        if (RPG.initiative) RPG.initiative.remover(b.dataset.delIni);
      };
    });

    const out = document.getElementById('gm-gen-out');
    document.getElementById('gen-loja').onclick = () => {
      const r = Math.floor(Math.random() * 20) + 1;
      out.textContent = `🏪 Loja (1d20 = ${r}): ${RPG.DATA.GM_TABLES.lojas[r - 1]}`;
    };
    document.getElementById('gen-armazem').onclick = () => {
      const { r, texto } = sortearFaixa(RPG.DATA.GM_TABLES.armazens, 20);
      out.textContent = `📦 Armazém (1d20 = ${r}): ${texto}`;
    };
    document.getElementById('gen-masmorra').onclick = () => {
      const r = Math.floor(Math.random() * 10) + 1;
      out.textContent = `🏰 Área Inicial da Masmorra (1d10 = ${r}): ${RPG.DATA.GM_TABLES.masmorraInicial[r - 1]}`;
    };
    document.getElementById('gen-armadilha').onclick = () => {
      const { r, texto } = sortearFaixa(RPG.DATA.GM_TABLES.camaraArmadilhaMortal, 20);
      out.textContent = `☠️ Masmorra Armadilha Mortal (1d20 = ${r}): ${texto}`;
    };
    document.getElementById('gen-covil').onclick = () => {
      const { r, texto } = sortearFaixa(RPG.DATA.GM_TABLES.camaraCovil, 20);
      out.textContent = `🐉 Masmorra Covil (1d20 = ${r}): ${texto}`;
    };
    document.getElementById('gen-teleporte').onclick = () => {
      const fam = document.getElementById('tel-fam').value;
      const regra = RPG.DATA.GM_TABLES.teleporte[fam];
      const r = Math.floor(Math.random() * 100) + 1;
      let res = '✅ NO ALVO! Chegam exatamente onde planejaram.';
      if (r <= regra.azar) res = '💥 AZAR! Todos sofrem 3d10 de dano de Energia e o Mestre rola novamente.';
      else if (r <= regra.similar) res = '🔄 ÁREA SIMILAR! Surgem em um local visual ou tematicamente parecido.';
      else if (r <= regra.fora) {
        const d1 = Math.floor(Math.random() * 10) + 1, d2 = Math.floor(Math.random() * 10) + 1;
        const dirs = ['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'];
        const dir = dirs[Math.floor(Math.random() * 8)];
        res = `🧭 FORA DO ALVO! Desvio de ${d1 * d2}% da distância na direção ${dir}.`;
      }
      out.textContent = `🌀 Teleporte [${fam}] (1d100 = ${r}): ${res}`;
    };

    document.getElementById('gm-notes').oninput = (e) => {
      RPG.state.gmNotes = e.target.value;
      RPG.saveLocal();
    };

    if (RPG.npcGen) RPG.npcGen.render();
    if (RPG.levelup) RPG.levelup.renderPainelMestre();
    if (RPG.backup) RPG.backup.renderPainelMestre();
    if (RPG.monsters) RPG.monsters.render();
  }

  return { renderCompendium, renderGM, adicionarIniciativa, adicionarIniciativas };
})();
