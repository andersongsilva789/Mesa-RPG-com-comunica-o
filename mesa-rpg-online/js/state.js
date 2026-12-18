window.RPG = window.RPG || {};

window.RPG.DEFAULT_SHEET = {
  nome: 'Novo Aventureiro',
  origem: 'Forasteiro',
  especieId: 'humano',
  subraca: '',
  classeId: 'guerreiro',
  subclasse: '',
  nivel: 1,
  exp: 0,
  ca: 14,
  escudo: false,
  pvAtual: 12,
  pvMax: 12,
  pvTemp: 0,
  dadoVida: '1d10',
  morteSucessos: [false, false, false],
  morteFalhas: [false, false, false],
  velocidade: '9m',
  tamanho: 'Médio',
  atributos: { FOR: 15, DES: 14, CON: 14, INT: 10, SAB: 12, CAR: 8 },
  salvaguardas: { FOR: true, DES: false, CON: true, INT: false, SAB: false, CAR: false },
  pericias: {},
  armas: [
    { nome: 'Espada Longa', bonus: '+4', dano: '1d8+2', tipo: 'Cortante' }
  ],
  caracteristicas: 'Retomar o Fôlego, Estilo de Luta.',
  equipamentos: 'Mochila, 10 dias de ração, corda de 15m.',
  personalidade: '',
  avatarUrl: '',
  magiasConhecidas: [],
  spellSlots: {},
  level1Snapshot: null,
  levelHistory: [],
  pendingLevelUp: null,
  moedas: { pc: 0, pp: 0, pe: 0, po: 15, pl: 0 }
};

window.RPG.DEFAULT_AUDIO = {
  modo: 'none', // 'none' | 'youtube' | 'local'
  videoId: '',
  titulo: '',
  localId: '',
  playing: false,
  loop: true,
  position: 0,
  updatedAt: 0
};

window.RPG.DEFAULT_AUDIO_PREFS = {
  volume: 45,
  muted: false,
  playlist: []
};

window.RPG.state = {
  appMode: 'rpg', // 'rpg' | 'discord'
  activeGroupId: null,
  voiceChannelId: '',
  profile: null,
  souMestre: true,
  role: 'GM', // 'GM' | 'PLAYER'
  battleMode: false,
  requireJoinApproval: false,
  peerId: null,
  participantes: {},
  tokens: {
    tok_heroi: { id: 'tok_heroi', nome: 'Herói', x: 210, y: 210, cor: '#3b82f6', hp: 24, hpMax: 24, tipo: 'player', ownerPeerId: '', conditions: [] },
    tok_goblin: { id: 'tok_goblin', nome: 'Goblin', x: 390, y: 210, cor: '#ef4444', hp: 7, hpMax: 7, tipo: 'monster', ownerPeerId: '', conditions: [] }
  },
  tokenImages: {}, // Cache local { [imgHash]: dataUrlWebP } — nunca enviado dentro de VTT_SYNC
  pendingActions: [], // Fila de solicitações ACTION_REQUEST (usada no Host/Mestre)
  myPendingAction: null, // Solicitação pendente do jogador local no Modo Batalha
  pendingJoinRequests: [], // Fila de aprovação de entrada na sala (quando ativada pelo Mestre)
  playerLevels: {}, // Mapa { [peerId]: { nivel, nomePersonagem, classeId, pendingTarget } } para o painel do Mestre
  mapaDataUrl: null,
  mapaPresetId: null,
  fogEnabled: false,
  fogRevealed: [],
  templates: [],
  iniciativa: [],
  iniciativaRodada: 1,
  audio: JSON.parse(JSON.stringify(window.RPG.DEFAULT_AUDIO)),
  audioPrefs: JSON.parse(JSON.stringify(window.RPG.DEFAULT_AUDIO_PREFS)),
  sheet: JSON.parse(JSON.stringify(window.RPG.DEFAULT_SHEET)),
  customSpells: [],
  gmNotes: '',
  savedNpcs: [],
  monsterCache: [],
  monsterFavorites: []
};

window.RPG.esc = function (str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};

window.RPG.mod = function (valor) {
  return Math.floor((Number(valor || 10) - 10) / 2);
};

