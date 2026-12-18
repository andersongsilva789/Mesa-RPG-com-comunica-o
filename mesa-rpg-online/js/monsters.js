window.RPG = window.RPG || {};

window.RPG.monsters = (function () {
  const API_BASE = 'https://api.open5e.com/v2/creatures/';
  const CACHE_BUSCA = new Map();

  let abaAtual = 'buscar'; // 'buscar' | 'salvos'
  let termoBusca = '';
  let filtroNd = 'todos';
  let incluirSrd51 = false;
  let rolagemSecreta = false;
  let carregando = false;
  let erroBusca = '';
  let resultados = [];
  let jaBuscou = false;
  let feedbackMsg = '';

  const expandidos = new Set();
  const qtdPorMonstro = new Map();
  const grupoPorMonstro = new Map();

  const TAMANHOS = {
    tiny: { pt: 'Miúdo', escala: 1 },
    small: { pt: 'Pequeno', escala: 1 },
    medium: { pt: 'Médio', escala: 1 },
    large: { pt: 'Grande', escala: 2 },
    huge: { pt: 'Enorme', escala: 3 },
    gargantuan: { pt: 'Colossal', escala: 4 }
  };

  const TIPOS = {
    aberration: { pt: 'Aberração', cor: '#9333ea' },
    beast: { pt: 'Besta', cor: '#ca8a04' },
    celestial: { pt: 'Celestial', cor: '#eab308' },
    construct: { pt: 'Constructo', cor: '#475569' },
    dragon: { pt: 'Dragão', cor: '#dc2626' },
    elemental: { pt: 'Elemental', cor: '#0284c7' },
    fey: { pt: 'Fada', cor: '#db2777' },
    fiend: { pt: 'Corruptor', cor: '#991b1b' },
    giant: { pt: 'Gigante', cor: '#b45309' },
    humanoid: { pt: 'Humanoide', cor: '#ea580c' },
    monstrosity: { pt: 'Monstruosidade', cor: '#b91c1c' },
    ooze: { pt: 'Limo', cor: '#16a34a' },
    plant: { pt: 'Planta', cor: '#15803d' },
    undead: { pt: 'Morto-Vivo', cor: '#7c3aed' }
  };

  const FAIXAS_ND = {
    todos: null,
    '0-1': { min: 0, max: 1 },
    '2-4': { min: 2, max: 4 },
    '5-10': { min: 5, max: 10 },
    '11-16': { min: 11, max: 16 },
    '17+': { min: 17, max: 99 }
  };

  function textoDe(val, fallback = '') {
    if (val === null || val === undefined) return fallback;
    if (typeof val === 'string' || typeof val === 'number') return String(val);
    if (typeof val === 'object') return String(val.name || val.display_name || val.key || fallback);
    return fallback;
  }

  function parseNdDecimal(val) {
    if (typeof val === 'number' && !Number.isNaN(val)) return val;
    const s = String(val ?? '').trim();
    if (!s) return 0;
    if (s.includes('/')) {
      const [a, b] = s.split('/').map(Number);
      if (b) return a / b;
    }
    const n = Number(s);
    return Number.isNaN(n) ? 0 : n;
  }

  function formatarNd(dec) {
    if (dec === 0.125) return '1/8';
    if (dec === 0.25) return '1/4';
    if (dec === 0.5) return '1/2';
    return String(dec);
  }

  function formatarVelocidade(speed) {
    if (!speed) return '9m';
    if (typeof speed === 'string') return speed;
    if (typeof speed !== 'object') return '9m';

    const rotulos = { walk: '', fly: 'voo ', swim: 'natação ', climb: 'escalada ', burrow: 'escavação ' };
    const partes = [];
    Object.entries(speed).forEach(([k, v]) => {
      if (k === 'unit' || k === 'hover' || typeof v !== 'number' || v <= 0) return;
      const metros = Math.round(v * 0.3 * 10) / 10;
      const pref = rotulos[k] !== undefined ? rotulos[k] : `${k} `;
      partes.push(`${pref}${metros}m`);
    });
    if (speed.hover && partes.length) partes.push('(pairar)');
    return partes.length ? partes.join(', ') : '9m';
  }

  function lerAtributo(raw, chaveEn) {
    const scores = raw.ability_scores || raw.abilities || {};
    const v = scores[chaveEn] !== undefined ? scores[chaveEn] : raw[chaveEn];
    if (typeof v === 'object' && v !== null) return Number(v.score ?? v.value ?? 10) || 10;
    return Number(v ?? 10) || 10;
  }

  function extrairAcoes(rawActions) {
    if (!Array.isArray(rawActions)) return [];
    return rawActions.map((a) => {
      const nome = textoDe(a.name, 'Ação');
      const desc = textoDe(a.desc, '');
      let ataqueBonus = null;
      const danos = [];

      // 1. Campos estruturados da Open5e v2 (actions[].attacks ou campos diretos)
      if (typeof a.attack_bonus === 'number') ataqueBonus = a.attack_bonus;

      if (Array.isArray(a.attacks) && a.attacks.length) {
        a.attacks.forEach((atk) => {
          if (ataqueBonus === null && typeof atk.to_hit_mod === 'number') ataqueBonus = atk.to_hit_mod;
          if (ataqueBonus === null && typeof atk.attack_bonus === 'number') ataqueBonus = atk.attack_bonus;

          let formula = '';
          if (atk.damage_dice) {
            const b = Number(atk.damage_bonus || 0);
            formula = `${atk.damage_dice}${b > 0 ? '+' + b : b < 0 ? b : ''}`;
          } else if (atk.damage_die_count && atk.damage_die_type) {
            const die = String(atk.damage_die_type).replace(/^d/i, '');
            const b = Number(atk.damage_bonus || 0);
            formula = `${atk.damage_die_count}d${die}${b > 0 ? '+' + b : b < 0 ? b : ''}`;
          }
          if (formula) {
            const tipo = textoDe(atk.damage_type, '');
            danos.push({ formula: formula.replace(/\s+/g, ''), tipo });
          }
        });
      }

      if (!danos.length && a.damage_dice) {
        const b = Number(a.damage_bonus || 0);
        const formula = `${a.damage_dice}${b > 0 ? '+' + b : b < 0 ? b : ''}`.replace(/\s+/g, '');
        danos.push({ formula, tipo: textoDe(a.damage_type, '') });
      }

      // 2. Fallback por regex na descrição (compatível com SRD 2024 e SRD 5.1)
      if (ataqueBonus === null && desc) {
        const mAtq = desc.match(/(?:Attack Roll:\s*([+-]\d+)|([+-]\d+)\s+to\s+hit)/i);
        if (mAtq) ataqueBonus = parseInt(mAtq[1] || mAtq[2], 10);
      }

      if (!danos.length && desc) {
        const rxDano = /\((\d+d\d+(?:\s*[+-]\s*\d+)?)\)\s*([a-zA-Z]+)?\s*damage/gi;
        let m;
        while ((m = rxDano.exec(desc)) !== null) {
          danos.push({
            formula: m[1].replace(/\s+/g, ''),
            tipo: m[2] || ''
          });
        }
        // Fallback para expressões sem parênteses como "1d6 + 2 slashing damage"
        if (!danos.length) {
          const rxSimples = /(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+([a-zA-Z]+)\s+damage/gi;
          while ((m = rxSimples.exec(desc)) !== null) {
            danos.push({ formula: m[1].replace(/\s+/g, ''), tipo: m[2] || '' });
          }
        }
      }

      return { nome, desc, ataqueBonus, danos };
    });
  }

  function normalizarCriatura(raw) {
    const sizeKey = textoDe(raw.size, 'Medium').toLowerCase();
    const sizeInfo = TAMANHOS[sizeKey] || TAMANHOS.medium;

    const typeRaw = textoDe(raw.type, 'Monstrosity').toLowerCase().split(' ')[0];
    const typeInfo = TIPOS[typeRaw] || { pt: textoDe(raw.type, 'Criatura'), cor: '#ef4444' };

    const ndDecimal = parseNdDecimal(
      raw.challenge_rating_decimal !== undefined ? raw.challenge_rating_decimal : raw.challenge_rating
    );
    const ndTexto = raw.challenge_rating_text ? String(raw.challenge_rating_text) : formatarNd(ndDecimal);

    const atributos = {
      FOR: lerAtributo(raw, 'strength'),
      DES: lerAtributo(raw, 'dexterity'),
      CON: lerAtributo(raw, 'constitution'),
      INT: lerAtributo(raw, 'intelligence'),
      SAB: lerAtributo(raw, 'wisdom'),
      CAR: lerAtributo(raw, 'charisma')
    };

    const iniBonus = typeof raw.initiative_bonus === 'number'
      ? raw.initiative_bonus
      : typeof raw.initiative === 'number'
        ? raw.initiative
        : RPG.mod(atributos.DES);

    const docKey = (raw.document && raw.document.key) || raw.document__key || '';
    const fonteLabel = docKey.includes('2024')
      ? 'SRD 2024'
      : docKey
        ? docKey.toUpperCase()
        : textoDe(raw.document, 'Open5e');

    return {
      id: String(raw.key || raw.slug || raw.url || `${raw.name}_${docKey}`),
      nome: textoDe(raw.name, 'Monstro'),
      fonte: fonteLabel,
      docKey,
      ndDecimal,
      ndTexto,
      tamanhoPt: sizeInfo.pt,
      escala: sizeInfo.escala,
      tipoPt: typeInfo.pt,
      cor: typeInfo.cor,
      ca: Number(raw.armor_class ?? 10) || 10,
      caDesc: textoDe(raw.armor_detail, ''),
      pv: Number(raw.hit_points ?? 10) || 10,
      pvDados: textoDe(raw.hit_dice, ''),
      velocidade: formatarVelocidade(raw.speed),
      atributos,
      iniciativaBonus: iniBonus,
      acoes: extrairAcoes(raw.actions)
    };
  }

  function salvarNoCache(monstro) {
    const lista = RPG.state.monsterCache || [];
    const filtrada = lista.filter((m) => m.id !== monstro.id);
    filtrada.unshift(monstro);
    RPG.state.monsterCache = filtrada.slice(0, 40);
    RPG.saveLocal();
  }

  function ehFavorito(id) {
    return (RPG.state.monsterFavorites || []).some((m) => m.id === id);
  }

  function alternarFavorito(monstro) {
    const favs = RPG.state.monsterFavorites || [];
    if (ehFavorito(monstro.id)) {
      RPG.state.monsterFavorites = favs.filter((m) => m.id !== monstro.id);
    } else {
      RPG.state.monsterFavorites = [monstro, ...favs];
    }
    RPG.saveLocal();
    render();
  }

  function listarSalvos() {
    const favs = RPG.state.monsterFavorites || [];
    const cache = RPG.state.monsterCache || [];
    const vistos = new Set(favs.map((m) => m.id));
    const combinados = [...favs, ...cache.filter((m) => !vistos.has(m.id))];
    return filtrarLocalmente(combinados);
  }

  function filtrarLocalmente(lista) {
    const faixa = FAIXAS_ND[filtroNd];
    const q = termoBusca.trim().toLowerCase();
    return lista.filter((m) => {
      const okTxt = !q || m.nome.toLowerCase().includes(q) || m.tipoPt.toLowerCase().includes(q);
      const okNd = !faixa || (m.ndDecimal >= faixa.min && m.ndDecimal <= faixa.max);
      return okTxt && okNd;
    });
  }

  async function buscarNaApi() {
    const docs = incluirSrd51 ? 'srd-2024,srd-2014,wotc-srd' : 'srd-2024';
    const params = new URLSearchParams();
    params.set('document__key__in', docs);
    params.set('limit', '24');
    params.set('ordering', 'challenge_rating_decimal,name');

    if (termoBusca.trim()) params.set('search', termoBusca.trim());
    const faixa = FAIXAS_ND[filtroNd];
    if (faixa) {
      params.set('challenge_rating_decimal__gte', String(faixa.min));
      if (faixa.max < 99) params.set('challenge_rating_decimal__lte', String(faixa.max));
    }

    const url = `${API_BASE}?${params.toString()}`;
    if (CACHE_BUSCA.has(url)) {
      resultados = CACHE_BUSCA.get(url);
      erroBusca = '';
      jaBuscou = true;
      render();
      return;
    }

    carregando = true;
    erroBusca = '';
    jaBuscou = true;
    render();

    try {
      const resp = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const brutos = Array.isArray(data.results) ? data.results : [];
      const normalizados = brutos.map(normalizarCriatura);

      // Se ambos SRDs estiverem ativos, prioriza SRD 2024 em caso de nomes duplicados
      normalizados.sort((a, b) => {
        if (a.ndDecimal !== b.ndDecimal) return a.ndDecimal - b.ndDecimal;
        const pA = a.docKey.includes('2024') ? 0 : 1;
        const pB = b.docKey.includes('2024') ? 0 : 1;
        return pA - pB || a.nome.localeCompare(b.nome);
      });

      resultados = normalizados;
      CACHE_BUSCA.set(url, normalizados);
    } catch (err) {
      erroBusca = `Não foi possível consultar a Open5e (${err.message}). Você ainda pode usar seus monstros em Favoritos & Recentes.`;
      resultados = [];
    } finally {
      carregando = false;
      render();
    }
  }

  function gerarNomesInvocacao(nomeBase, qtd) {
    const existentes = [
      ...Object.values(RPG.state.tokens || {}).map((t) => t.nome || ''),
      ...(RPG.state.iniciativa || []).map((i) => i.nome || '')
    ];

    const escapado = nomeBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rxNum = new RegExp(`^${escapado}\\s+(\\d+)$`, 'i');
    let existeExato = false;
    let maiorNum = 0;

    existentes.forEach((n) => {
      if (n.toLowerCase() === nomeBase.toLowerCase()) existeExato = true;
      const m = n.match(rxNum);
      if (m) maiorNum = Math.max(maiorNum, parseInt(m[1], 10));
    });

    if (qtd === 1 && !existeExato && maiorNum === 0) return [nomeBase];

    const inicio = Math.max(maiorNum + 1, existeExato ? 2 : 1);
    const nomes = [];
    for (let i = 0; i < qtd; i++) nomes.push(`${nomeBase} ${inicio + i}`);
    return nomes;
  }

  async function invocarMonstro(monstro) {
    if (!RPG.state.souMestre) return;

    const qtd = Math.max(1, Math.min(10, Number(qtdPorMonstro.get(monstro.id)) || 1));
    const emGrupo = grupoPorMonstro.has(monstro.id) ? grupoPorMonstro.get(monstro.id) : true;
    const nomes = gerarNomesInvocacao(monstro.nome, qtd);

    salvarNoCache(monstro);

    // 1. Cria tokens no VTT com HP, cor e escala de tamanho
    const specs = nomes.map((nome) => ({
      nome,
      hp: monstro.pv,
      hpMax: monstro.pv,
      cor: monstro.cor,
      escala: monstro.escala
    }));
    const tokensCriados = (RPG.vtt && RPG.vtt.invocarTokens) ? RPG.vtt.invocarTokens(specs) : [];

    // 2. Rola iniciativa e adiciona no rastreador sincronizado
    const formulaIni = `1d20${RPG.fmtMod(monstro.iniciativaBonus)}`;
    const entradasIni = [];

    if (qtd > 1 && emGrupo) {
      const res = await RPG.enviarRolagem(`Iniciativa (${monstro.nome} x${qtd})`, formulaIni, rolagemSecreta, { pularFisica3D: true });
      const val = res ? res.total : 10 + monstro.iniciativaBonus;
      entradasIni.push({
        nome: `${monstro.nome} (${qtd}x)`,
        valor: val,
        tokenIds: tokensCriados.map((t) => t.id)
      });
    } else {
      for (let idx = 0; idx < nomes.length; idx++) {
        const nome = nomes[idx];
        const res = await RPG.enviarRolagem(`Iniciativa (${nome})`, formulaIni, rolagemSecreta, { pularFisica3D: true });
        const val = res ? res.total : 10 + monstro.iniciativaBonus;
        entradasIni.push({
          nome,
          valor: val,
          tokenId: tokensCriados[idx] ? tokensCriados[idx].id : ''
        });
      }
    }

    feedbackMsg = `${qtd}x ${monstro.nome} invocado(s) no Tabuleiro (${monstro.pv} PV, ${monstro.tamanhoPt}) e na Iniciativa!`;
    RPG.logSistema(`🐉 ${feedbackMsg}`);

    if (RPG.compendium && RPG.compendium.adicionarIniciativas) {
      RPG.compendium.adicionarIniciativas(entradasIni);
    } else if (RPG.compendium && RPG.compendium.adicionarIniciativa) {
      entradasIni.forEach((e) => RPG.compendium.adicionarIniciativa(e.nome, e.valor));
    } else {
      render();
    }
  }

  function renderCardMonstro(m) {
    const esc = RPG.esc;
    const aberto = expandidos.has(m.id);
    const fav = ehFavorito(m.id);
    const qtd = qtdPorMonstro.get(m.id) || 1;
    const emGrupo = grupoPorMonstro.has(m.id) ? grupoPorMonstro.get(m.id) : true;
    const escalaTxt = m.escala > 1 ? ` (${m.escala}x${m.escala})` : '';

    return `
      <article class="monster-card" style="border-left: 4px solid ${m.cor};">
        <div class="row between">
          <div style="display:flex;flex-direction:column;gap:3px;">
            <div class="row" style="gap:6px;">
              <strong>${esc(m.nome)}</strong>
              <span class="pill" style="background:${m.cor};">ND ${esc(m.ndTexto)}</span>
              <span class="pill">${esc(m.fonte)}</span>
            </div>
            <div class="meta-line">
              ${esc(m.tamanhoPt)}${escalaTxt} • ${esc(m.tipoPt)} •
              <strong>CA ${m.ca}</strong> • <strong>PV ${m.pv}</strong> •
              Ini <strong>${RPG.fmtMod(m.iniciativaBonus)}</strong>
            </div>
          </div>
          <div class="row">
            <button class="btn-sec" data-mon-fav="${esc(m.id)}" title="${fav ? 'Remover dos favoritos' : 'Salvar nos favoritos'}">${fav ? '⭐' : '☆'}</button>
            <button class="btn-sec" data-mon-toggle="${esc(m.id)}">${aberto ? '▲ Fechar' : '📖 Statblock'}</button>
          </div>
        </div>

        <div class="row between monster-invoke-bar">
          <div class="row">
            <label class="meta-line">Qtd:
              <input type="number" min="1" max="10" value="${qtd}" data-mon-qtd="${esc(m.id)}" style="width:54px;padding:4px 6px;">
            </label>
            <label class="chk" title="Usa uma única rolagem de iniciativa para todo o grupo quando Qtd > 1">
              <input type="checkbox" data-mon-grp="${esc(m.id)}" ${emGrupo ? 'checked' : ''}>
              Ini. em grupo
            </label>
          </div>
          <button class="btn-green" data-mon-spawn="${esc(m.id)}">🐉 Invocar Monstro</button>
        </div>

        ${aberto ? `
          <div class="monster-statblock">
            <div class="meta-line">
              <strong>Deslocamento:</strong> ${esc(m.velocidade)}
              ${m.pvDados ? ` • <strong>DV:</strong> ${esc(m.pvDados)}` : ''}
              ${m.caDesc ? ` • <strong>Armadura:</strong> ${esc(m.caDesc)}` : ''}
            </div>

            <div class="monster-attrs">
              ${Object.entries(m.atributos).map(([k, val]) => {
                const mod = RPG.fmtMod(RPG.mod(val));
                return `
                  <button class="monster-attr-btn" data-mon-attr="${esc(m.id)}" data-attr-k="${k}" title="Rolar teste de ${k} (${mod})">
                    <span class="meta-line">${k}</span>
                    <strong>${val} (${mod})</strong>
                  </button>`;
              }).join('')}
            </div>

            ${m.acoes.length ? `
              <div class="monster-actions">
                <strong style="font-size:0.82rem;">⚔️ Ações</strong>
                ${m.acoes.map((a, idx) => `
                  <div class="monster-action-item">
                    <div class="row between">
                      <strong>${esc(a.nome)}</strong>
                      <div class="row">
                        ${a.ataqueBonus !== null ? `<button class="btn-amber btn-xs" data-mon-atq="${esc(m.id)}" data-act-idx="${idx}">⚔️ Atq (${RPG.fmtMod(a.ataqueBonus)})</button>` : ''}
                        ${a.danos.map((d, dIdx) => `<button class="btn-red btn-xs" data-mon-dmg="${esc(m.id)}" data-act-idx="${idx}" data-dmg-idx="${dIdx}">💥 ${esc(d.formula)}</button>`).join('')}
                      </div>
                    </div>
                    ${a.desc ? `<div class="monster-action-desc">${esc(a.desc)}</div>` : ''}
                  </div>
                `).join('')}
              </div>` : '<div class="meta-line">Sem ações cadastradas na API para esta criatura.</div>'}
          </div>` : ''}
      </article>`;
  }

  function obterMonstroPorId(id) {
    return resultados.find((m) => m.id === id)
      || (RPG.state.monsterFavorites || []).find((m) => m.id === id)
      || (RPG.state.monsterCache || []).find((m) => m.id === id)
      || null;
  }

  function render() {
    const root = document.getElementById('gm-monsters-root');
    if (!root) return;

    if (!RPG.state.souMestre) {
      root.innerHTML = '';
      return;
    }

    const esc = RPG.esc;
    const salvos = listarSalvos();
    const totalSalvos = new Set([
      ...(RPG.state.monsterFavorites || []).map((m) => m.id),
      ...(RPG.state.monsterCache || []).map((m) => m.id)
    ]).size;
    const listaExibida = abaAtual === 'salvos' ? salvos : resultados;

    root.innerHTML = `
      <div class="card">
        <div class="row between">
          <strong>🐉 Bestiário Open5e v2 (SRD 2024)</strong>
          <div class="row">
            <label class="chk" title="Quando ativo, iniciativa e ataques de monstros aparecem apenas para o Mestre no chat">
              <input id="mon-secret" type="checkbox" ${rolagemSecreta ? 'checked' : ''}>
              🔒 Rolagem Secreta (só Mestre)
            </label>
            <button id="mon-tab-buscar" class="${abaAtual === 'buscar' ? 'btn-amber' : 'btn-sec'}">🔍 Buscar</button>
            <button id="mon-tab-salvos" class="${abaAtual === 'salvos' ? 'btn-amber' : 'btn-sec'}">⭐ Salvos (${totalSalvos})</button>
          </div>
        </div>

        <div class="row">
          <input id="mon-busca" class="flex1" value="${esc(termoBusca)}" placeholder="Nome em inglês (ex: Goblin, Owlbear, Dragon, Skeleton)...">
          <select id="mon-nd">
            <option value="todos" ${filtroNd === 'todos' ? 'selected' : ''}>Todos os ND</option>
            <option value="0-1" ${filtroNd === '0-1' ? 'selected' : ''}>ND 0 – 1</option>
            <option value="2-4" ${filtroNd === '2-4' ? 'selected' : ''}>ND 2 – 4</option>
            <option value="5-10" ${filtroNd === '5-10' ? 'selected' : ''}>ND 5 – 10</option>
            <option value="11-16" ${filtroNd === '11-16' ? 'selected' : ''}>ND 11 – 16</option>
            <option value="17+" ${filtroNd === '17+' ? 'selected' : ''}>ND 17+</option>
          </select>
          ${abaAtual === 'buscar' ? `
            <label class="chk" title="Inclui também monstros do SRD 5.1 (2014) além do SRD 2024">
              <input id="mon-srd51" type="checkbox" ${incluirSrd51 ? 'checked' : ''}>
              +SRD 5.1
            </label>
            <button id="mon-btn-buscar" class="btn-green" ${carregando ? 'disabled' : ''}>${carregando ? '⏳' : '🔍 Buscar'}</button>
          ` : ''}
        </div>

        ${feedbackMsg ? `
          <div class="row between monster-feedback">
            <span>✅ ${esc(feedbackMsg)}</span>
            <button id="mon-ir-vtt" class="btn-amber btn-xs">🗺️ Ir ao Tabuleiro</button>
          </div>` : ''}

        ${erroBusca && abaAtual === 'buscar' ? `<div class="monster-error">⚠️ ${esc(erroBusca)}</div>` : ''}

        <div id="mon-lista" class="grid-2">
          ${carregando
            ? '<div class="meta-line">⏳ Consultando API Open5e v2...</div>'
            : listaExibida.length
              ? listaExibida.map(renderCardMonstro).join('')
              : abaAtual === 'salvos'
                ? '<div class="meta-line">Nenhum monstro salvo ou recente corresponde aos filtros. Invocar ou favoritar um monstro salva automaticamente aqui para uso rápido/offline.</div>'
                : jaBuscou
                  ? '<div class="meta-line">Nenhum monstro encontrado. Tente outro termo em inglês (ex.: Goblin, Wolf, Ogre) ou marque "+SRD 5.1".</div>'
                  : `<div class="meta-line" style="grid-column:1/-1;">
                      Digite um monstro ou clique em um atalho rápido:
                      <div class="row" style="margin-top:6px;">
                        ${['Goblin', 'Skeleton', 'Wolf', 'Ogre', 'Owlbear', 'Dragon'].map((q) => `<button class="btn-sec btn-xs" data-mon-quick="${q}">${q}</button>`).join('')}
                      </div>
                    </div>`
          }
        </div>
      </div>
    `;

    // Bindings de controles globais
    document.getElementById('mon-secret').onchange = (e) => { rolagemSecreta = e.target.checked; };
    document.getElementById('mon-tab-buscar').onclick = () => { abaAtual = 'buscar'; render(); };
    document.getElementById('mon-tab-salvos').onclick = () => { abaAtual = 'salvos'; render(); };

    const inputBusca = document.getElementById('mon-busca');
    inputBusca.oninput = (e) => {
      termoBusca = e.target.value;
      if (abaAtual === 'salvos') renderListaSalvosApenas();
    };
    inputBusca.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && abaAtual === 'buscar') buscarNaApi();
    });

    document.getElementById('mon-nd').onchange = (e) => {
      filtroNd = e.target.value;
      if (abaAtual === 'buscar') buscarNaApi();
      else render();
    };

    const chk51 = document.getElementById('mon-srd51');
    if (chk51) {
      chk51.onchange = (e) => {
        incluirSrd51 = e.target.checked;
        if (jaBuscou) buscarNaApi();
      };
    }

    const btnBuscar = document.getElementById('mon-btn-buscar');
    if (btnBuscar) btnBuscar.onclick = () => buscarNaApi();

    const btnVtt = document.getElementById('mon-ir-vtt');
    if (btnVtt) {
      btnVtt.onclick = () => {
        const tabVtt = document.querySelector('.tab-btn[data-tab="vtt"]');
        if (tabVtt) tabVtt.click();
      };
    }

    bindCardEvents(root);
  }

  function renderListaSalvosApenas() {
    const listaEl = document.getElementById('mon-lista');
    if (!listaEl) return;
    const salvos = listarSalvos();
    listaEl.innerHTML = salvos.length
      ? salvos.map(renderCardMonstro).join('')
      : '<div class="meta-line">Nenhum monstro salvo corresponde aos filtros.</div>';
    bindCardEvents(listaEl);
  }

  function bindCardEvents(container) {
    container.querySelectorAll('[data-mon-quick]').forEach((btn) => {
      btn.onclick = () => {
        termoBusca = btn.dataset.monQuick;
        buscarNaApi();
      };
    });

    container.querySelectorAll('[data-mon-fav]').forEach((btn) => {
      btn.onclick = () => {
        const m = obterMonstroPorId(btn.dataset.monFav);
        if (m) alternarFavorito(m);
      };
    });

    container.querySelectorAll('[data-mon-toggle]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.monToggle;
        if (expandidos.has(id)) expandidos.delete(id);
        else expandidos.add(id);
        render();
      };
    });

    container.querySelectorAll('[data-mon-qtd]').forEach((inp) => {
      inp.onchange = () => {
        qtdPorMonstro.set(inp.dataset.monQtd, Math.max(1, Math.min(10, Number(inp.value) || 1)));
      };
    });

    container.querySelectorAll('[data-mon-grp]').forEach((chk) => {
      chk.onchange = () => {
        grupoPorMonstro.set(chk.dataset.monGrp, chk.checked);
      };
    });

    container.querySelectorAll('[data-mon-spawn]').forEach((btn) => {
      btn.onclick = () => {
        const m = obterMonstroPorId(btn.dataset.monSpawn);
        if (m) invocarMonstro(m);
      };
    });

    container.querySelectorAll('[data-mon-attr]').forEach((btn) => {
      btn.onclick = () => {
        const m = obterMonstroPorId(btn.dataset.monAttr);
        if (!m) return;
        const k = btn.dataset.attrK;
        const mod = RPG.fmtMod(RPG.mod(m.atributos[k]));
        RPG.enviarRolagem(`${m.nome} — Teste de ${k}`, `1d20${mod}`, rolagemSecreta);
      };
    });

    container.querySelectorAll('[data-mon-atq]').forEach((btn) => {
      btn.onclick = () => {
        const m = obterMonstroPorId(btn.dataset.monAtq);
        if (!m) return;
        const act = m.acoes[Number(btn.dataset.actIdx)];
        if (!act || act.ataqueBonus === null) return;
        RPG.enviarRolagem(`${m.nome} — ${act.nome} (Ataque)`, `1d20${RPG.fmtMod(act.ataqueBonus)}`, rolagemSecreta);
      };
    });

    container.querySelectorAll('[data-mon-dmg]').forEach((btn) => {
      btn.onclick = () => {
        const m = obterMonstroPorId(btn.dataset.monDmg);
        if (!m) return;
        const act = m.acoes[Number(btn.dataset.actIdx)];
        const d = act && act.danos[Number(btn.dataset.dmgIdx)];
        if (!d) return;
        const tipoTxt = d.tipo ? ` ${d.tipo}` : '';
        RPG.enviarRolagem(`${m.nome} — ${act.nome} (Dano${tipoTxt})`, d.formula, rolagemSecreta);
      };
    });
  }

  return { render, buscarNaApi, invocarMonstro };
})();
