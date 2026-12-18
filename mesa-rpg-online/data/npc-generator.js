window.RPG = window.RPG || {};
window.RPG.DATA = window.RPG.DATA || {};

window.RPG.DATA.NPC_GEN = {
  NOMES: {
    masculinos: [
      'Aldric', 'Balthazar', 'Bram', 'Cassian', 'Cedric', 'Dorian', 'Edrin',
      'Falco', 'Garrick', 'Halvor', 'Ivar', 'Jorik', 'Kaelen', 'Lorcan',
      'Malrik', 'Noren', 'Orin', 'Peregrin', 'Quentin', 'Rowan', 'Silas',
      'Torin', 'Ulric', 'Vaelen', 'Wendel', 'Xander', 'Yorick', 'Zarek'
    ],
    femininos: [
      'Aelina', 'Astrid', 'Brena', 'Camille', 'Daria', 'Elara', 'Freya',
      'Gwendolyn', 'Helena', 'Isolde', 'Jora', 'Kaelith', 'Linnea', 'Lyra',
      'Mirella', 'Morgana', 'Nadia', 'Oriana', 'Petra', 'Ravenna', 'Seraphina',
      'Sybil', 'Talia', 'Ursula', 'Vespera', 'Wren', 'Ysabel', 'Zora'
    ],
    neutros: [
      'Arden', 'Briar', 'Corin', 'Devon', 'Ellis', 'Fen', 'Gale', 'Hollis',
      'Indigo', 'Jaden', 'Kiran', 'Linden', 'Marlowe', 'Noa', 'Onyx',
      'Quinn', 'River', 'Sage', 'Tamsin', 'Vale'
    ]
  },

  SOBRENOMES: [
    'Ferroforte', 'Corvo-Negro', 'da Ponte Velha', 'Vento-Frio', 'Lâmina-Cinza',
    'Mão-de-Prata', 'do Brejo', 'Pedra-Larga', 'Chama-Baixa', 'Olho-de-Falcão',
    'da Torre Quebrada', 'Valen', 'Montenegro', 'Sombra-Curta', 'Barba-de-Cobre',
    'Fio-de-Ouro', 'da Encruzilhada', 'Lobo-Manco', 'Sangue-Frio', 'do Pinhal',
    'Pena-Rápida', 'Coração-de-Pedra', 'Voss', 'Kestrel', 'Draven', 'Cinder',
    'Alvorada', 'das Cinzas', 'Maré-Alta', 'Sino-Quebrado', 'Meia-Noite',
    'da Guilda', 'Sem-Rumo', 'Espinho-Branco', 'Ouro-Velho', 'do Cais'
  ],

  RACAS_FALLBACK: [
    'Humano', 'Anão', 'Elfo', 'Halfling', 'Draconato',
    'Gnomo', 'Meio-Elfo', 'Meio-Orc / Orc', 'Tiefling', 'Genasi'
  ],

  ARQUETIPOS: [
    {
      id: 'civil',
      nome: 'Civil / Mercador',
      cor: '#10b981',
      tokenTipo: 'npc',
      hpMin: 6,
      hpMax: 14,
      caMin: 10,
      caMax: 12,
      iniMin: -1,
      iniMax: 1,
      atqMin: 1,
      atqMax: 3,
      ataqueNome: 'Adaga ou Clava',
      dano: '1d4',
      ocupacoes: [
        'Taverneiro(a)', 'Ferreiro(a)', 'Boticário(a)', 'Mercador(a) de Especiarias',
        'Estalajadeiro(a)', 'Joalheiro(a)', 'Carpinteiro(a)', 'Cocheiro(a)',
        'Padeiro(a)', 'Livreiro(a)', 'Curandeiro(a) de Vila', 'Agiota do Mercado'
      ]
    },
    {
      id: 'guarda',
      nome: 'Guarda / Soldado',
      cor: '#3b82f6',
      tokenTipo: 'npc',
      hpMin: 16,
      hpMax: 34,
      caMin: 15,
      caMax: 18,
      iniMin: 0,
      iniMax: 2,
      atqMin: 3,
      atqMax: 5,
      ataqueNome: 'Lança ou Espada Longa',
      dano: '1d8+2',
      ocupacoes: [
        'Sentinela da Muralha', 'Capitão(ã) da Guarda', 'Patrulheiro(a) de Estrada',
        'Escudeiro(a) Veterano(a)', 'Mercenário(a) Contratado(a)', 'Sargento da Milícia',
        'Guarda-Costas', 'Besteiro(a) da Torre'
      ]
    },
    {
      id: 'nobre',
      nome: 'Nobre / Político',
      cor: '#a855f7',
      tokenTipo: 'npc',
      hpMin: 10,
      hpMax: 22,
      caMin: 12,
      caMax: 15,
      iniMin: 0,
      iniMax: 2,
      atqMin: 2,
      atqMax: 4,
      ataqueNome: 'Rapieira Cerimonial',
      dano: '1d8+1',
      ocupacoes: [
        'Barão / Baronesa Local', 'Conselheiro(a) do Duque', 'Emissário(a) Diplomático(a)',
        'Magistrado(a) da Corte', 'Herdeiro(a) Endividado(a)', 'Colecionador(a) de Relíquias',
        'Chanceler da Cidade', 'Mecenas das Artes'
      ]
    },
    {
      id: 'mistico',
      nome: 'Místico / Sábio',
      cor: '#6366f1',
      tokenTipo: 'npc',
      hpMin: 14,
      hpMax: 28,
      caMin: 11,
      caMax: 14,
      iniMin: 0,
      iniMax: 3,
      atqMin: 4,
      atqMax: 6,
      ataqueNome: 'Raio Arcano ou Cajado',
      dano: '1d10',
      ocupacoes: [
        'Arquivista Arcano(a)', 'Sacerdote / Sacerdotisa', 'Alquimista Excêntrico(a)',
        'Astrólogo(a) Recluso(a)', 'Eremita Druídico(a)', 'Cartógrafo(a) de Ruínas',
        'Oráculo de Estrada', 'Encantador(a) de Runas'
      ]
    },
    {
      id: 'bandido',
      nome: 'Bandido / Ladino',
      cor: '#f59e0b',
      tokenTipo: 'monster',
      hpMin: 14,
      hpMax: 30,
      caMin: 13,
      caMax: 15,
      iniMin: 2,
      iniMax: 4,
      atqMin: 4,
      atqMax: 6,
      ataqueNome: 'Adaga ou Arco Curto',
      dano: '1d6+3',
      ocupacoes: [
        'Contrabandista do Porto', 'Batedor(a) de Carteiras', 'Espião(ã) da Guilda',
        'Salteador(a) de Estradas', 'Informante das Sombras', 'Falsificador(a) de Selos',
        'Caçador(a) de Recompensas', 'Arrombador(a) de Cofres'
      ]
    },
    {
      id: 'vilao',
      nome: 'Vilão',
      cor: '#ef4444',
      tokenTipo: 'monster',
      hpMin: 38,
      hpMax: 78,
      caMin: 15,
      caMax: 18,
      iniMin: 1,
      iniMax: 4,
      atqMin: 5,
      atqMax: 8,
      ataqueNome: 'Lâmina Sombria ou Magia Maligna',
      dano: '2d6+4',
      ocupacoes: [
        'Cultista Fanático(a)', 'Necromante Ambicioso(a)', 'Líder de Facção Criminosa',
        'Inquisidor(a) Corrupto(a)', 'Cavaleiro(a) Caído(a)', 'Bruxo(a) Pactuado(a)',
        'Assassino(a) de Elite', 'Tirano(a) Local'
      ]
    }
  ],

  APARENCIAS: [
    'Tem uma cicatriz antiga atravessando a sobrancelha esquerda e olhar sempre atento.',
    'Usa um manto gasto de veludo vinho preso por um broche de prata oxidada.',
    'Possui olhos de cores diferentes (um âmbar e outro cinzento) e postura rígida.',
    'Tem os dedos permanentemente manchados de tinta azul e fuligem de velas.',
    'Exibe tranças compridas presas com anéis de latão que tinem quando caminha.',
    'Manca levemente da perna direita, apoiando-se em uma bengala entalhada em osso.',
    'Veste roupas impecáveis, mas sempre usa luvas de couro escuro mesmo em dias quentes.',
    'Tem sardas marcantes, sorriso largo e falta metade do dente canino esquerdo.',
    'Carrega um amuleto de ferro frio sobre o peito e tem olheiras fundas de insônia.',
    'É surpreendentemente alto(a) e magro(a), com ombros curvados como quem evita bater a cabeça.',
    'Traz tatuagens geométricas discretas subindo do pulso até a gola da túnica.',
    'Tem cabelos precocemente grisalhos presos em um coque firme com um grampo de aço.',
    'Usa um tapa-olho de couro costurado à mão e exala cheiro suave de cravo e pinho.',
    'Tem mãos calejadas de trabalho pesado e uma queimadura antiga no antebraço.',
    'Veste um avental repleto de bolsos cheios de frascos, chaves e pergaminhos enrolados.',
    'Ostenta um anel de sinete pesado demais para o dedo, que gira sem parar.',
    'Tem voz grave contrastando com a estatura miúda e o rosto de aparência jovem.',
    'Carrega uma pequena gaiola ou bolsa com um animalzinho inquieto (rato, corvo ou lagarto).',
    'Usa botas de viagem sempre cobertas de lama seca e um chapéu de aba caída.',
    'Tem o nariz levemente torto de uma briga antiga e sobrancelhas muito espessas.',
    'Usa óculos de aro fino presos por uma corrente de cobre e pisca devagar.',
    'Tem a pele pálida e uma mecha totalmente branca bem no centro da testa.',
    'Anda sempre com um caderno encadernado em couro surrado debaixo do braço.',
    'Usa um lenço bordado cobrindo o pescoço para esconder uma marca de nascença.'
  ],

  MANIAS: [
    'Fala em sussurros e se inclina perto demais, como se toda conversa fosse segredo de Estado.',
    'Joga uma moeda de cobre para o alto sempre que precisa pensar antes de responder.',
    'Esquece nomes facilmente e inventa apelidos carinhosos (ou irritantes) para o grupo.',
    'Cita provérbios antigos de forma levemente errada, mas com total convicção.',
    'Pigarreia duas vezes antes de mentir ou omitir um detalhe importante.',
    'Fala muito rápido e se interrompe no meio da frase para corrigir a própria escolha de palavras.',
    'Olha constantemente para a porta ou janela enquanto conversa, medindo rotas de fuga.',
    'Ri de forma seca e curta nos momentos mais tensos para disfarçar nervosismo.',
    'Anota discretamente o que os aventureiros dizem em um pedaço de pergaminho.',
    'Trata todo mundo com formalidade exagerada, chamando até bandidos de "vossa graça".',
    'Mastiga raminhos de hortelã ou gengibre enquanto fala, gesticulando com a mão livre.',
    'Repete a última palavra da frase do interlocutor antes de dar sua própria resposta.',
    'Sempre tenta pechinchar ou cobrar uma taxa simbólica até por informações simples.',
    'Fala de si mesmo(a) na terceira pessoa quando fica irritado(a) ou orgulhoso(a).',
    'Evita olhar diretamente nos olhos e prefere conversar encarando as armas dos heróis.',
    'Suspira dramaticamente antes de começar qualquer explicação, como se carregasse o mundo.',
    'Tamborila os dedos sobre a mesa ou no cabo da arma seguindo o ritmo de uma canção antiga.',
    'Faz pausas longas e silenciosas depois de perguntas difíceis, testando a paciência alheia.',
    'Elogia excessivamente um detalhe pequeno (como as botas ou o escudo) de quem acabou de conhecer.',
    'Tossiu uma vez no passado e agora insiste em oferecer chá amargo para qualquer visitante.',
    'Confunde direções (esquerda e direita) ao dar mapas ou instruções de caminho.',
    'Abaixa a voz sempre que menciona nobres, magia ou mortos-vivos.'
  ],

  SEGREDOS: {
    geral: [
      'Deve uma soma impagável à guilda de ladrões local e precisa de dinheiro até o fim da lua.',
      'Presenciou um crime cometido por uma figura respeitada da cidade e vive com medo de ser descoberto(a).',
      'Esconde uma relíquia amaldiçoada no fundo falso de um baú e procura alguém confiável para se livrar dela.',
      'Está usando um nome falso para fugir de um passado sangrento em outra província.',
      'Sustenta secretamente um orfanato ou abrigo usando recursos de origem duvidosa.',
      'Fez um favor a uma entidade feérica ou infernal e sabe que a cobrança está próxima.',
      'Suspeita que alguém muito próximo foi substituído por um metamorfo ou espião.',
      'Guarda a metade de um mapa antigo que leva a uma cripta esquecida sob a cidade.',
      'Sofre de uma maldição leve que piora a cada lua cheia e busca discretamente uma cura.',
      'Está planejando fugir da cidade na próxima caravana sem avisar ninguém.'
    ],
    civil: [
      'Mistura ingredientes raros contrabandeados nos produtos para superar os concorrentes.',
      'A adega do estabelecimento conecta-se a um túnel antigo usado por contrabandistas à noite.',
      'Comprou sem saber um objeto roubado de um nobre poderoso e agora teme a guarda.'
    ],
    guarda: [
      'Aceita suborno de uma facção local para fazer vista grossa em um portão específico às quintas.',
      'Desobedeceu uma ordem cruel no passado e carrega culpa pelos colegas que perdeu.',
      'Desconfia que o próprio comandante está trabalhando para o inimigo, mas não tem provas.'
    ],
    nobre: [
      'A fortuna da família acabou há anos; mantém as aparências apenas com empréstimos perigosos.',
      'Financia em segredo um grupo rebelde para derrubar um rival político na corte.',
      'Chantageia dois conselheiros da cidade usando cartas íntimas trancadas no cofre pessoal.'
    ],
    mistico: [
      'Acredita ter libertado algo antigo durante uma pesquisa recente e tenta selá-lo sem pedir ajuda.',
      'Perdeu parte de sua conexão mágica e compensa usando truques alquímicos e blefe.',
      'Recebe visões recorrentes envolvendo justamente os aventureiros que acabaram de chegar.'
    ],
    bandido: [
      'Pretende trair o próprio bando e entregar o esconderijo em troca de anistia.',
      'Rouba apenas alvos escolhidos por um cliente misterioso que paga em moedas antigas.',
      'Está procurando o irmão/irmã desaparecido(a) que caiu nas mãos de um culto local.'
    ],
    vilao: [
      'Usa uma fachada respeitável na cidade enquanto coordena rituais sombrios nos arredores.',
      'Planeja envenenar ou sequestrar uma autoridade durante o próximo festival público.',
      'Acredita sinceramente que seus atos cruéis são a única forma de impedir uma catástrofe maior.'
    ]
  }
};