window.RPG.fmtMod = function (n) {
  return n >= 0 ? `+${n}` : `${n}`;
};

window.RPG.profBonus = function (nivel) {
  return Math.ceil(Math.max(1, Number(nivel || 1)) / 4) + 1;
};

window.RPG.getNome = function () {
  const el = document.getElementById('nome');
  return (el && el.value.trim()) || 'Anônimo';
};

window.RPG.saveLocal = function () {
  try {
    localStorage.setItem('rpg_sheet_2024', JSON.stringify(RPG.state.sheet));
    localStorage.setItem('rpg_gm_notes', RPG.state.gmNotes || '');
    localStorage.setItem('rpg_saved_npcs', JSON.stringify(RPG.state.savedNpcs || []));
    localStorage.setItem('rpg_custom_spells', JSON.stringify(RPG.state.customSpells || []));
    localStorage.setItem('rpg_monster_cache', JSON.stringify((RPG.state.monsterCache || []).slice(0, 40)));
    localStorage.setItem('rpg_monster_favorites', JSON.stringify(RPG.state.monsterFavorites || []));
    localStorage.setItem('rpg_audio_prefs', JSON.stringify(RPG.state.audioPrefs || RPG.DEFAULT_AUDIO_PREFS));

    // Persiste tokens leves (sem Base64) e limpa imagens órfãs do cache local
    localStorage.setItem('rpg_tokens_vtt', JSON.stringify(RPG.state.tokens || {}));
    const hashesEmUso = new Set(
      Object.values(RPG.state.tokens || {})
        .map((t) => t && t.imgHash)
        .filter(Boolean)
    );
    const imgsAtivas = {};
    hashesEmUso.forEach((h) => {
      if (RPG.state.tokenImages && RPG.state.tokenImages[h]) {
        imgsAtivas[h] = RPG.state.tokenImages[h];
      }
    });
    localStorage.setItem('rpg_token_images', JSON.stringify(imgsAtivas));
    localStorage.setItem('rpg_mapa_preset', RPG.state.mapaPresetId || '');
  } catch (e) {}
};

window.RPG.mergeSheet = function (parcial) {
  const base = JSON.parse(JSON.stringify(RPG.DEFAULT_SHEET));
  if (!parcial || typeof parcial !== 'object') return base;
  const merged = Object.assign({}, base, parcial);
  merged.atributos = Object.assign({}, base.atributos, parcial.atributos || {});
  merged.salvaguardas = Object.assign({}, base.salvaguardas, parcial.salvaguardas || {});
  merged.pericias = Object.assign({}, base.pericias, parcial.pericias || {});
  merged.moedas = Object.assign({}, base.moedas, parcial.moedas || {});
  if (!Array.isArray(merged.armas)) merged.armas = base.armas;
  if (!Array.isArray(merged.magiasConhecidas)) merged.magiasConhecidas = [];
  if (!Array.isArray(merged.levelHistory)) merged.levelHistory = [];
  if (!merged.spellSlots || typeof merged.spellSlots !== 'object') merged.spellSlots = {};
  if (!Array.isArray(merged.morteSucessos) || merged.morteSucessos.length !== 3) merged.morteSucessos = base.morteSucessos;
  if (!Array.isArray(merged.morteFalhas) || merged.morteFalhas.length !== 3) merged.morteFalhas = base.morteFalhas;
  return merged;
};

