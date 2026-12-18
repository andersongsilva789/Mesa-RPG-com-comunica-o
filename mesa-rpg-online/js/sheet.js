window.RPG = window.RPG || {};

window.RPG.sheet = (function () {
  const SKILLS = {
    FOR: ['Atletismo'],
    DES: ['Acrobacia', 'Furtividade', 'Prestidigitação'],
    CON: [],
    INT: ['Arcanismo', 'História', 'Investigação', 'Natureza', 'Religião'],
    SAB: ['Intuição', 'Lidar com Animais', 'Medicina', 'Percepção', 'Sobrevivência'],
    CAR: ['Atuação', 'Enganação', 'Intimidação', 'Persuasão']
  };

  let randNivel = 1;
  let randIncluirHb = false;
  let randAvisarChat = true;
  let ultimoFeedbackFicha = '';

  const NOMES_FANTASIA = [
    'Aldric', 'Aelindra', 'Balthazar', 'Brynja', 'Caelum', 'Cassian', 'Darian', 'Elowen',
    'Faelar', 'Freya', 'Garrick', 'Gwendolyn', 'Haldor', 'Isolde', 'Jarek', 'Kaelen',
    'Kira', 'Leoric', 'Lyra', 'Malakor', 'Mira', 'Nyx', 'Orin', 'Rowan',
    'Seraphina', 'Sylas', 'Talia', 'Thorgar', 'Thorne', 'Ulric', 'Valeria', 'Vexis',
    'Voren', 'Yennef', 'Zara', 'Zephyr', 'Draven', 'Eryn', 'Lukas', 'Morgana'
  ];

  const SOBRENOMES_FANTASIA = [
    'Sombraférrea', 'Ventoprato', 'Martelo-de-Cinzas', 'Alvorada', 'Corvonegro', 'Chamasul',
    'Folhaverde', 'Pedralta', 'Lâmina-Fria', 'Estrela-Guia', 'Lobogris', 'Valemanso',
    'Rubro-Ouro', 'Noiteclara', 'Tempestade', 'Carvalhobruto', 'Cinza-Antiga', 'Prata-Viva',
    'Gume-Sombrio', 'Passoleve', 'Fogo-do-Norte', 'Montealvo', 'Voz-de-Trovão', 'Sangue-Bravio'
  ];

  const ORIGENS_FANTASIA = [
    { nome: 'Forasteiro', pericia: 'Sobrevivência', traco: 'Sente-se mais seguro sob o céu aberto do que atrás de muralhas de pedra.' },
    { nome: 'Soldado', pericia: 'Atletismo', traco: 'Avalia qualquer sala em segundos procurando rotas de fuga e pontos de cobertura.' },
    { nome: 'Sábio', pericia: 'História', traco: 'Carrega sempre anotações sobre ruínas antigas e não resiste a um mistério arcano.' },
    { nome: 'Acólito', pericia: 'Religião', traco: 'Cita provérbios antigos nos momentos mais tensos para acalmar o grupo.' },
    { nome: 'Criminoso', pericia: 'Furtividade', traco: 'Tem sempre um plano B escondido na manga e desconfia de acordos fáceis demais.' },
    { nome: 'Nobre', pericia: 'Persuasão', traco: 'Mantém postura impecável mesmo coberto de lama no fundo de uma masmorra.' },
    { nome: 'Artesão', pericia: 'Investigação', traco: 'Examina armas, fechaduras e armadilhas com olhar crítico de especialista.' },
    { nome: 'Eremita', pericia: 'Intuição', traco: 'Fala pouco, mas costuma perceber intenções ocultas antes de todo mundo.' },
    { nome: 'Artista', pericia: 'Atuação', traco: 'Transforma cada combate em uma história épica digna de ser cantada na taverna.' },
    { nome: 'Marinheiro', pericia: 'Percepção', traco: 'Confia na sorte dos ventos e nunca deixa um companheiro para trás.' }
  ];

  const PRIORIDADE_CLASSE = {
    barbaro: ['FOR', 'CON', 'DES', 'SAB', 'CAR', 'INT'],
    guerreiro: ['FOR', 'CON', 'DES', 'SAB', 'CAR', 'INT'],
    paladino: ['FOR', 'CAR', 'CON', 'SAB', 'DES', 'INT'],
    ladino: ['DES', 'INT', 'CON', 'CAR', 'SAB', 'FOR'],
    ranger: ['DES', 'SAB', 'CON', 'FOR', 'INT', 'CAR'],
    monge: ['DES', 'SAB', 'CON', 'FOR', 'INT', 'CAR'],
    mago: ['INT', 'CON', 'DES', 'SAB', 'CAR', 'FOR'],
    clerigo: ['SAB', 'CON', 'FOR', 'CAR', 'DES', 'INT'],
    druida: ['SAB', 'CON', 'DES', 'INT', 'CAR', 'FOR'],
    bardo: ['CAR', 'DES', 'CON', 'SAB', 'INT', 'FOR'],
    bruxo: ['CAR', 'CON', 'DES', 'SAB', 'INT', 'FOR'],
    feiticeiro: ['CAR', 'CON', 'DES', 'SAB', 'INT', 'FOR'],
    ninja: ['DES', 'INT', 'CON', 'SAB', 'CAR', 'FOR'],
    cacador_sangue: ['DES', 'SAB', 'CON', 'FOR', 'INT', 'CAR'],
    cavaleiro_dragao: ['FOR', 'CON', 'CAR', 'DES', 'SAB', 'INT'],
    espadachim_espiritual: ['DES', 'SAB', 'CON', 'FOR', 'CAR', 'INT']
  };

  const PERICIAS_CLASSE = {
    barbaro: { qtd: 2, opcoes: ['Atletismo', 'Intimidação', 'Lidar com Animais', 'Natureza', 'Percepção', 'Sobrevivência'] },
    bardo: { qtd: 3, opcoes: ['Atuação', 'Persuasão', 'Enganação', 'Acrobacia', 'Arcanismo', 'História', 'Percepção', 'Furtividade', 'Intuição'] },
    bruxo: { qtd: 2, opcoes: ['Arcanismo', 'Enganação', 'História', 'Intimidação', 'Investigação', 'Natureza', 'Religião'] },
    clerigo: { qtd: 2, opcoes: ['História', 'Intuição', 'Medicina', 'Persuasão', 'Religião'] },
    druida: { qtd: 2, opcoes: ['Arcanismo', 'Intuição', 'Lidar com Animais', 'Medicina', 'Natureza', 'Percepção', 'Religião', 'Sobrevivência'] },
    feiticeiro: { qtd: 2, opcoes: ['Arcanismo', 'Enganação', 'Intimidação', 'Intuição', 'Persuasão', 'Religião'] },
    guerreiro: { qtd: 2, opcoes: ['Acrobacia', 'Atletismo', 'História', 'Intimidação', 'Intuição', 'Lidar com Animais', 'Percepção', 'Sobrevivência'] },
    ladino: { qtd: 4, opcoes: ['Acrobacia', 'Atletismo', 'Atuação', 'Enganação', 'Furtividade', 'Intimidação', 'Intuição', 'Investigação', 'Percepção', 'Persuasão', 'Prestidigitação'] },
    mago: { qtd: 2, opcoes: ['Arcanismo', 'História', 'Intuição', 'Investigação', 'Medicina', 'Religião'] },
    monge: { qtd: 2, opcoes: ['Acrobacia', 'Atletismo', 'Furtividade', 'História', 'Intuição', 'Religião'] },
    paladino: { qtd: 2, opcoes: ['Atletismo', 'Intimidação', 'Intuição', 'Medicina', 'Persuasão', 'Religião'] },
    ranger: { qtd: 3, opcoes: ['Atletismo', 'Furtividade', 'Intuição', 'Investigação', 'Lidar com Animais', 'Natureza', 'Percepção', 'Sobrevivência'] },
    ninja: { qtd: 4, opcoes: ['Acrobacia', 'Atletismo', 'Enganação', 'Furtividade', 'Intuição', 'Investigação', 'Percepção', 'Prestidigitação'] },
    cacador_sangue: { qtd: 3, opcoes: ['Acrobacia', 'Arcanismo', 'Atletismo', 'Intuição', 'Investigação', 'Sobrevivência'] },
    cavaleiro_dragao: { qtd: 2, opcoes: ['Acrobacia', 'Atletismo', 'Atuação', 'Intimidação', 'Investigação', 'Lidar com Animais', 'Natureza', 'Percepção', 'Sobrevivência'] },
    espadachim_espiritual: { qtd: 2, opcoes: ['Acrobacia', 'Atletismo', 'Intimidação', 'Medicina', 'Natureza', 'Percepção', 'Religião'] }
  };

  const HOMEBREW_IDS = new Set(['ninja', 'cacador_sangue', 'cavaleiro_dragao', 'espadachim_espiritual']);

  function sortear(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function embaralhar(arr) {
    const copia = [...arr];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  // Regra oficial 4d6 descartando o menor (4d6kh3)
  function rolar4d6kh3() {
    const d = [1, 2, 3, 4].map(() => Math.floor(Math.random() * 6) + 1);
    d.sort((a, b) => a - b);
    return d[1] + d[2] + d[3];
  }

  function gerarKitCombate(clsId, atributos, bp) {
    const mFor = RPG.mod(atributos.FOR);
    const mDes = RPG.mod(atributos.DES);
    const mCon = RPG.mod(atributos.CON);
    const mInt = RPG.mod(atributos.INT);
    const mSab = RPG.mod(atributos.SAB);
    const mCar = RPG.mod(atributos.CAR);
    const atk = (m) => RPG.fmtMod(bp + m);
    const dmg = (d, m) => `${d}${m === 0 ? '' : RPG.fmtMod(m)}`;

    switch (clsId) {
      case 'barbaro':
        return {
          ca: 10 + mDes + mCon, escudo: false,
          equipamento: 'Machado Grande, 4 Azagaias, pacote de explorador, talismã tribal e 10 dias de ração.',
          armas: [
            { nome: 'Machado Grande', bonus: atk(mFor), dano: dmg('1d12', mFor), tipo: 'Cortante' },
            { nome: 'Azagaia (Arremesso)', bonus: atk(mFor), dano: dmg('1d6', mFor), tipo: 'Perfurante' }
          ]
        };
      case 'guerreiro':
      case 'cavaleiro_dragao':
        return {
          ca: 16, escudo: true,
          equipamento: 'Cota de Malha, Escudo, Espada Longa, Besta Leve (20 virotes) e pacote de aventureiro.',
          armas: [
            { nome: 'Espada Longa', bonus: atk(mFor), dano: dmg('1d8', mFor), tipo: 'Cortante' },
            { nome: 'Besta Leve', bonus: atk(mDes), dano: dmg('1d8', mDes), tipo: 'Perfurante' }
          ]
        };
      case 'paladino':
        return {
          ca: 16, escudo: true,
          equipamento: 'Cota de Malha, Escudo com símbolo sagrado, Martelo de Guerra, 5 Azagaias e pacote de sacerdote.',
          armas: [
            { nome: 'Martelo de Guerra', bonus: atk(mFor), dano: dmg('1d8', mFor), tipo: 'Concussão' },
            { nome: 'Azagaia', bonus: atk(mFor), dano: dmg('1d6', mFor), tipo: 'Perfurante' }
          ]
        };
      case 'ladino':
      case 'ninja':
        return {
          ca: 12 + mDes, escudo: false,
          equipamento: 'Armadura de Couro Batido, Rapieira, Arco Curto (20 flechas), Ferramentas de Ladrão e pacote de assaltante.',
          armas: [
            { nome: clsId === 'ninja' ? 'Katana / Wakizashi' : 'Rapieira', bonus: atk(mDes), dano: dmg('1d8', mDes), tipo: 'Perfurante' },
            { nome: clsId === 'ninja' ? 'Shuriken' : 'Arco Curto', bonus: atk(mDes), dano: dmg('1d6', mDes), tipo: 'Perfurante' }
          ]
        };
      case 'ranger':
      case 'cacador_sangue':
        return {
          ca: 14 + Math.min(2, mDes), escudo: false,
          equipamento: 'Brunea, Arco Longo (20 flechas), duas Espadas Curtas e pacote de explorador.',
          armas: [
            { nome: 'Arco Longo', bonus: atk(mDes), dano: dmg('1d8', mDes), tipo: 'Perfurante' },
            { nome: 'Espada Curta', bonus: atk(mDes), dano: dmg('1d6', mDes), tipo: 'Perfurante' }
          ]
        };
      case 'monge':
        return {
          ca: 10 + mDes + mSab, escudo: false,
          equipamento: 'Bordão, 10 Dardos, pacote de explorador e corda de cânhamo (15m).',
          armas: [
            { nome: 'Bordão', bonus: atk(mDes), dano: dmg('1d8', mDes), tipo: 'Concussão' },
            { nome: 'Golpe Desarmado', bonus: atk(mDes), dano: dmg('1d6', mDes), tipo: 'Concussão' }
          ]
        };
      case 'clerigo':
        return {
          ca: 14 + Math.min(2, mDes), escudo: true,
          equipamento: 'Brunea, Escudo com símbolo divino, Maça, Besta Leve e pacote de sacerdote.',
          armas: [
            { nome: 'Maça', bonus: atk(mFor), dano: dmg('1d6', mFor), tipo: 'Concussão' },
            { nome: 'Chama Sagrada (Truque)', bonus: atk(mSab), dano: '1d8', tipo: 'Radiante' }
          ]
        };
      case 'druida':
        return {
          ca: 12 + mDes, escudo: true,
          equipamento: 'Armadura de Couro, Escudo de Madeira, Cimitarra, foco druídico e pacote de explorador.',
          armas: [
            { nome: 'Cimitarra', bonus: atk(mDes), dano: dmg('1d6', mDes), tipo: 'Cortante' },
            { nome: 'Produzir Chamas (Truque)', bonus: atk(mSab), dano: '1d8', tipo: 'Fogo' }
          ]
        };
      case 'bardo':
        return {
          ca: 11 + mDes, escudo: false,
          equipamento: 'Armadura de Couro, Rapieira, Alaúde, Adaga e pacote de diplomata.',
          armas: [
            { nome: 'Rapieira', bonus: atk(mDes), dano: dmg('1d8', mDes), tipo: 'Perfurante' },
            { nome: 'Zombaria Viciosa (Truque)', bonus: atk(mCar), dano: '1d4', tipo: 'Psíquico' }
          ]
        };
      case 'bruxo':
        return {
          ca: 11 + mDes, escudo: false,
          equipamento: 'Armadura de Couro, Foco Arcano, duas Adagas e pacote de estudioso.',
          armas: [
            { nome: 'Rajada Mística', bonus: atk(mCar), dano: '1d10', tipo: 'Energia' },
            { nome: 'Adaga', bonus: atk(mDes), dano: dmg('1d4', mDes), tipo: 'Perfurante' }
          ]
        };
      case 'feiticeiro':
        return {
          ca: 13 + mDes, escudo: false,
          equipamento: 'Foco Arcano (cristal), duas Adagas, pacote de aventureiro e grimório de anotações.',
          armas: [
            { nome: 'Raio de Fogo', bonus: atk(mCar), dano: '1d10', tipo: 'Fogo' },
            { nome: 'Adaga', bonus: atk(mDes), dano: dmg('1d4', mDes), tipo: 'Perfurante' }
          ]
        };
      case 'mago':
        return {
          ca: 10 + mDes, escudo: false,
          equipamento: 'Grimório encadernado, Foco Arcano (cajado), Adaga e pacote de estudioso.',
          armas: [
            { nome: 'Raio de Fogo', bonus: atk(mInt), dano: '1d10', tipo: 'Fogo' },
            { nome: 'Bordão', bonus: atk(mFor), dano: dmg('1d6', mFor), tipo: 'Concussão' }
          ]
        };
      default:
        return {
          ca: 13 + Math.min(2, mDes), escudo: false,
          equipamento: 'Armadura de Couro Batido, Lâmina Espiritual, mochila e 10 dias de ração.',
          armas: [
            { nome: 'Lâmina Espiritual', bonus: atk(mDes), dano: dmg('1d8', mDes), tipo: 'Energia' }
          ]
        };
    }
  }

  function sortearMagiasParaClasse(cls, nivel) {
    const todas = RPG.DATA.SPELLS || [];
    const daClasse = todas.filter((m) => Array.isArray(m.classes) && m.classes.includes(cls.nome));
    if (!daClasse.length) return [];

    let circuloMax = 0;
    let qtdTruques = 0;
    let qtdMagias = 0;

    if (['bardo', 'clerigo', 'druida', 'feiticeiro', 'mago'].includes(cls.id)) {
      circuloMax = Math.min(9, Math.ceil(nivel / 2));
      qtdTruques = nivel >= 10 ? 4 : nivel >= 4 ? 3 : 2;
      qtdMagias = Math.min(14, nivel + 2);
    } else if (cls.id === 'bruxo') {
      circuloMax = Math.min(5, Math.ceil(nivel / 2));
      qtdTruques = nivel >= 10 ? 4 : nivel >= 4 ? 3 : 2;
      qtdMagias = Math.min(12, nivel + 1);
    } else if (['paladino', 'ranger'].includes(cls.id)) {
      if (nivel < 2) return [];
      circuloMax = Math.min(5, Math.ceil(nivel / 4));
      qtdTruques = 0;
      qtdMagias = Math.min(10, Math.ceil(nivel / 2) + 1);
    } else {
      return [];
    }

    const truques = embaralhar(daClasse.filter((m) => m.nivel === 0)).slice(0, qtdTruques);
    const magiasValidas = daClasse.filter((m) => m.nivel >= 1 && m.nivel <= circuloMax);
    const escolhidas = [];

    // Garante pelo menos 1 magia do maior círculo disponível quando houver
    const doTopo = embaralhar(magiasValidas.filter((m) => m.nivel === circuloMax));
    if (doTopo.length) escolhidas.push(doTopo[0]);

    const restantes = embaralhar(magiasValidas.filter((m) => !escolhidas.some((e) => e.id === m.id)));
    for (const m of restantes) {
      if (escolhidas.length >= qtdMagias) break;
      escolhidas.push(m);
    }

    const resultado = [...truques, ...escolhidas];
    resultado.sort((a, b) => a.nivel - b.nivel || a.nome.localeCompare(b.nome, 'pt-BR'));
    return resultado.map((m) => ({
      id: m.id,
      nome: m.nome,
      nivel: m.nivel,
      escola: m.escola,
      alcance: m.alcance,
      desc: m.desc
    }));
  }

  function fichaJaPreenchida(s) {
    if (!s) return false;
    return Boolean(
      (s.nome && s.nome.trim() && s.nome.trim() !== 'Novo Aventureiro') ||
      Number(s.nivel) > 1 ||
      Object.values(s.pericias || {}).some(Boolean) ||
      (Array.isArray(s.magiasConhecidas) && s.magiasConhecidas.length > 0)
    );
  }

  function gerarFichaAleatoria(opcoes = {}) {
    const nivel = Math.max(1, Math.min(20, Number(opcoes.nivel ?? randNivel) || 1));
    const incluirHb = opcoes.incluirHomebrews !== undefined ? Boolean(opcoes.incluirHomebrews) : randIncluirHb;
    const avisarChat = opcoes.avisarChat !== undefined ? Boolean(opcoes.avisarChat) : randAvisarChat;
    const pularConfirmacao = Boolean(opcoes.forcar);

    if (!pularConfirmacao && fichaJaPreenchida(RPG.state.sheet)) {
      if (typeof window.confirm === 'function' && !window.confirm('Substituir a ficha atual por um personagem aleatório?')) {
        return null;
      }
    }

    const racasBase = (RPG.DATA.RACES || []).filter((r) => r.id !== 'revenant');
    const race = sortear(racasBase);
    const subracaObj = Array.isArray(race.subracas) && race.subracas.length ? sortear(race.subracas) : null;

    const poolClasses = (RPG.DATA.CLASSES || []).filter((c) => incluirHb || !HOMEBREW_IDS.has(c.id));
    const cls = (opcoes.classeId && (RPG.DATA.CLASSES || []).find((c) => c.id === opcoes.classeId)) || sortear(poolClasses);
    const subclasseObj = nivel >= 3 && Array.isArray(cls.subclasses) && cls.subclasses.length ? sortear(cls.subclasses) : null;

    const nome = `${sortear(NOMES_FANTASIA)} ${sortear(SOBRENOMES_FANTASIA)}`;
    const origem = sortear(ORIGENS_FANTASIA);
    const bp = RPG.profBonus(nivel);

    // 1. Atributos por 4d6kh3 distribuídos pela prioridade da classe + ASI por nível
    const rolagens = [0, 1, 2, 3, 4, 5].map(rolar4d6kh3).sort((a, b) => b - a);
    const ordem = PRIORIDADE_CLASSE[cls.id] || ['FOR', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
    const atributos = { FOR: 10, DES: 10, CON: 10, INT: 10, SAB: 10, CAR: 10 };
    ordem.forEach((k, idx) => { atributos[k] = rolagens[idx]; });

    const numAsis = [4, 8, 12, 16, 19].filter((n) => nivel >= n).length;
    for (let i = 0; i < numAsis; i++) {
      if (atributos[ordem[0]] < 20) atributos[ordem[0]] = Math.min(20, atributos[ordem[0]] + 2);
      else if (atributos[ordem[1]] < 20) atributos[ordem[1]] = Math.min(20, atributos[ordem[1]] + 2);
      else if (atributos[ordem[2]] < 20) atributos[ordem[2]] = Math.min(20, atributos[ordem[2]] + 2);
    }

    // 2. Salvaguardas e Perícias coerentes
    const salvaguardas = { FOR: false, DES: false, CON: false, INT: false, SAB: false, CAR: false };
    (cls.resistencias || []).forEach((k) => { if (salvaguardas[k] !== undefined) salvaguardas[k] = true; });

    const pericias = {};
    const cfgPer = PERICIAS_CLASSE[cls.id] || { qtd: 2, opcoes: ['Atletismo', 'Percepção', 'Intuição', 'Investigação'] };
    embaralhar(cfgPer.opcoes).slice(0, cfgPer.qtd).forEach((p) => { pericias[p] = true; });
    if (origem.pericia) pericias[origem.pericia] = true;

    // 3. HP por nível + Dado de Vida
    const mDado = String(cls.dadoVida || '1d8').match(/d(\d+)/i);
    const dadoFaces = mDado ? parseInt(mDado[1], 10) : 8;
    const modCon = RPG.mod(atributos.CON);
    const pvNv1 = Math.max(1, (Number(cls.pvNivel1) || dadoFaces) + modCon);
    const ganhoPorNivel = Math.max(1, Math.floor(dadoFaces / 2) + 1 + modCon);
    const pvMax = pvNv1 + (nivel - 1) * ganhoPorNivel;

    // 4. CA, Armas e Equipamento
    const kit = gerarKitCombate(cls.id, atributos, bp);

    // 5. Habilidades de Classe (puxando de data/class-features.js se existir) + Traços Raciais
    const featsClasseApi = (RPG.DATA.CLASS_FEATURES || [])
      .filter((f) => f.classeId === cls.id && f.nivel <= nivel)
      .filter((f, idx, arr) => arr.findIndex((x) => x.nome === f.nome) === idx)
      .slice(0, 14)
      .map((f) => `[Nv.${f.nivel}] ${f.nome}: ${String(f.desc || '').split('\n')[0]}`);

    const featsBase = featsClasseApi.length
      ? featsClasseApi
      : (cls.caracteristicas || []).filter((f) => f.nivel <= nivel).map((f) => `[Nv.${f.nivel}] ${f.nome}: ${f.desc}`);

    const tracosRaca = (race.tracos || []).map((t) => `[${race.nome}] ${t}`);
    const subTxt = [subclasseObj ? subclasseObj.nome : '', subracaObj ? subracaObj.nome : ''].filter(Boolean).join(' / ');

    // 6. Magias e Truques (para conjuradores, puxando de data/spells.js)
    const magiasConhecidas = sortearMagiasParaClasse(cls, nivel);

    // 7. Retrato opcional DiceBear (fallback silencioso se offline)
    const avatarUrl = `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(nome)}`;

    const novaFicha = RPG.mergeSheet({
      nome,
      origem: origem.nome,
      especieId: race.id,
      subraca: subracaObj ? subracaObj.nome : '',
      classeId: cls.id,
      subclasse: subTxt,
      nivel,
      exp: nivel === 1 ? 0 : nivel * nivel * 150,
      ca: Math.max(10, kit.ca),
      escudo: kit.escudo,
      pvAtual: pvMax,
      pvMax,
      pvTemp: 0,
      dadoVida: `${nivel}d${dadoFaces}`,
      morteSucessos: [false, false, false],
      morteFalhas: [false, false, false],
      velocidade: race.deslocamento || '9m',
      tamanho: race.tamanho || 'Médio',
      atributos,
      salvaguardas,
      pericias,
      armas: kit.armas,
      caracteristicas: [...tracosRaca, ...featsBase].join('\n\n'),
      equipamentos: cls.equipamentoInicial || kit.equipamento,
      personalidade: `${origem.nome}: ${origem.traco}`,
      avatarUrl,
      magiasConhecidas,
      moedas: { pc: 0, pp: Math.floor(Math.random() * 20), pe: 0, po: 10 + nivel * 15, pl: 0 }
    });

    RPG.state.sheet = novaFicha;
    RPG.saveLocal();
    ultimoFeedbackFicha = `🎲 ${nome} (${race.nome} ${cls.nome} Nv.${nivel}, ${pvMax} PV, CA ${novaFicha.ca + (novaFicha.escudo ? 2 : 0)}) gerado!`;
    render();

    if (avisarChat) {
      const pacote = {
        tipo: 'chat',
        autor: RPG.getNome(),
        texto: `gerou um(a) ${race.nome} ${cls.nome} Nível ${nivel} — ${nome} (${pvMax} PV${magiasConhecidas.length ? `, ${magiasConhecidas.length} magias` : ''}).`
      };
      RPG.mostrarNoChat(pacote);
      if (RPG.net) RPG.net.enviarParaTodos(pacote);
    }

    return novaFicha;
  }

  function render() {
    const root = document.getElementById('sheet-root');
    if (!root) return;
    const s = RPG.state.sheet;
    const esc = RPG.esc;
    const bp = RPG.profBonus(s.nivel);
    const modDes = RPG.mod(s.atributos.DES);
    const modSab = RPG.mod(s.atributos.SAB);
    const percPassiva = 10 + modSab + (s.pericias['Percepção'] ? bp : 0);
    const caTotal = Number(s.ca || 10) + (s.escudo ? 2 : 0);

    const optRacas = RPG.DATA.RACES.map((r) => `<option value="${r.id}" ${s.especieId === r.id ? 'selected' : ''}>${esc(r.nome)}</option>`).join('');
    const optClasses = RPG.DATA.CLASSES.map((c) => `<option value="${c.id}" ${s.classeId === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('');
    const inicialChar = (s.nome || '?').trim()[0].toUpperCase();
    const magias = Array.isArray(s.magiasConhecidas) ? s.magiasConhecidas : [];
    const podeEvoluir = Boolean(s.pendingLevelUp && Number(s.nivel || 1) < 20);
    const souMestre = !RPG.permissions || RPG.permissions.isGM();
    const nivelAlvo = podeEvoluir ? s.pendingLevelUp.targetLevel : Math.min(20, Number(s.nivel || 1) + 1);
    const slotsInfo = RPG.levelup && RPG.levelup.calcularSpellSlots
      ? RPG.levelup.calcularSpellSlots(s.classeId, s.nivel)
      : { tipo: 'none', slots: {} };
    const slotsTxt = RPG.levelup && RPG.levelup.formatarSlotsTexto && slotsInfo.tipo !== 'none'
      ? RPG.levelup.formatarSlotsTexto(slotsInfo)
      : '';

    root.innerHTML = `
      <!-- Cabeçalho Ficha D&D 2024 + Gerador Aleatório -->
      <div class="card">
        <div class="row between">
          <div class="row" style="gap:10px;">
            <div id="sh-avatar-box" class="sheet-avatar" title="Retrato do personagem">
              ${s.avatarUrl ? `<img id="sh-avatar-img" src="${esc(s.avatarUrl)}" alt="${esc(s.nome)}" />` : `<span>${esc(inicialChar)}</span>`}
            </div>
            <div>
              <h3 style="margin:0;">📜 Ficha de Personagem — D&amp;D 2024 / 5e</h3>
              ${s.personalidade ? `<div class="meta-line" style="margin-top:2px;">✨ ${esc(s.personalidade)}</div>` : ''}
            </div>
          </div>
          <div class="row">
            <button id="sh-apply-preset" class="btn-sec">✨ Aplicar Raça &amp; Classe</button>
            <button id="sh-export" class="btn-sec" title="Salvar este personagem em um arquivo .json">💾 Exportar Ficha</button>
            <button id="sh-import-btn" class="btn-sec" title="Carregar um personagem a partir de um arquivo .json">📂 Importar Ficha</button>
            <input id="sh-import" type="file" accept=".json,application/json" hidden />
          </div>
        </div>

        <!-- Barra do Gerador de Ficha Aleatória + Sincronização com Token no VTT -->
        <div class="row between sheet-rand-bar">
          <div class="row" style="gap:8px;">
            <label class="meta-line">Nível:
              <select id="sh-rand-nivel" style="padding:4px 7px;">
                ${Array.from({ length: 20 }, (_, i) => i + 1).map((n) => `<option value="${n}" ${randNivel === n ? 'selected' : ''}>Nv. ${n}</option>`).join('')}
              </select>
            </label>
            <label class="chk" title="Incluir também as 4 classes Homebrew no sorteio">
              <input id="sh-rand-hb" type="checkbox" ${randIncluirHb ? 'checked' : ''}> +Homebrews
            </label>
            <label class="chk" title="Enviar aviso curto no chat ao gerar o personagem">
              <input id="sh-rand-chat" type="checkbox" ${randAvisarChat ? 'checked' : ''}> Avisar no chat
            </label>
            <button id="sh-wizard" title="Assistente guiado para escolher sua Raça e Classe (com teste de 5 perguntas)">🧭 Vamos montar sua ficha?</button>
            <button id="sh-random" class="btn-amber">🎲 Ficha Aleatória</button>
            <button id="sh-levelup" class="${podeEvoluir ? 'btn-green' : 'btn-sec'}" ${podeEvoluir ? '' : 'disabled'} title="${podeEvoluir ? `Clique para evoluir para o Nível ${nivelAlvo}` : 'Aguardando liberação do Mestre'}">⬆️ Subir de Nível (Nv. ${s.nivel})</button>
          </div>
          <button id="sh-sync-token" class="btn-green" title="Criar ou atualizar o token deste personagem no Tabuleiro VTT com nome, HP e retrato">🎭 Criar/Atualizar Token no VTT</button>
        </div>

        ${podeEvoluir ? `
          <div id="sh-levelup-banner" class="row between sheet-levelup-banner">
            <span>🌟 <strong>O Mestre liberou o Nível ${nivelAlvo}!</strong> Clique para evoluir sua ficha com o assistente guiado.</span>
            <button id="sh-levelup-open" class="btn-amber btn-xs">⬆️ Evoluir para Nível ${nivelAlvo}</button>
          </div>
        ` : ''}

        ${ultimoFeedbackFicha ? `<div class="sheet-rand-feedback">${esc(ultimoFeedbackFicha)}</div>` : ''}

        <div class="grid-3">
          <label>Nome do Personagem<br><input id="sh-nome" class="flex1" style="width:100%" value="${esc(s.nome)}"></label>
          <label>Origem (Antecedente)<br><input id="sh-origem" style="width:100%" value="${esc(s.origem)}"></label>
          <label>Nível (Bônus Prof: +${bp}) / EXP<br>
            <div class="row">
              <input id="sh-nivel" type="number" min="1" max="20" style="width:70px" value="${s.nivel}" ${souMestre ? '' : 'disabled readonly'} title="${souMestre ? 'Nível do personagem (1 a 20)' : 'Apenas o Mestre controla o nível da mesa'}">
              <input id="sh-exp" type="number" style="flex:1" value="${s.exp}" placeholder="EXP">
            </div>
            ${souMestre ? '' : '<div id="sh-nivel-lock-hint" class="meta-line" style="margin-top:3px;">🔒 Apenas o Mestre controla o nível</div>'}
          </label>
          <label>Espécie / Raça<br><select id="sh-especie" style="width:100%">${optRacas}</select></label>
          <label>Classe<br><select id="sh-classe" style="width:100%">${optClasses}</select></label>
          <label>Subclasse / Sub-raça<br><input id="sh-subclasse" style="width:100%" value="${esc(s.subclasse)}" placeholder="Ex: Caçador de Monstros / Drow"></label>
        </div>
      </div>

      <!-- Combate, PV, Dado de Vida e Testes de Morte -->
      <div class="grid-3">
        <div class="card">
          <strong>🛡️ Defesa & Mobilidade</strong>
          <div class="row">
            <label>CA Base <input id="sh-ca" type="number" style="width:65px" value="${s.ca}"></label>
            <label class="chk"><input id="sh-escudo" type="checkbox" ${s.escudo ? 'checked' : ''}> Escudo (+2) = <strong>${caTotal}</strong></label>
          </div>
          <div class="row">
            <label>Velocidade <input id="sh-vel" style="width:75px" value="${esc(s.velocidade)}"></label>
            <label>Tamanho <input id="sh-tam" style="width:85px" value="${esc(s.tamanho)}"></label>
          </div>
          <div class="row between">
            <span>Percepção Passiva: <strong>${percPassiva}</strong></span>
            <button id="sh-roll-init" class="btn-amber">⚡ Iniciativa (${RPG.fmtMod(modDes)})</button>
          </div>
        </div>

        <div class="card">
          <strong>❤️ Pontos de Vida & Dado de Vida</strong>
          <div class="row">
            <label>Atual <input id="sh-pv" type="number" style="width:68px" value="${s.pvAtual}"></label>
            <label>Máx <input id="sh-pvmax" type="number" style="width:68px" value="${s.pvMax}"></label>
            <label>Temp <input id="sh-pvtemp" type="number" style="width:68px" value="${s.pvTemp}"></label>
          </div>
          <div class="row between">
            <label>Dado de Vida <input id="sh-dv" style="width:80px" value="${esc(s.dadoVida)}"></label>
            <button id="sh-roll-dv" class="btn-green">🎲 Rolar DV</button>
          </div>
        </div>

        <div class="card">
          <strong>💀 Testes de Res. contra Morte</strong>
          <div class="row">
            <span>Sucessos:</span>
            ${[0, 1, 2].map((i) => `<input type="checkbox" data-ms="${i}" ${s.morteSucessos[i] ? 'checked' : ''}>`).join('')}
          </div>
          <div class="row">
            <span>Falhas:</span>
            ${[0, 1, 2].map((i) => `<input type="checkbox" data-mf="${i}" ${s.morteFalhas[i] ? 'checked' : ''}>`).join('')}
          </div>
          <button id="sh-roll-death" class="btn-sec">🎲 Testar Morte (1d20)</button>
        </div>
      </div>

      <!-- 6 Atributos, Salvaguardas e 18 Perícias Clicáveis -->
      <div class="grid-6">
        ${Object.keys(SKILLS).map((attr) => {
          const val = s.atributos[attr];
          const m = RPG.mod(val);
          const svBonus = m + (s.salvaguardas[attr] ? bp : 0);
          return `
            <div class="stat-box">
              <div class="stat-header">
                <strong>${attr}</strong>
                <span class="stat-mod" data-roll-attr="${attr}" title="Clique para rolar 1d20${RPG.fmtMod(m)}">${RPG.fmtMod(m)}</span>
              </div>
              <input type="number" data-attr="${attr}" value="${val}" style="width:100%;text-align:center;font-weight:700;">
              <div class="skill-row">
                <input type="checkbox" data-sv="${attr}" ${s.salvaguardas[attr] ? 'checked' : ''}>
                <span class="skill-name" data-roll-sv="${attr}">Salvaguarda</span>
                <span class="skill-bonus">${RPG.fmtMod(svBonus)}</span>
              </div>
              ${SKILLS[attr].map((sk) => {
                const prof = !!s.pericias[sk];
                const b = m + (prof ? bp : 0);
                return `
                  <div class="skill-row">
                    <input type="checkbox" data-sk="${sk}" ${prof ? 'checked' : ''}>
                    <span class="skill-name" data-roll-sk="${sk}" data-sk-attr="${attr}">${sk}</span>
                    <span class="skill-bonus">${RPG.fmtMod(b)}</span>
                  </div>`;
              }).join('')}
            </div>`;
        }).join('')}
      </div>

      <!-- Armas & Truques de Dano -->
      <div class="card">
        <div class="row between">
          <strong>⚔️ Armas & Truques de Dano</strong>
          <button id="sh-add-arma" class="btn-green">➕ Adicionar Ataque</button>
        </div>
        ${s.armas.map((a, idx) => `
          <div class="row">
            <input data-arma-nome="${idx}" value="${esc(a.nome)}" placeholder="Arma / Truque" class="flex1">
            <input data-arma-bonus="${idx}" value="${esc(a.bonus)}" placeholder="+5" style="width:65px">
            <input data-arma-dano="${idx}" value="${esc(a.dano)}" placeholder="1d8+3" style="width:85px">
            <input data-arma-tipo="${idx}" value="${esc(a.tipo)}" placeholder="Tipo" style="width:100px">
            <button class="btn-amber" data-atq="${idx}">⚔️ Atq</button>
            <button class="btn-red" data-dmg="${idx}">💥 Dano</button>
            <button class="btn-sec" data-del-arma="${idx}">✖</button>
          </div>
        `).join('')}
      </div>

      <!-- Magias & Truques Preparados (quando conjurador) -->
      ${(magias.length || slotsTxt) ? `
        <div class="card">
          <div class="row between">
            <strong>✨ Magias &amp; Truques Preparados (${magias.length})</strong>
            ${slotsTxt ? `<span class="pill" style="background:var(--primary);">Espaços (Nv.${s.nivel}): ${esc(slotsTxt)}</span>` : '<span class="meta-line">Clique em 💬 para enviar ao chat (ou fila do Modo Batalha)</span>'}
          </div>
          <div class="grid-3">
            ${magias.map((m, idx) => `
              <div class="sheet-spell-item">
                <div class="row between">
                  <strong>${esc(m.nome)}</strong>
                  <span class="pill">${m.nivel === 0 ? 'Truque' : m.nivel + 'º'}</span>
                </div>
                <div class="meta-line">${esc(m.escola || '')}${m.alcance ? ' • ' + esc(m.alcance) : ''}</div>
                <div class="row between" style="margin-top:4px;">
                  <button class="btn-amber btn-xs" data-sh-cast="${idx}">💬 Conjurar</button>
                  <button class="btn-sec btn-xs" data-sh-del-spell="${idx}" title="Remover magia da ficha">✖</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- Características, Personalidade, Equipamentos e Moedas -->
      <div class="grid-2">
        <div class="card">
          <strong>✨ Características de Classe &amp; Espécie</strong>
          <textarea id="sh-carac" rows="6">${esc(s.caracteristicas)}</textarea>
          <label class="meta-line">Traço de Personalidade / Antecedente
            <input id="sh-pers" style="width:100%;margin-top:4px;" value="${esc(s.personalidade || '')}" placeholder="Ex.: Nunca deixa um companheiro para trás.">
          </label>
        </div>
        <div class="card">
          <strong>🎒 Equipamentos &amp; Moedas</strong>
          <textarea id="sh-equip" rows="4">${esc(s.equipamentos)}</textarea>
          <div class="row">
            ${['pc', 'pp', 'pe', 'po', 'pl'].map((m) => `
              <label style="font-size:0.78rem;text-transform:uppercase;">${m}
                <input type="number" data-moeda="${m}" value="${s.moedas[m] || 0}" style="width:64px">
              </label>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    const s = RPG.state.sheet;
    const bp = RPG.profBonus(s.nivel);

    const bind = (id, key, num = false, rerender = false) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', () => {
        s[key] = num ? Number(el.value) : el.value;
        RPG.saveLocal();
        if (rerender) render();
      });
    };

    bind('sh-nome', 'nome'); bind('sh-origem', 'origem'); bind('sh-subclasse', 'subclasse');
    const elNivel = document.getElementById('sh-nivel');
    if (elNivel) {
      elNivel.addEventListener('change', () => {
        if (RPG.permissions && !RPG.permissions.isGM()) {
          elNivel.value = String(s.nivel);
          RPG.logSistema('🔒 Apenas o Mestre controla o nível dos personagens.');
          return;
        }
        s.nivel = Math.max(1, Math.min(20, Number(elNivel.value) || 1));
        RPG.saveLocal();
        render();
      });
    }
    bind('sh-exp', 'exp', true);
    bind('sh-especie', 'especieId'); bind('sh-classe', 'classeId');
    bind('sh-ca', 'ca', true, true); bind('sh-vel', 'velocidade'); bind('sh-tam', 'tamanho');
    bind('sh-pv', 'pvAtual', true); bind('sh-pvmax', 'pvMax', true); bind('sh-pvtemp', 'pvTemp', true);
    bind('sh-dv', 'dadoVida'); bind('sh-carac', 'caracteristicas'); bind('sh-equip', 'equipamentos'); bind('sh-pers', 'personalidade');

    // Fallback silencioso do retrato DiceBear se estiver offline
    const avatarImg = document.getElementById('sh-avatar-img');
    if (avatarImg) {
      avatarImg.onerror = () => {
        const box = document.getElementById('sh-avatar-box');
        if (box) box.innerHTML = `<span>${RPG.esc((s.nome || '?').trim()[0].toUpperCase())}</span>`;
      };
    }

    // Controles do Gerador de Ficha Aleatória e Sincronização de Token no VTT
    document.getElementById('sh-rand-nivel').onchange = (e) => { randNivel = Number(e.target.value) || 1; };
    document.getElementById('sh-rand-hb').onchange = (e) => { randIncluirHb = e.target.checked; };
    document.getElementById('sh-rand-chat').onchange = (e) => { randAvisarChat = e.target.checked; };
    document.getElementById('sh-wizard').onclick = () => { if (RPG.wizard) RPG.wizard.abrir(); };
    document.getElementById('sh-random').onclick = () => gerarFichaAleatoria();

    const btnLu = document.getElementById('sh-levelup');
    if (btnLu) btnLu.onclick = () => { if (RPG.levelup) RPG.levelup.abrirModal(); };
    const btnLuBanner = document.getElementById('sh-levelup-open');
    if (btnLuBanner) btnLuBanner.onclick = () => { if (RPG.levelup) RPG.levelup.abrirModal(); };

    document.getElementById('sh-sync-token').onclick = () => {
      if (!RPG.vtt || !RPG.vtt.criarOuAtualizarTokenDaFicha) return;
      const res = RPG.vtt.criarOuAtualizarTokenDaFicha(RPG.state.sheet);
      if (!res) return;
      if (res.acao === 'sem_permissao') {
        ultimoFeedbackFicha = '⚠️ Peça ao Mestre para criar e atribuir seu token no Tabuleiro VTT primeiro.';
        RPG.logSistema(ultimoFeedbackFicha);
      } else {
        ultimoFeedbackFicha = res.acao === 'criado'
          ? `🎭 Token "${res.token.nome}" criado no Tabuleiro VTT (${res.token.hp}/${res.token.hpMax} PV)!`
          : `🎭 Token "${res.token.nome}" atualizado no Tabuleiro VTT (${res.token.hp}/${res.token.hpMax} PV)!`;
        RPG.logSistema(ultimoFeedbackFicha);
      }
      render();
    };

    document.querySelectorAll('[data-sh-cast]').forEach((btn) => {
      btn.onclick = () => {
        const m = (s.magiasConhecidas || [])[Number(btn.dataset.shCast)];
        if (!m) return;
        const resumo = `${m.nome} (${m.nivel === 0 ? 'Truque' : m.nivel + 'º Círculo'}${m.alcance ? ', ' + m.alcance : ''}) — ${m.desc || ''}`;
        if (RPG.permissions && !RPG.permissions.isGM() && RPG.state.battleMode) {
          RPG.permissions.solicitarAcao({ tokenName: s.nome || RPG.getNome(), actionType: 'Magia', description: resumo.slice(0, 320) });
          return;
        }
        const pacote = { tipo: 'magia', autor: s.nome || RPG.getNome(), texto: `conjurou ${resumo}` };
        RPG.mostrarNoChat(pacote);
        if (RPG.net) RPG.net.enviarParaTodos(pacote);
      };
    });
    document.querySelectorAll('[data-sh-del-spell]').forEach((btn) => {
      btn.onclick = () => {
        s.magiasConhecidas.splice(Number(btn.dataset.shDelSpell), 1);
        RPG.saveLocal();
        render();
      };
    });

    document.getElementById('sh-escudo').onchange = (e) => { s.escudo = e.target.checked; RPG.saveLocal(); render(); };

    document.getElementById('sh-apply-preset').onclick = () => {
      const race = RPG.DATA.RACES.find((r) => r.id === s.especieId);
      const cls = RPG.DATA.CLASSES.find((c) => c.id === s.classeId);
      if (race) { s.velocidade = race.deslocamento; s.tamanho = race.tamanho; }
      if (cls) {
        s.dadoVida = cls.dadoVida;
        s.pvMax = cls.pvNivel1 + RPG.mod(s.atributos.CON);
        s.pvAtual = s.pvMax;
        Object.keys(s.salvaguardas).forEach((k) => (s.salvaguardas[k] = cls.resistencias.includes(k)));
        const feats = cls.caracteristicas.filter((f) => f.nivel <= s.nivel).map((f) => `[Nv.${f.nivel}] ${f.nome}: ${f.desc}`);
        const rFeats = race ? race.tracos.map((t) => `[${race.nome}] ${t}`) : [];
        s.caracteristicas = [...rFeats, ...feats].join('\n\n');
        if (cls.equipamentoInicial) s.equipamentos = cls.equipamentoInicial;
      }
      RPG.saveLocal();
      render();
      RPG.logSistema('Traços de Raça e Classe aplicados na Ficha 2024!');
    };

    document.getElementById('sh-export').onclick = () => {
      if (RPG.backup && RPG.backup.exportarFicha) {
        const res = RPG.backup.exportarFicha();
        if (res && res.ok) {
          ultimoFeedbackFicha = `💾 Ficha exportada: ${res.nomeArquivo}`;
          render();
        }
        return;
      }
      const blob = new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${(s.nome || 'ficha').replace(/\s+/g, '_')}.json`;
      a.click();
    };
    document.getElementById('sh-import-btn').onclick = () => document.getElementById('sh-import').click();
    document.getElementById('sh-import').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (RPG.backup && RPG.backup.lerArquivoEImportar) {
        RPG.backup.lerArquivoEImportar(f, 'ficha');
        e.target.value = '';
        return;
      }
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(r.result);
          RPG.state.sheet = RPG.mergeSheet ? RPG.mergeSheet(parsed) : Object.assign(JSON.parse(JSON.stringify(RPG.DEFAULT_SHEET)), parsed);
          RPG.saveLocal(); render();
        } catch (err) { alert('Arquivo JSON inválido.'); }
      };
      r.readAsText(f);
      e.target.value = '';
    };

    document.querySelectorAll('[data-attr]').forEach((el) => {
      el.onchange = () => { s.atributos[el.dataset.attr] = Number(el.value); RPG.saveLocal(); render(); };
    });
    document.querySelectorAll('[data-sv]').forEach((el) => {
      el.onchange = () => { s.salvaguardas[el.dataset.sv] = el.checked; RPG.saveLocal(); render(); };
    });
    document.querySelectorAll('[data-sk]').forEach((el) => {
      el.onchange = () => { s.pericias[el.dataset.sk] = el.checked; RPG.saveLocal(); render(); };
    });

    document.querySelectorAll('[data-roll-attr]').forEach((el) => {
      el.onclick = () => {
        const a = el.dataset.rollAttr, m = RPG.mod(s.atributos[a]);
        RPG.enviarRolagem(`Teste de ${a}`, `1d20${RPG.fmtMod(m)}`);
      };
    });
    document.querySelectorAll('[data-roll-sv]').forEach((el) => {
      el.onclick = () => {
        const a = el.dataset.rollSv, b = RPG.mod(s.atributos[a]) + (s.salvaguardas[a] ? bp : 0);
        RPG.enviarRolagem(`Salvaguarda de ${a}`, `1d20${RPG.fmtMod(b)}`);
      };
    });
    document.querySelectorAll('[data-roll-sk]').forEach((el) => {
      el.onclick = () => {
        const sk = el.dataset.rollSk, a = el.dataset.skAttr;
        const b = RPG.mod(s.atributos[a]) + (s.pericias[sk] ? bp : 0);
        RPG.enviarRolagem(`Perícia ${sk}`, `1d20${RPG.fmtMod(b)}`);
      };
    });

    document.getElementById('sh-roll-init').onclick = async () => {
      const m = RPG.mod(s.atributos.DES);
      const res = await RPG.enviarRolagem('Iniciativa', `1d20${RPG.fmtMod(m)}`);
      if (!res) return;
      const nomeChar = s.nome || RPG.getNome();
      if (!RPG.permissions || RPG.permissions.isGM()) {
        if (RPG.compendium) RPG.compendium.adicionarIniciativa(nomeChar, res.total);
      } else if (RPG.net) {
        RPG.net.enviarParaMestre({ tipo: 'INITIATIVE_ROLL', nome: nomeChar, valor: res.total });
      }
    };
    document.getElementById('sh-roll-dv').onclick = () => RPG.enviarRolagem('Dado de Vida', `${s.dadoVida}${RPG.fmtMod(RPG.mod(s.atributos.CON))}`);
    document.getElementById('sh-roll-death').onclick = () => RPG.enviarRolagem('Teste de Morte', '1d20');

    document.querySelectorAll('[data-ms]').forEach((el) => el.onchange = () => { s.morteSucessos[el.dataset.ms] = el.checked; RPG.saveLocal(); });
    document.querySelectorAll('[data-mf]').forEach((el) => el.onchange = () => { s.morteFalhas[el.dataset.mf] = el.checked; RPG.saveLocal(); });
    document.querySelectorAll('[data-moeda]').forEach((el) => el.onchange = () => { s.moedas[el.dataset.moeda] = Number(el.value); RPG.saveLocal(); });

    document.getElementById('sh-add-arma').onclick = () => {
      s.armas.push({ nome: 'Novo Ataque', bonus: '+3', dano: '1d6+1', tipo: 'Perfurante' });
      RPG.saveLocal(); render();
    };
    document.querySelectorAll('[data-arma-nome]').forEach((el) => el.onchange = () => { s.armas[el.dataset.armaNome].nome = el.value; RPG.saveLocal(); });
    document.querySelectorAll('[data-arma-bonus]').forEach((el) => el.onchange = () => { s.armas[el.dataset.armaBonus].bonus = el.value; RPG.saveLocal(); });
    document.querySelectorAll('[data-arma-dano]').forEach((el) => el.onchange = () => { s.armas[el.dataset.armaDano].dano = el.value; RPG.saveLocal(); });
    document.querySelectorAll('[data-arma-tipo]').forEach((el) => el.onchange = () => { s.armas[el.dataset.armaTipo].tipo = el.value; RPG.saveLocal(); });
    document.querySelectorAll('[data-del-arma]').forEach((el) => el.onclick = () => { s.armas.splice(el.dataset.delArma, 1); RPG.saveLocal(); render(); });
    document.querySelectorAll('[data-atq]').forEach((el) => el.onclick = () => {
      const a = s.armas[el.dataset.atq];
      const b = a.bonus.startsWith('+') || a.bonus.startsWith('-') ? a.bonus : `+${a.bonus || 0}`;
      if (RPG.permissions && !RPG.permissions.isGM() && RPG.state.battleMode) {
        RPG.permissions.solicitarAcao({
          tokenName: s.nome || RPG.getNome(),
          actionType: 'Ataque',
          description: `Ataque com ${a.nome}`,
          rollFormula: `1d20${b}`,
          rollLabel: `Ataque: ${a.nome}`
        });
        return;
      }
      RPG.enviarRolagem(`Ataque: ${a.nome}`, `1d20${b}`);
    });
    document.querySelectorAll('[data-dmg]').forEach((el) => el.onclick = () => {
      const a = s.armas[el.dataset.dmg];
      if (RPG.permissions && !RPG.permissions.isGM() && RPG.state.battleMode) {
        RPG.permissions.solicitarAcao({
          tokenName: s.nome || RPG.getNome(),
          actionType: 'Ataque',
          description: `Dano (${a.tipo}) com ${a.nome}`,
          rollFormula: a.dano,
          rollLabel: `Dano: ${a.nome}`
        });
        return;
      }
      RPG.enviarRolagem(`Dano (${a.tipo}): ${a.nome}`, a.dano);
    });
  }

  return { render, gerarFichaAleatoria, rolar4d6kh3 };
})();
