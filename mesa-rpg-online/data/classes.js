window.RPG = window.RPG || {};
window.RPG.DATA = window.RPG.DATA || {};

window.RPG.DATA.CLASSES = [
  // ================= CLASSES CLÁSSICAS D&D 5e / 2024 =================
  {
    id: 'barbaro', nome: 'Bárbaro', fonte: 'Livro do Jogador (5e / 2024)', dadoVida: '1d12', pvNivel1: 12,
    armaduras: 'Leves, Médias, Escudos', armas: 'Simples, Marciais', resistencias: ['FOR', 'CON'],
    pericias: '2 entre Atletismo, Intimidação, Lidar com Animais, Natureza, Percepção, Sobrevivência',
    corCard: '#b91c1c', cardImg: 'assets/cards/Cartao de Magia Barbaro.png',
    caracteristicas: [
      { nivel: 1, nome: 'Fúria & Defesa sem Armadura', desc: 'Vantagem em FOR, bônus de dano e resistência a dano cortante/perfurante/concussão. CA = 10 + DES + CON sem armadura.' },
      { nivel: 2, nome: 'Ataque Descuidado & Sentido de Perigo', desc: 'Pode atacar com vantagem concedendo vantagem contra si.' },
      { nivel: 5, nome: 'Ataque Extra & Movimento Rápido', desc: 'Dois ataques por ação e +3m de velocidade.' }
    ],
    subclasses: [
      { nome: 'Caminho do Furioso', desc: 'Frenesi e ataques extras em fúria.' },
      { nome: 'Caminho do Guerreiro Totêmico / Coração Selvagem', desc: 'Dons espirituais de Urso, Águia ou Lobo.' }
    ]
  },
  {
    id: 'bardo', nome: 'Bardo', fonte: 'Livro do Jogador (5e / 2024)', dadoVida: '1d8', pvNivel1: 8,
    armaduras: 'Leves', armas: 'Simples, Bestas de mão, Espadas longas/curtas, Rapieiras', resistencias: ['DES', 'CAR'],
    pericias: '3 quaisquer', corCard: '#9333ea', cardImg: 'assets/cards/Cartao de Magia Bardo.png',
    caracteristicas: [
      { nivel: 1, nome: 'Conjuração & Inspiração de Bardo (d6)', desc: 'Magias de Carisma e dados bônus para aliados.' },
      { nivel: 2, nome: 'Versatilidade & Canção de Descanso', desc: 'Metade do bônus de proficiência em testes sem proficiência.' },
      { nivel: 3, nome: 'Colégio de Bardo & Especialização', desc: 'Dobra proficiência em duas perícias.' }
    ],
    subclasses: [
      { nome: 'Colégio do Conhecimento', desc: 'Mais perícias, Palavras Cortantes e Segredos Mágicos extras.' },
      { nome: 'Colégio da Bravura', desc: 'Proficiência marcial e inspiração em combate.' }
    ]
  },
  {
    id: 'bruxo', nome: 'Bruxo', fonte: 'Livro do Jogador (5e / 2024)', dadoVida: '1d8', pvNivel1: 8,
    armaduras: 'Leves', armas: 'Simples', resistencias: ['SAB', 'CAR'],
    pericias: '2 entre Arcanismo, Enganação, História, Intimidação, Investigação, Natureza, Religião',
    corCard: '#6d28d9', cardImg: 'assets/cards/Cartao de Magia Bruxo.png',
    caracteristicas: [
      { nivel: 1, nome: 'Patrono Transcendental & Magia de Pacto', desc: 'Recupera espaços de magia em descanso curto.' },
      { nivel: 2, nome: 'Invocações Místicas', desc: 'Poderes arcanos passivos e melhorias para Rajada Mística.' },
      { nivel: 3, nome: 'Dádiva do Pacto', desc: 'Pacto da Corrente, da Lâmina ou do Tomo.' }
    ],
    subclasses: [
      { nome: 'O Corruptor', desc: 'PV temporários ao derrotar inimigos e magias de fogo.' },
      { nome: 'O Arquifada / Grande Antigo', desc: 'Ilusões feéricas ou telepatia e poder psíquico.' }
    ]
  },
  {
    id: 'clerigo', nome: 'Clérigo', fonte: 'Livro do Jogador (5e / 2024)', dadoVida: '1d8', pvNivel1: 8,
    armaduras: 'Leves, Médias, Escudos', armas: 'Simples', resistencias: ['SAB', 'CAR'],
    pericias: '2 entre História, Intuição, Medicina, Persuasão, Religião',
    corCard: '#ca8a04', cardImg: 'assets/cards/Cartao de Magia Clerigo.png',
    caracteristicas: [
      { nivel: 1, nome: 'Conjuração Divina & Domínio', desc: 'Prepara magias de Sabedoria.' },
      { nivel: 2, nome: 'Canalizar Divindade', desc: 'Expulsar Mortos-Vivos e poderes do Domínio.' }
    ],
    subclasses: [
      { nome: 'Domínio da Vida', desc: 'Cura amplificada e armadura pesada.' },
      { nome: 'Domínio da Luz / Guerra', desc: 'Magias radiantes ou ataques marciais extras.' }
    ]
  },
  {
    id: 'druida', nome: 'Druida', fonte: 'Livro do Jogador (5e / 2024)', dadoVida: '1d8', pvNivel1: 8,
    armaduras: 'Leves, Médias, Escudos (não-metal)', armas: 'Clavas, Adagas, Dardos, Azagaias, Maças, Bordões, Cimitarras', resistencias: ['INT', 'SAB'],
    pericias: '2 entre Arcanismo, Intuição, Lidar com Animais, Medicina, Natureza, Percepção, Religião, Sobrevivência',
    corCard: '#15803d', cardImg: 'assets/cards/Cartao de Magia Druida.png',
    caracteristicas: [
      { nivel: 1, nome: 'Druídico & Conjuração', desc: 'Idioma secreto e magias da natureza (Sabedoria).' },
      { nivel: 2, nome: 'Forma Selvagem & Círculo Druídico', desc: 'Transforma-se em bestas.' }
    ],
    subclasses: [
      { nome: 'Círculo da Lua', desc: 'Formas selvagens de combate mais poderosas.' },
      { nome: 'Círculo da Terra', desc: 'Recuperação natural de espaços de magia.' }
    ]
  },
  {
    id: 'feiticeiro', nome: 'Feiticeiro', fonte: 'Livro do Jogador (5e / 2024)', dadoVida: '1d6', pvNivel1: 6,
    armaduras: 'Nenhuma', armas: 'Adagas, Dardos, Fundas, Bordões, Bestas leves', resistencias: ['CON', 'CAR'],
    pericias: '2 entre Arcanismo, Enganação, Intimidação, Intuição, Persuasão, Religião',
    corCard: '#dc2626', cardImg: 'assets/cards/Cartao de Magia Feiticeiro.png',
    caracteristicas: [
      { nivel: 1, nome: 'Conjuração & Origem da Feitiçaria', desc: 'Magia inata baseada em Carisma.' },
      { nivel: 2, nome: 'Fonte de Magia (Pontos de Feitiçaria)', desc: 'Converte espaços e alimenta Metamagia.' },
      { nivel: 3, nome: 'Metamagia', desc: 'Altera alcance, duração, alvos ou velocidade das magias.' }
    ],
    subclasses: [
      { nome: 'Linhagem Dracônica', desc: 'CA natural 13+DES e afinidade elemental.' },
      { nome: 'Magia Selvagem', desc: 'Marés do Caos e surtos mágicos imprevisíveis.' }
    ]
  },
  {
    id: 'guerreiro', nome: 'Guerreiro', fonte: 'Livro do Jogador + Heróis Góticos', dadoVida: '1d10', pvNivel1: 10,
    armaduras: 'Todas as Armaduras e Escudos', armas: 'Simples, Marciais', resistencias: ['FOR', 'CON'],
    pericias: '2 entre Acrobacia, Atletismo, História, Intimidação, Intuição, Lidar com Animais, Percepção, Sobrevivência',
    corCard: '#475569', cardImg: 'assets/cards/Cartao de Magia Guerreiro.png',
    caracteristicas: [
      { nivel: 1, nome: 'Estilo de Luta & Retomar o Fôlego', desc: 'Recupera 1d10 + nível de PV com ação bônus.' },
      { nivel: 2, nome: 'Surto de Ação', desc: 'Uma ação adicional no turno (1x por descanso curto).' },
      { nivel: 5, nome: 'Ataque Extra', desc: '2 ataques (3 no nv.11, 4 no nv.20).' }
    ],
    subclasses: [
      { nome: 'Campeão / Mestre de Batalha', desc: 'Crítico 19-20 ou manobras com dados de superioridade.' },
      { nome: 'Caçador de Monstros (Heróis Góticos)', desc: 'Nv.3: +2 perícias, 4 Dados de Superioridade (d8 -> d10 nv.10 -> d12 nv.18) para ataque/dano/salvaguarda mental/Percepção, Misticismo (Detectar Magia ritual + Proteção contra Bem e Mal). Nv.7: Matador de Monstros (gasta até 2 dados com dano máximo contra aberrações, fadas, demônios e mortos-vivos).' }
    ]
  },
  {
    id: 'ladino', nome: 'Ladino', fonte: 'Livro do Jogador + Heróis Góticos', dadoVida: '1d8', pvNivel1: 8,
    armaduras: 'Leves', armas: 'Simples, Bestas de mão, Espadas longas/curtas, Rapieiras', resistencias: ['DES', 'INT'],
    pericias: '4 entre Acrobacia, Atletismo, Atuação, Enganação, Furtividade, Intimidação, Intuição, Investigação, Percepção, Persuasão, Prestidigitação',
    corCard: '#334155', cardImg: 'assets/cards/Cartao de Magia Ladino.png',
    caracteristicas: [
      { nivel: 1, nome: 'Especialização & Ataque Furtivo (1d6+)', desc: 'Dano extra com vantagem ou aliado adjacente.' },
      { nivel: 2, nome: 'Ação Astuta', desc: 'Disparada, Desengajar ou Esconder como ação bônus.' },
      { nivel: 5, nome: 'Esquiva Sobrenatural', desc: 'Reduz dano de um ataque pela metade como reação.' }
    ],
    subclasses: [
      { nome: 'Ladrão / Assassino', desc: 'Mãos rápidas ou crítico automático contra surpresos.' },
      { nome: 'Inquisitivo (Heróis Góticos)', desc: 'Nv.3: Ouvido para Mentiras (mínimo 8 em Intuição), Olho para Detalhes (Percepção/Investigação como ação bônus) e Combate Perspicaz (Intuição vs Enganação libera Ataque Furtivo sem vantagem). Nv.9: Olhar Fixo. Nv.13: Olhar Infalível (sente ilusões a 9m). Nv.17: Olho para Fraquezas (+2d6 no Furtivo).' }
    ]
  },
  {
    id: 'mago', nome: 'Mago', fonte: 'Livro do Jogador (5e / 2024)', dadoVida: '1d6', pvNivel1: 6,
    armaduras: 'Nenhuma', armas: 'Adagas, Dardos, Fundas, Bordões, Bestas leves', resistencias: ['INT', 'SAB'],
    pericias: '2 entre Arcanismo, História, Intuição, Investigação, Medicina, Religião',
    corCard: '#1d4ed8', cardImg: 'assets/cards/Cartao de Magia Mago.png',
    caracteristicas: [
      { nivel: 1, nome: 'Grimório, Conjuração & Recuperação Arcana', desc: 'Prepara magias por Inteligência e recupera espaços em descanso curto.' },
      { nivel: 2, nome: 'Tradição Arcana', desc: 'Especialização em uma escola de magia.' }
    ],
    subclasses: [
      { nome: 'Escola de Evocação', desc: 'Esculpir Magias protege aliados de áreas de efeito.' },
      { nome: 'Escola de Abjuração / Adivinhação', desc: 'Égide Arcana ou dados de Portento.' }
    ]
  },
  {
    id: 'monge', nome: 'Monge', fonte: 'Livro do Jogador (5e / 2024)', dadoVida: '1d8', pvNivel1: 8,
    armaduras: 'Nenhuma', armas: 'Simples, Espadas curtas', resistencias: ['FOR', 'DES'],
    pericias: '2 entre Acrobacia, Atletismo, Furtividade, História, Intuição, Religião',
    corCard: '#0d9488', cardImg: 'assets/cards/Cartao de Magia Guerreiro.png',
    caracteristicas: [
      { nivel: 1, nome: 'Defesa sem Armadura & Artes Marciais', desc: 'CA = 10 + DES + SAB; ataque desarmado como ação bônus.' },
      { nivel: 2, nome: 'Ki / Foco & Movimento sem Armadura', desc: 'Rajada de Golpes, Defesa Paciente e Passo do Vento.' }
    ],
    subclasses: [
      { nome: 'Caminho da Mão Aberta', desc: 'Empurra, derruba e retira reações com Rajada de Golpes.' },
      { nome: 'Caminho das Sombras', desc: 'Teleporte entre sombras e artes furtivas.' }
    ]
  },
  {
    id: 'paladino', nome: 'Paladino', fonte: 'Livro do Jogador (5e / 2024)', dadoVida: '1d10', pvNivel1: 10,
    armaduras: 'Todas as Armaduras e Escudos', armas: 'Simples, Marciais', resistencias: ['SAB', 'CAR'],
    pericias: '2 entre Atletismo, Intimidação, Intuição, Medicina, Persuasão, Religião',
    corCard: '#b45309', cardImg: 'assets/cards/Cartao de Magia Paladino.png',
    caracteristicas: [
      { nivel: 1, nome: 'Sentido Divino & Cura pelas Mãos', desc: 'Reserva de cura igual a 5 x nível de Paladino.' },
      { nivel: 2, nome: 'Estilo de Luta, Conjuração & Destruição Divina', desc: 'Gasta espaço de magia para +2d8 radiante (+1d8/nível).' },
      { nivel: 6, nome: 'Aura de Proteção', desc: 'Soma modificador de Carisma às salvaguardas de aliados a 3m.' }
    ],
    subclasses: [
      { nome: 'Juramento da Devoção', desc: 'Arma Sagrada e proteção contra encantamento.' },
      { nome: 'Juramento da Vingança', desc: 'Voto de Inimizade para vantagem constante contra um alvo.' }
    ]
  },
  {
    id: 'ranger', nome: 'Patrulheiro (Ranger)', fonte: 'Livro do Jogador (5e / 2024)', dadoVida: '1d10', pvNivel1: 10,
    armaduras: 'Leves, Médias, Escudos', armas: 'Simples, Marciais', resistencias: ['FOR', 'DES'],
    pericias: '3 entre Atletismo, Furtividade, Intuição, Investigação, Lidar com Animais, Natureza, Percepção, Sobrevivência',
    corCard: '#166534', cardImg: 'assets/cards/Cartao de Magia Ranger.png',
    caracteristicas: [
      { nivel: 1, nome: 'Inimigo Favorito & Explorador Natural', desc: 'Rastreamento superior e Marca do Caçador (2024).' },
      { nivel: 2, nome: 'Estilo de Luta & Conjuração', desc: 'Magias de Sabedoria voltadas a caça e natureza.' }
    ],
    subclasses: [
      { nome: 'Caçador', desc: 'Matador de Colossos ou Quebrador de Hordas.' },
      { nome: 'Mestre das Bestas', desc: 'Companheiro animal em combate.' }
    ]
  },

  // ================= CLASSES HOMEBREW =================
  {
    id: 'ninja', nome: 'Ninja (Homebrew)', fonte: 'Guia de Classe — Ninja (Biblioteca Élfica)', dadoVida: '1d8', pvNivel1: 8,
    armaduras: 'Nenhuma', armas: 'Simples, Besta de mão, Katana (Espada longa), Wakizashi (Espada curta), Shuriken (Dardos)',
    resistencias: ['DES', 'INT'],
    pericias: '4 entre Atletismo, Acrobacia, Prestidigitação, Furtividade, Investigação, Intuição, Percepção, Enganação',
    corCard: '#1e293b', cardImg: 'assets/cards/Cartao de Magia Ladino.png',
    equipamentoInicial: 'Katana ou Wakizashi; Wakizashi ou Besta de Mão + 20 flechas; Conjunto de Ninja (10 po: mochila, 20 estrepes, 3m fio, pé de cabra, 4 óleos, 4 velas, 3 rações, 3 frascos, 15m corda).',
    caracteristicas: [
      { nivel: 1, nome: 'Símbolos de Clã & Esquiva Ninja', desc: 'Comunicação secreta do clã. Soma modificador de Inteligência à CA quando sem armadura.' },
      { nivel: 2, nome: 'Grande Salto', desc: 'Salto em distância/altura usa 2x Força sem corrida prévia (3x no nv.11).' },
      { nivel: 3, nome: 'Caminho do Ninja', desc: 'Escolha entre Caminho Fantasma, Lobo Solitário ou Shinobi.' },
      { nivel: 5, nome: 'Golpe Preciso', desc: 'Dano adicional em ataques com armas: +1d4 (nv.5), +1d6 (nv.10), +2d6 (nv.14), +2d8 (nv.18), +3d8 (nv.20).' },
      { nivel: 7, nome: 'Evasão', desc: 'Zero dano ao passar em salvaguarda de Destreza, metade se falhar.' },
      { nivel: 15, nome: 'Sempre Alerta', desc: 'Não pode ficar surpreso e tem vantagem na 1ª rodada contra quem ainda não agiu.' }
    ],
    subclasses: [
      { nome: 'Caminho Fantasma', desc: 'Energia Espectral (3/5/7 pts): Passo das Sombras (invisível), Esquiva Fantasma, Passo Fantasma (Plano Etéreo), Golpe Fantasma e Visão Fantasmagórica.' },
      { nome: 'Lobo Solitário', desc: 'Armas marciais + armaduras leves, Kuro Duko (venenos com +Prof na CD), Ataque Extra (nv.6), Lâmina de Prata +1 (nv.9), Golpe dos Três Cortes (nv.14), Totsugeki (nv.17) e Golpe dos Cem Cortes (Golpe Preciso vira d12 no nv.20).' },
      { nome: 'Shinobi', desc: 'Conjuração arcana (INT), Reflexo da Lâmina (truque + ataque no nv.6), Magia Silenciosa (sem verbal no nv.9), Brilho da Lâmina (nv.14) e Duplicidade (nv.17).' }
    ]
  },
  {
    id: 'cacador_sangue', nome: 'Caçador de Sangue / Blood Hunter (Homebrew)', fonte: 'Homebrew — Caçador de Sangue (Biblioteca Élfica)', dadoVida: '1d10', pvNivel1: 10,
    armaduras: 'Leves, Médias, Escudos', armas: 'Simples, Marciais', resistencias: ['FOR', 'SAB'],
    pericias: '3 entre Atletismo, Acrobacia, Arcanismo, Investigação, Intuição, Sobrevivência',
    corCard: '#881337', cardImg: 'assets/cards/Cartao de Magia Bruxo.png',
    caracteristicas: [
      { nivel: 1, nome: 'Perdição do Caçador & Maldição de Sangue', desc: 'Vantagem para rastrear fadas, corruptores e mortos-vivos; maldições de hemocraft amplificáveis pagando PV.' },
      { nivel: 2, nome: 'Estilo de Luta & Ritual Vermelho', desc: 'Imbui sua arma com dano elemental pagando dano necrótico igual ao seu dado de Ritual.' },
      { nivel: 3, nome: 'Ordem do Caçador de Sangue', desc: 'Escolha sua Ordem especializada.' },
      { nivel: 15, nome: 'Visão da Sepultura / Fisiologia Robusta', desc: 'Vê através de escuridão mágica e invisibilidade a 9m (ou imunidade a veneno no Mutante).' },
      { nivel: 18, nome: 'Espírito Vingativo', desc: 'Ao cair a 0 PV, projeta sua alma para continuar lutando imune a frio, necrótico e armas não-mágicas.' }
    ],
    subclasses: [
      { nome: 'Ordem do Licantropo', desc: 'Abraça e controla a transformação híbrida bestial em combate.' },
      { nome: 'Ordem do Mutante', desc: 'Cria mutagênicos alquímicos (Familiarizado, Crueldade, Impermeável, Mobilidade, Precisão, Rapidez, Reconstrução) com bônus e efeitos colaterais.' },
      { nome: 'Ordem da Alma Profana', desc: 'Pacto sombrio com patronos (O Imortal, O Celestial, O Hexblade, etc.) e magia de pacto.' },
      { nome: 'Ordem do Caçador de Fantasmas', desc: 'Ritual da Alvorada contra mortos-vivos e criaturas etéreas.' }
    ]
  },
  {
    id: 'cavaleiro_dragao', nome: 'Cavaleiro do Dragão / Dragon Knight (Homebrew)', fonte: 'Homebrew — Cavaleiro do Dragão (Biblioteca Élfica)', dadoVida: '1d8', pvNivel1: 8,
    armaduras: 'Todas as Armaduras e Escudos', armas: 'Simples, Marciais', resistencias: ['FOR', 'CON'],
    pericias: '2 entre Acrobacia, Atletismo, Atuação, Investigação, Intimidação, Lidar com Animais, Natureza, Percepção, Sobrevivência',
    corCard: '#c2410c', cardImg: 'assets/cards/Cartao de Magia Feiticeiro.png',
    caracteristicas: [
      { nivel: 1, nome: 'Obter o Dragão & Estilo de Luta', desc: 'Vincula-se a um companheiro dragão que cresce junto com você.' },
      { nivel: 2, nome: 'Direção do Senhor', desc: 'Coordena ações táticas em conjunto com seu dragão.' },
      { nivel: 3, nome: 'Ataque de Sopro & Senhor do Dragão', desc: 'Libera o sopro elemental do vínculo dracônico e escolhe sua prática.' },
      { nivel: 5, nome: 'Coração do Dragão & Ataque Extra', desc: 'Dois ataques e sinergia ampliada.' },
      { nivel: 9, nome: 'Rugido do Medo & Fortitude Dracônica (nv.11)', desc: 'Intimidação em área e resistência dracônica.' },
      { nivel: 17, nome: 'Resistência Lendária & Semelhança Dracônica (nv.20)', desc: 'Ápice do poder de um Cavaleiro do Dragão.' }
    ],
    subclasses: [
      { nome: 'Prática da Garra', desc: 'Foco em dano corpo a corpo coordenado entre cavaleiro e dragão.' },
      { nome: 'Prática da Escama / Olho', desc: 'Defesa elemental ou domínio arcano/sensorial dracônico.' }
    ]
  },
  {
    id: 'espadachim_espiritual', nome: 'O Espadachim Espiritual (Homebrew)', fonte: 'Homebrew — O Espadachim Espiritual (Ewerton Costa)', dadoVida: '1d10', pvNivel1: 10,
    armaduras: 'Leves e Médias', armas: 'Simples e Marciais de corpo a corpo', resistencias: ['SAB', 'CON'],
    pericias: '2 entre Atletismo, Acrobacia, Intimidação, Medicina, Natureza, Percepção, Religião',
    corCard: '#0284c7', cardImg: 'assets/cards/Cartao de Magia Paladino.png',
    equipamentoInicial: 'Qualquer arma simples ou marcial; pacote de explorador ou aventureiro; armadura de couro batido ou brunea.',
    caracteristicas: [
      { nivel: 1, nome: 'Pacto Espiritual (Dano 1d4 -> 1d12)', desc: 'Molda uma ou duas armas a partir da própria alma; materializa/desmaterializa com ação bônus. Ninguém mais pode empunhá-la. Dano do Pacto: 1d4 (nv.1), 1d6 (nv.5), 1d8 (nv.9), 1d10 (nv.13), 1d12 (nv.17).' },
      { nivel: 2, nome: 'Estilo de Luta', desc: 'Especialização marcial com sua lâmina espiritual.' },
      { nivel: 3, nome: 'Arquétipo Espiritual', desc: 'Define a natureza do espírito dentro de sua arma.' },
      { nivel: 5, nome: 'Ataque Duplo & Manifestação Espiritual (nv.6)', desc: 'Dois ataques por ação e projeção espiritual da arma.' },
      { nivel: 9, nome: 'Fome Espiritual & Meditação Espiritual (nv.11)', desc: 'Sustento e foco através do vínculo com a arma.' },
      { nivel: 14, nome: 'Manifestação Devastadora & Marca da Morte (nv.20)', desc: 'Liberação máxima da alma da espada.' }
    ],
    subclasses: [
      { nome: 'Arquétipo Espiritual Customizável', desc: 'Defina a personalidade e o poder elemental/espiritual da sua lâmina viva.' }
    ]
  }
];