window.RPG.loadLocal = function () {
  try {
    const s = localStorage.getItem('rpg_sheet_2024');
    if (s) RPG.state.sheet = RPG.mergeSheet(JSON.parse(s));
    const n = localStorage.getItem('rpg_gm_notes');
    if (n !== null) RPG.state.gmNotes = n;
    const npcs = localStorage.getItem('rpg_saved_npcs');
    if (npcs) {
      const parsedNpcs = JSON.parse(npcs);
      if (Array.isArray(parsedNpcs)) RPG.state.savedNpcs = parsedNpcs;
    }
    const sp = localStorage.getItem('rpg_custom_spells');
    if (sp) RPG.state.customSpells = JSON.parse(sp);
    const mc = localStorage.getItem('rpg_monster_cache');
    if (mc) RPG.state.monsterCache = JSON.parse(mc);
    const mf = localStorage.getItem('rpg_monster_favorites');
    if (mf) RPG.state.monsterFavorites = JSON.parse(mf);
    const ap = localStorage.getItem('rpg_audio_prefs');
    if (ap) RPG.state.audioPrefs = Object.assign(JSON.parse(JSON.stringify(RPG.DEFAULT_AUDIO_PREFS)), JSON.parse(ap));
    const tk = localStorage.getItem('rpg_tokens_vtt');
    if (tk) {
      const parsedTk = JSON.parse(tk);
      if (parsedTk && typeof parsedTk === 'object' && Object.keys(parsedTk).length) {
        Object.values(parsedTk).forEach((t) => {
          if (t && !Array.isArray(t.conditions)) t.conditions = [];
        });
        RPG.state.tokens = parsedTk;
      }
    }
    const ti = localStorage.getItem('rpg_token_images');
    if (ti) {
      const parsedTi = JSON.parse(ti);
      if (parsedTi && typeof parsedTi === 'object') {
        RPG.state.tokenImages = parsedTi;
      }
    }
    const mp = localStorage.getItem('rpg_mapa_preset');
    if (mp) RPG.state.mapaPresetId = mp;
  } catch (e) {}
};

window.RPG.parsearFormula = function (formula) {
  const m = String(formula || '').replace(/\s+/g, '').match(/^(\d+)d(\d+)(?:(kh|kl)(\d+))?([+-]\d+)?$/i);
  if (!m) return null;
  const qtd = Math.min(50, Math.max(1, parseInt(m[1], 10)));
  const lados = Math.min(1000, Math.max(2, parseInt(m[2], 10)));
  const keepTipo = m[3] ? m[3].toLowerCase() : '';
  const keepQtd = m[4] ? Math.min(qtd, Math.max(1, parseInt(m[4], 10))) : qtd;
  const mod = m[5] ? parseInt(m[5], 10) : 0;
  const keepTxt = keepTipo ? `${keepTipo}${keepQtd}` : '';
  const modTxt = mod > 0 ? `+${mod}` : mod < 0 ? `${mod}` : '';
  return {
    qtd,
    lados,
    keepTipo,
    keepQtd,
    mod,
    formula: `${qtd}d${lados}${keepTxt}${modTxt}`
  };
};

window.RPG.montarResultadoRolagem = function (parsed, rollsBrutos, origem = 'math') {
  if (!parsed || !Array.isArray(rollsBrutos) || !rollsBrutos.length) return null;
  const rolls = rollsBrutos.map((v) => Math.round(Number(v)));

  let mantidosIdx = new Set(rolls.map((_, idx) => idx));
  if ((parsed.keepTipo === 'kh' || parsed.keepTipo === 'kl') && parsed.keepQtd < rolls.length) {
    const ordenados = rolls.map((val, idx) => ({ val, idx }));
    ordenados.sort((a, b) => parsed.keepTipo === 'kh' ? (b.val - a.val) : (a.val - b.val));
    mantidosIdx = new Set(ordenados.slice(0, parsed.keepQtd).map((o) => o.idx));
  }

  const keptRolls = rolls.filter((_, idx) => mantidosIdx.has(idx));
  const soma = keptRolls.reduce((a, b) => a + b, 0);
  const total = soma + parsed.mod;
  const modTxt = parsed.mod > 0 ? `+${parsed.mod}` : parsed.mod < 0 ? `${parsed.mod}` : '';

  const rollsTexto = (parsed.keepTipo && parsed.keepQtd < rolls.length)
    ? `[${rolls.map((v, idx) => (mantidosIdx.has(idx) ? String(v) : `(${v})`)).join(', ')}]`
    : `[${rolls.join(', ')}]`;

  const critTipo = parsed.lados === 20 && keptRolls.length === 1
    ? (keptRolls[0] === 20 ? 'crit' : keptRolls[0] === 1 ? 'fail' : '')
    : '';
  const crit = critTipo === 'crit' ? ' 🎯 CRÍTICO!' : critTipo === 'fail' ? ' 💀 FALHA CRÍTICA!' : '';

  return {
    qtd: parsed.qtd,
    lados: parsed.lados,
    mod: parsed.mod,
    keepTipo: parsed.keepTipo,
    keepQtd: parsed.keepQtd,
    formula: parsed.formula,
    total,
    rolls,
    keptRolls,
    rollsTexto,
    critTipo,
    origem,
    texto: `${parsed.formula} → ${rollsTexto}${modTxt} = ${total}${crit}`
  };
};

