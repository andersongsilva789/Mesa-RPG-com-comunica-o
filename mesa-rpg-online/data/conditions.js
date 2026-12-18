window.RPG = window.RPG || {};
window.RPG.DATA = window.RPG.DATA || {};

window.RPG.DATA.CONDITIONS = [
  {
    id: 'envenenado',
    nome: 'Envenenado',
    icone: '🤢',
    cor: '#22c55e',
    resumo: 'Desvantagem em jogadas de ataque e em testes de atributo enquanto durar o veneno.'
  },
  {
    id: 'caido',
    nome: 'Caído (Prone)',
    icone: '🛌',
    cor: '#f59e0b',
    resumo: 'Só pode rastejar (custa movimento extra) e ataca com desvantagem. Ataques até 1,5m contra você têm vantagem; à distância têm desvantagem.'
  },
  {
    id: 'atordoado',
    nome: 'Atordoado',
    icone: '💫',
    cor: '#eab308',
    resumo: 'Fica incapacitado, não pode se mover e falha automaticamente em salvaguardas de FOR e DES. Ataques contra você têm vantagem.'
  },
  {
    id: 'cego',
    nome: 'Cego',
    icone: '🙈',
    cor: '#64748b',
    resumo: 'Não enxerga e falha em testes que exigem visão. Seus ataques têm desvantagem e ataques contra você têm vantagem.'
  },
  {
    id: 'surdo',
    nome: 'Surdo',
    icone: '🔇',
    cor: '#94a3b8',
    resumo: 'Não consegue ouvir e falha automaticamente em qualquer teste de atributo que dependa da audição.'
  },
  {
    id: 'amedrontado',
    nome: 'Amedrontado',
    icone: '😱',
    cor: '#a855f7',
    resumo: 'Enquanto enxergar a fonte do medo, tem desvantagem em ataques e testes de atributo, e não pode se aproximar dela voluntariamente.'
  },
  {
    id: 'enfeiticado',
    nome: 'Enfeitiçado',
    icone: '💘',
    cor: '#ec4899',
    resumo: 'Não pode atacar nem alvejar quem o enfeitiçou com efeitos nocivos. O conjurador tem vantagem em testes sociais contra você.'
  },
  {
    id: 'paralisado',
    nome: 'Paralisado',
    icone: '⚡',
    cor: '#f97316',
    resumo: 'Incapacitado, não se move nem fala e falha em salvaguardas de FOR e DES. Ataques contra você têm vantagem e acertos até 1,5m são críticos.'
  },
  {
    id: 'restringido',
    nome: 'Restringido',
    icone: '🕸️',
    cor: '#d97706',
    resumo: 'Deslocamento reduzido a 0. Seus ataques e salvaguardas de DES têm desvantagem, e ataques contra você têm vantagem.'
  },
  {
    id: 'invisivel',
    nome: 'Invisível',
    icone: '👻',
    cor: '#38bdf8',
    resumo: 'Não pode ser visto sem magia ou sentido especial. Seus ataques têm vantagem e ataques contra você têm desvantagem.'
  },
  {
    id: 'inconsciente',
    nome: 'Inconsciente',
    icone: '💤',
    cor: '#ef4444',
    resumo: 'Incapacitado, cai no chão, larga o que segura e falha em salvaguardas de FOR e DES. Ataques têm vantagem e acertos até 1,5m são críticos.'
  },
  {
    id: 'petrificado',
    nome: 'Petrificado',
    icone: '🗿',
    cor: '#78716c',
    resumo: 'Transformado em pedra: incapacitado, tem resistência a todo dano e imunidade a veneno/doença. Ataques contra você têm vantagem.'
  },
  {
    id: 'concentrando',
    nome: 'Concentrando',
    icone: '🧠',
    cor: '#6366f1',
    resumo: 'Mantendo uma magia ativa. Ao sofrer dano, faça salvaguarda de CON (CD 10 ou metade do dano) para não perder a magia.'
  },
  {
    id: 'exaustao',
    nome: 'Exaustão',
    icone: '🥵',
    cor: '#dc2626',
    resumo: 'Penalidade cumulativa por nível de fadiga (D&D 2024: -2 em testes d20 e -1,5m de deslocamento por nível; no nível 6 você morre).'
  }
];

window.RPG.DATA.CONDITION_MAP = window.RPG.DATA.CONDITIONS.reduce((acc, c) => {
  acc[c.id] = c;
  return acc;
}, {});