window.RPG.rolarExpressao = function (formula) {
  const parsed = RPG.parsearFormula(formula);
  if (!parsed) return null;
  const rolls = [];
  for (let i = 0; i < parsed.qtd; i++) rolls.push(Math.floor(Math.random() * parsed.lados) + 1);
  return RPG.montarResultadoRolagem(parsed, rolls, 'math');
};

window.RPG.rolarExpressaoCom3D = async function (formula, opcoes = {}) {
  const parsed = RPG.parsearFormula(formula);
  if (!parsed) return null;

  // Se 3D estiver ON e disponível, rola a física PRIMEIRO e usa exatamente os valores das faces físicas
  if (!opcoes.pularFisica3D && RPG.dice3d && RPG.dice3d.rolarFisica3D && RPG.dice3d.isAtivo && RPG.dice3d.isAtivo()) {
    const fisica = await RPG.dice3d.rolarFisica3D(parsed, opcoes);
    if (fisica && Array.isArray(fisica.valores) && fisica.valores.length === parsed.qtd) {
      const res3d = RPG.montarResultadoRolagem(parsed, fisica.valores, '3d');
      if (res3d) {
        res3d.diceSeq = fisica.seq;
        return res3d;
      }
    }
  }

  return RPG.rolarExpressao(formula);
};

window.RPG.logSistema = function (msg) {
  const chat = document.getElementById('chat');
  if (!chat) return;
  const div = document.createElement('div');
  div.className = 'msg sistema';
  div.textContent = msg;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
};

window.RPG.mostrarNoChat = function (pacote) {
  const chat = document.getElementById('chat');
  if (!chat) return;
  const div = document.createElement('div');
  const cls = pacote.tipo === 'dado' ? ' dado' : pacote.tipo === 'dado_gm' ? ' segredo' : pacote.tipo === 'magia' ? ' magia' : '';
  div.className = 'msg' + cls;
  const span = document.createElement('span');
  span.className = 'autor';
  span.textContent = (pacote.tipo === 'dado_gm' ? '🔒 ' : '') + pacote.autor + ':';
  div.appendChild(span);
  div.appendChild(document.createTextNode(pacote.texto));
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
};

window.RPG.enviarRolagem = function (label, formula, segredo = false, opcoes = {}) {
  const parsed = RPG.parsearFormula(formula);
  if (!parsed) return null;

  return (async () => {
    const res = opcoes.pularFisica3D
      ? RPG.rolarExpressao(formula)
      : await RPG.rolarExpressaoCom3D(formula, { segredo });
    if (!res) return null;

    const autor = RPG.getNome();
    const rollData = {
      autor,
      label: label || '',
      formula: res.formula,
      qtd: res.qtd,
      lados: res.lados,
      mod: res.mod,
      rolls: res.rolls,
      rollsTexto: res.rollsTexto,
      total: res.total,
      critTipo: res.critTipo || '',
      segredo: !!segredo
    };
    const pacote = {
      tipo: segredo ? 'dado_gm' : 'dado',
      autor,
      texto: `${label ? label + ' — ' : ''}rolou ${res.texto}`,
      rollData
    };

    RPG.mostrarNoChat(pacote);
    if (RPG.dice3d) {
      if (res.origem === '3d') {
        RPG.dice3d.exibirResultadoAposFisica(rollData, res.diceSeq);
      } else {
        RPG.dice3d.mostrarResultadoRemoto(rollData);
      }
    }
    if (RPG.net) {
      if (segredo) RPG.net.enviarParaMestre(pacote);
      else RPG.net.enviarParaTodos(pacote);
    }
    return res;
  })();
};
