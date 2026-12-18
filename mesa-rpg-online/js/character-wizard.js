window.RPG = window.RPG || {};

/**
 * Assistente de Criação de Personagem ("Vamos montar sua ficha?")
 * - Fase 1: Escolha direta de Raça/Classe ou Teste de Personalidade (5 perguntas)
 * - Fase 2: Etapas guiadas de Atributos (A), Perícias & Equipamento (B),
 *           Magias/Habilidades Nível 1 (C) e Identidade + Resumo Final (D)
 * - Salva snapshot inicial de Nível 1 (level1Snapshot) para preparar a Fase 3 (Level Up).
 */
window.RPG.wizard = (function () {
  const ARRAY_PADRAO = [15, 14, 13, 12, 10, 8];
  const ATTRS = ['FOR', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
  const TODAS_PERICIAS = [
    'Acrobacia', 'Arcanismo', 'Atletismo', 'Atuação', 'Enganação', 'Furtividade',
    'História', 'Intimidação', 'Intuição', 'Investigação', 'Lidar com Animais',
    'Medicina', 'Natureza', 'Percepção', 'Persuasão', 'Prestidigitação', 'Religião', 'Sobrevivência'
  ];

  const CLASSES_PADRAO_IDS = [
    'barbaro', 'bardo', 'bruxo', 'clerigo', 'druida', 'feiticeiro',
    'guerreiro', 'ladino', 'mago', 'monge', 'paladino', 'ranger'
  ];

  const NOMES_SUGERIDOS = [
    'Kaelen Sombraférrea', 'Lyra Ventoprato', 'Thorgar Martelo-de-Cinzas', 'Seraphina Alvorada',
    'Dorian Corvonegro', 'Elowen Folhaverde', 'Garrick Pedralta', 'Mira Passoleve',
    'Sylas Estrela-Guia', 'Brynja Fogo-do-Norte', 'Aldric Valemanso', 'Talia Rubro-Ouro'
  ];

  const ANTECEDENTES = [
    { nome: 'Forasteiro', traco: 'Sente-se mais seguro sob o céu aberto do que atrás de muralhas de pedra.' },
    { nome: 'Soldado', traco: 'Avalia qualquer ambiente em segundos procurando rotas de fuga e cobertura.' },
    { nome: 'Sábio', traco: 'Carrega anotações sobre ruínas antigas e não resiste a um bom mistério.' },
    { nome: 'Acólito', traco: 'Cita provérbios antigos nos momentos tensos para dar coragem aos aliados.' },
    { nome: 'Criminoso', traco: 'Tem sempre um plano B na manga e desconfia de acordos fáceis demais.' },
    { nome: 'Nobre', traco: 'Mantém a postura elegante mesmo no fundo de uma masmorra lamacenta.' },
    { nome: 'Artesão', traco: 'Examina armas, mecanismos e fechaduras com olhar crítico de especialista.' },
    { nome: 'Eremita', traco: 'Fala pouco, mas percebe intenções ocultas antes de todo mundo.' },
    { nome: 'Artista', traco: 'Transforma cada batalha em uma história digna de ser cantada na taverna.' },
    { nome: 'Marinheiro', traco: 'Confia na sorte dos ventos e nunca abandona um companheiro.' }
  ];

  // Guia amigável (Fase 1) para as 12 classes padrão
  const GUIA_CLASSES = {
    barbaro: {
      resumo: 'Guerreiro feroz que entra em Fúria para causar muito dano corpo a corpo e aguentar golpes pesados.',
      usaMagia: 'Não usa magia',
      facilidade: 'Fácil para iniciantes',
      corFacilidade: '#23a559',
      racaSugeridaId: 'meio_orc',
      motivoRaca: 'Meio-Orc / Orc combina com força bruta e aguenta ficar de pé mesmo ao cair a 0 PV.'
    },
    bardo: {
      resumo: 'Artista versátil que inspira aliados, resolve cenas na conversa e usa magias criativas de apoio e controle.',
      usaMagia: 'Usa muita magia',
      facilidade: 'Intermediária',
      corFacilidade: '#d97706',
      racaSugeridaId: 'meio_elfo',
      motivoRaca: 'Meio-Elfo oferece carisma natural e perícias extras ideais para brilhar dentro e fora do combate.'
    },
    bruxo: {
      resumo: 'Conjurador que fez um pacto místico para disparar rajadas de energia e magias fortes que recarregam rápido.',
      usaMagia: 'Usa magia de pacto',
      facilidade: 'Intermediária',
      corFacilidade: '#d97706',
      racaSugeridaId: 'tiefling',
      motivoRaca: 'Tiefling traz afinidade natural com Carisma e um visual sombrio/místico que encaixa no pacto.'
    },
    clerigo: {
      resumo: 'Campeão divino que cura o grupo, protege aliados com bênçãos e ainda encara combate com armadura e escudo.',
      usaMagia: 'Usa muita magia',
      facilidade: 'Intermediária',
      corFacilidade: '#d97706',
      racaSugeridaId: 'anao',
      motivoRaca: 'Anão traz resistência, vida extra e postura firme para segurar a linha enquanto cura a equipe.'
    },
    druida: {
      resumo: 'Guardião da natureza que conjura forças elementais, cura aliados e se transforma em animais selvagens.',
      usaMagia: 'Usa muita magia',
      facilidade: 'Mais tática',
      corFacilidade: '#7c3aed',
      racaSugeridaId: 'elfo',
      motivoRaca: 'Elfo (especialmente Elfo da Floresta) tem ligação natural com matas, agilidade e sentidos aguçados.'
    },
    feiticeiro: {
      resumo: 'Possui magia correndo nas veias e molda feitiços explosivos com Metamagia para virar o rumo da batalha.',
      usaMagia: 'Usa muita magia',
      facilidade: 'Intermediária',
      corFacilidade: '#d97706',
      racaSugeridaId: 'draconato',
      motivoRaca: 'Draconato combina com sangue mágico dracônico, presença marcante e sopro elemental.'
    },
    guerreiro: {
      resumo: 'Mestre de todas as armas e armaduras — direto, confiável e forte em qualquer tipo de combate.',
      usaMagia: 'Não usa magia',
      facilidade: 'Fácil para iniciantes',
      corFacilidade: '#23a559',
      racaSugeridaId: 'humano',
      motivoRaca: 'Humano é versátil, direto de jogar e se adapta a qualquer estilo de arma ou combate.'
    },
    ladino: {
      resumo: 'Ágil, furtivo e astuto: encontra armadilhas, abre fechaduras e acerta golpes precisos com Ataque Furtivo.',
      usaMagia: 'Não usa magia',
      facilidade: 'Fácil para iniciantes',
      corFacilidade: '#23a559',
      racaSugeridaId: 'halfling',
      motivoRaca: 'Halfling é discreto, ágil e Sortudo (rerrola 1 natural) — perfeito para manobras arriscadas.'
    },
    mago: {
      resumo: 'Estudioso da magia com o maior repertório de feitiços do jogo — tem uma resposta arcana para quase tudo.',
      usaMagia: 'Usa muita magia',
      facilidade: 'Mais tática',
      corFacilidade: '#7c3aed',
      racaSugeridaId: 'gnomo',
      motivoRaca: 'Gnomo oferece Inteligência afiada e proteção mental contra magias inimigas.'
    },
    monge: {
      resumo: 'Artista marcial veloz que luta com golpes desarmados em sequência, corre pelas paredes e desvia de projéteis.',
      usaMagia: 'Não usa magia',
      facilidade: 'Intermediária',
      corFacilidade: '#d97706',
      racaSugeridaId: 'elfo',
      motivoRaca: 'Elfo traz Destreza elevada e mobilidade excelente para entrar e sair de combate.'
    },
    paladino: {
      resumo: 'Cavaleiro juramentado que combina armadura pesada, golpes sagrados devastadores e aura de proteção para o grupo.',
      usaMagia: 'Usa magia moderada (Nv. 2+)',
      facilidade: 'Fácil para iniciantes',
      corFacilidade: '#23a559',
      racaSugeridaId: 'draconato',
      motivoRaca: 'Draconato soma Força e Carisma com presença heroica feita sob medida para um Paladino.'
    },
    ranger: {
      resumo: 'Explorador e caçador preciso com arco ou duas lâminas, especialista em rastrear inimigos e sobreviver nos ermos.',
      usaMagia: 'Usa magia moderada (Nv. 2+)',
      facilidade: 'Fácil para iniciantes',
      corFacilidade: '#23a559',
      racaSugeridaId: 'elfo',
      motivoRaca: 'Elfo soma Destreza, Percepção aguçada e visão no escuro para emboscadas e exploração.'
    }
  };

  // Explicações genéricas de fallback para atributos secundários/menores
  const EXPLICACAO_BASE = {
    FOR: 'Define força física, carregar peso e golpes corpo a corpo pesados.',
    DES: 'Ajuda na Iniciativa, esquiva (CA), furtividade e armas ágeis/arcos.',
    CON: 'Aumenta seus Pontos de Vida (PV) e resistência física.',
    INT: 'Usado para memória, investigação, conhecimentos e magias arcanas.',
    SAB: 'Importante para Percepção, intuição e resistir a efeitos mentais.',
    CAR: 'Define poder de persuasão, liderança e presença social.'
  };

  // Configuração única por classe (Fase 2: 12 classes padrão + fallback para Homebrews)
  const CONFIG_CLASSE = {
    barbaro: {
      ordem: ['FOR', 'CON', 'DES', 'SAB', 'CAR', 'INT'],
      principais: ['FOR', 'CON'],
      dicasAttr: {
        FOR: 'Principal! Aumenta acerto e dano dos seus golpes pesados em Fúria.',
        CON: 'Secundário! Dá muito mais PV e soma direto na sua Defesa sem Armadura.',
        DES: 'Ajuda na sua CA sem armadura e na Iniciativa.'
      },
      qtdPericias: 2,
      pericias: ['Atletismo', 'Intimidação', 'Lidar com Animais', 'Natureza', 'Percepção', 'Sobrevivência'],
      sugeridas: ['Atletismo', 'Percepção'],
      truquesNv1: 0,
      magiasNv1: 0,
      dicaMarcial: 'No nível 1, você usa Fúria (dano extra e resistência a dano físico) e Defesa sem Armadura (CA = 10 + DES + CON).',
      kits: [
        {
          nome: 'Kit Machado Pesado',
          desc: 'Machado Grande (1d12), 2 Machadinhas, 4 Azagaias e pacote de explorador.',
          caModo: 'unarmored_con', escudo: false,
          armas: [
            { nome: 'Machado Grande', attr: 'FOR', dado: '1d12', tipo: 'Cortante' },
            { nome: 'Azagaia', attr: 'FOR', dado: '1d6', tipo: 'Perfurante' }
          ],
          itens: 'Machado Grande, 2 Machadinhas, 4 Azagaias, mochila, saco de dormir e 10 dias de ração.'
        },
        {
          nome: 'Kit Espada & Escudo',
          desc: 'Espada Longa (1d8), Escudo (+2 CA), 4 Azagaias e pacote de explorador.',
          caModo: 'unarmored_con', escudo: true,
          armas: [
            { nome: 'Espada Longa', attr: 'FOR', dado: '1d8', tipo: 'Cortante' },
            { nome: 'Azagaia', attr: 'FOR', dado: '1d6', tipo: 'Perfurante' }
          ],
          itens: 'Espada Longa, Escudo de madeira reforçada, 4 Azagaias, mochila e 10 dias de ração.'
        }
      ]
    },
    bardo: {
      ordem: ['CAR', 'DES', 'CON', 'SAB', 'INT', 'FOR'],
      principais: ['CAR', 'DES'],
      dicasAttr: {
        CAR: 'Principal! Controla suas magias, Inspiração de Bardo e testes sociais.',
        DES: 'Secundário! Melhora sua CA com armadura leve, Iniciativa e Rapieira.',
        CON: 'Ajuda a manter PV saudáveis e segurar Concentração nas magias.'
      },
      qtdPericias: 3,
      pericias: TODAS_PERICIAS,
      sugeridas: ['Persuasão', 'Atuação', 'Percepção'],
      truquesNv1: 2,
      magiasNv1: 4,
      kits: [
        {
          nome: 'Kit Diplomata & Rapieira',
          desc: 'Armadura de Couro, Rapieira (1d8), Adaga, Alaúde e pacote de diplomata.',
          caModo: 'light_11', escudo: false,
          armas: [
            { nome: 'Rapieira', attr: 'DES', dado: '1d8', tipo: 'Perfurante' },
            { nome: 'Adaga', attr: 'DES', dado: '1d4', tipo: 'Perfurante' }
          ],
          itens: 'Armadura de Couro, Rapieira, Adaga, Alaúde, roupas finas e pacote de diplomata.'
        },
        {
          nome: 'Kit Artista Viajante',
          desc: 'Armadura de Couro, Espada Curta (1d6), Flauta, 2 Adagas e pacote de artista.',
          caModo: 'light_11', escudo: false,
          armas: [
            { nome: 'Espada Curta', attr: 'DES', dado: '1d6', tipo: 'Perfurante' },
            { nome: 'Adaga (Arremesso)', attr: 'DES', dado: '1d4', tipo: 'Perfurante' }
          ],
          itens: 'Armadura de Couro, Espada Curta, 2 Adagas, Flauta, disfarce simples e pacote de artista.'
        }
      ]
    },
    bruxo: {
      ordem: ['CAR', 'CON', 'DES', 'SAB', 'INT', 'FOR'],
      principais: ['CAR', 'CON'],
      dicasAttr: {
        CAR: 'Principal! Define acerto da Rajada Mística e poder de todas as magias do pacto.',
        CON: 'Secundário! Garante PV extras e firmeza na Concentração.',
        DES: 'Aumenta sua defesa com armadura leve e Iniciativa.'
      },
      qtdPericias: 2,
      pericias: ['Arcanismo', 'Enganação', 'História', 'Intimidação', 'Investigação', 'Natureza', 'Religião'],
      sugeridas: ['Arcanismo', 'Intimidação'],
      truquesNv1: 2,
      magiasNv1: 2,
      kits: [
        {
          nome: 'Kit Ocultista Clássico',
          desc: 'Armadura de Couro, Foco Arcano, Besta Leve, 2 Adagas e pacote de estudioso.',
          caModo: 'light_11', escudo: false,
          armas: [
            { nome: 'Rajada Mística (Truque)', attr: 'CAR', dado: '1d10', tipo: 'Energia' },
            { nome: 'Adaga', attr: 'DES', dado: '1d4', tipo: 'Perfurante' }
          ],
          itens: 'Armadura de Couro, Foco Arcano (orbe), Besta Leve (20 virotes), 2 Adagas e pacote de estudioso.'
        },
        {
          nome: 'Kit Pacto Sombrio',
          desc: 'Armadura de Couro, Lança, Bolsa de Componentes, 2 Adagas e pacote de aventureiro.',
          caModo: 'light_11', escudo: false,
          armas: [
            { nome: 'Rajada Mística (Truque)', attr: 'CAR', dado: '1d10', tipo: 'Energia' },
            { nome: 'Lança', attr: 'FOR', dado: '1d6', tipo: 'Perfurante' }
          ],
          itens: 'Armadura de Couro, Lança, Bolsa de Componentes, 2 Adagas e pacote de aventureiro.'
        }
      ]
    },
    clerigo: {
      ordem: ['SAB', 'CON', 'FOR', 'CAR', 'DES', 'INT'],
      principais: ['SAB', 'CON'],
      dicasAttr: {
        SAB: 'Principal! Aumenta sua cura, CD das magias divinas e Percepção.',
        CON: 'Secundário! Mantém você vivo e concentrado nas bênçãos do grupo.',
        FOR: 'Ajuda com armas corpo a corpo (como Maça ou Martelo) e armaduras.'
      },
      qtdPericias: 2,
      pericias: ['História', 'Intuição', 'Medicina', 'Persuasão', 'Religião'],
      sugeridas: ['Medicina', 'Religião'],
      truquesNv1: 3,
      magiasNv1: 4,
      kits: [
        {
          nome: 'Kit Guardião do Templo',
          desc: 'Brunea, Escudo (+2 CA), Maça (1d6), Símbolo Sagrado e pacote de sacerdote.',
          caModo: 'medium_14', escudo: true,
          armas: [
            { nome: 'Maça', attr: 'FOR', dado: '1d6', tipo: 'Concussão' },
            { nome: 'Chama Sagrada (Truque)', attr: 'SAB', dado: '1d8', tipo: 'Radiante' }
          ],
          itens: 'Brunea, Escudo com Símbolo Sagrado, Maça, 2 frascos de água benta e pacote de sacerdote.'
        },
        {
          nome: 'Kit Sacerdote de Batalha',
          desc: 'Brunea, Escudo (+2 CA), Besta Leve, Martelo Leve e pacote de explorador.',
          caModo: 'medium_14', escudo: true,
          armas: [
            { nome: 'Besta Leve', attr: 'DES', dado: '1d8', tipo: 'Perfurante' },
            { nome: 'Martelo Leve', attr: 'FOR', dado: '1d4', tipo: 'Concussão' }
          ],
          itens: 'Brunea, Escudo, Símbolo Sagrado, Besta Leve (20 virotes), Martelo Leve e pacote de explorador.'
        }
      ]
    },
    druida: {
      ordem: ['SAB', 'CON', 'DES', 'INT', 'CAR', 'FOR'],
      principais: ['SAB', 'CON'],
      dicasAttr: {
        SAB: 'Principal! Controla todas as magias da natureza, cura e Percepção.',
        CON: 'Secundário! Dá mais PV e protege sua Concentração em magias de área.',
        DES: 'Melhora sua CA com armadura de couro e sua Iniciativa.'
      },
      qtdPericias: 2,
      pericias: ['Arcanismo', 'Intuição', 'Lidar com Animais', 'Medicina', 'Natureza', 'Percepção', 'Religião', 'Sobrevivência'],
      sugeridas: ['Natureza', 'Percepção'],
      truquesNv1: 2,
      magiasNv1: 4,
      kits: [
        {
          nome: 'Kit Guardião do Bosque',
          desc: 'Armadura de Couro, Escudo de Madeira (+2 CA), Cimitarra (1d6), Foco Druídico e pacote de explorador.',
          caModo: 'light_11', escudo: true,
          armas: [
            { nome: 'Cimitarra', attr: 'DES', dado: '1d6', tipo: 'Cortante' },
            { nome: 'Produzir Chamas (Truque)', attr: 'SAB', dado: '1d8', tipo: 'Fogo' }
          ],
          itens: 'Armadura de Couro, Escudo de Madeira, Cimitarra, Foco Druídico (cajado) e pacote de explorador.'
        },
        {
          nome: 'Kit Xamã Elemental',
          desc: 'Armadura de Couro, Bordão (1d6), Funda, bolsa de ervas e pacote de explorador.',
          caModo: 'light_11', escudo: false,
          armas: [
            { nome: 'Bordão (Shillelagh)', attr: 'SAB', dado: '1d8', tipo: 'Concussão' },
            { nome: 'Funda', attr: 'DES', dado: '1d4', tipo: 'Concussão' }
          ],
          itens: 'Armadura de Couro, Bordão rúnico, Funda, Foco Druídico, kit de herbalismo e pacote de explorador.'
        }
      ]
    },
    feiticeiro: {
      ordem: ['CAR', 'CON', 'DES', 'SAB', 'INT', 'FOR'],
      principais: ['CAR', 'CON'],
      dicasAttr: {
        CAR: 'Principal! Determina o poder, acerto e dificuldade de resistir às suas magias.',
        CON: 'Secundário! Compensa o Dado de Vida menor (1d6) e segura Concentração.',
        DES: 'Aumenta sua CA sem armadura e ajuda a agir cedo no combate.'
      },
      qtdPericias: 2,
      pericias: ['Arcanismo', 'Enganação', 'Intimidação', 'Intuição', 'Persuasão', 'Religião'],
      sugeridas: ['Arcanismo', 'Persuasão'],
      truquesNv1: 4,
      magiasNv1: 2,
      kits: [
        {
          nome: 'Kit Sangue Arcano',
          desc: 'Foco Arcano (cristal), Besta Leve (20 virotes), 2 Adagas e pacote de aventureiro.',
          caModo: 'none_10', escudo: false,
          armas: [
            { nome: 'Raio de Fogo (Truque)', attr: 'CAR', dado: '1d10', tipo: 'Fogo' },
            { nome: 'Besta Leve', attr: 'DES', dado: '1d8', tipo: 'Perfurante' }
          ],
          itens: 'Foco Arcano (cristal), Besta Leve (20 virotes), 2 Adagas e pacote de aventureiro.'
        },
        {
          nome: 'Kit Elemental Livre',
          desc: 'Bolsa de Componentes, 2 Adagas, Bordão e pacote de explorador.',
          caModo: 'none_10', escudo: false,
          armas: [
            { nome: 'Raio de Fogo (Truque)', attr: 'CAR', dado: '1d10', tipo: 'Fogo' },
            { nome: 'Adaga', attr: 'DES', dado: '1d4', tipo: 'Perfurante' }
          ],
          itens: 'Bolsa de Componentes, 2 Adagas, Bordão e pacote de explorador.'
        }
      ]
    },
    guerreiro: {
      ordem: ['FOR', 'CON', 'DES', 'SAB', 'CAR', 'INT'],
      principais: ['FOR', 'CON'],
      dicasAttr: {
        FOR: 'Principal! Melhora acerto e dano com espadas, machados e martelos.',
        CON: 'Secundário! Aumenta seus PV para aguentar a linha de frente.',
        DES: 'Ótimo para Iniciativa, arcos e esquiva (se preferir Guerreiro ágil, coloque DES no topo!).'
      },
      qtdPericias: 2,
      pericias: ['Acrobacia', 'Atletismo', 'História', 'Intimidação', 'Intuição', 'Lidar com Animais', 'Percepção', 'Sobrevivência'],
      sugeridas: ['Atletismo', 'Percepção'],
      truquesNv1: 0,
      magiasNv1: 0,
      dicaMarcial: 'No nível 1, você tem Estilo de Luta (bônus fixo em combate) e Retomar o Fôlego (recupera 1d10 + 1 PV como ação bônus!).',
      kits: [
        {
          nome: 'Kit Espada & Escudo (Tanque)',
          desc: 'Cota de Malha (CA 16), Escudo (+2 CA), Espada Longa (1d8), Besta Leve e pacote de aventureiro.',
          caModo: 'heavy_16', escudo: true,
          armas: [
            { nome: 'Espada Longa', attr: 'FOR', dado: '1d8', tipo: 'Cortante' },
            { nome: 'Besta Leve', attr: 'DES', dado: '1d8', tipo: 'Perfurante' }
          ],
          itens: 'Cota de Malha, Escudo, Espada Longa, Besta Leve (20 virotes) e pacote de aventureiro.'
        },
        {
          nome: 'Kit Arma de Duas Mãos / Arqueiro',
          desc: 'Armadura de Couro, Espada Grande (2d6), Arco Longo (20 flechas) e pacote de explorador.',
          caModo: 'light_11', escudo: false,
          armas: [
            { nome: 'Espada Grande', attr: 'FOR', dado: '2d6', tipo: 'Cortante' },
            { nome: 'Arco Longo', attr: 'DES', dado: '1d8', tipo: 'Perfurante' }
          ],
          itens: 'Armadura de Couro, Espada Grande, Arco Longo (20 flechas) e pacote de explorador.'
        }
      ]
    },
    ladino: {
      ordem: ['DES', 'INT', 'CON', 'CAR', 'SAB', 'FOR'],
      principais: ['DES', 'INT'],
      dicasAttr: {
        DES: 'Principal! Controla ataques com Rapieira/Arco, CA, Furtividade e Prestidigitação.',
        INT: 'Secundário! Ótimo para Investigação, detectar armadilhas e planos astutos (ou use CAR para lábia).',
        CON: 'Ajuda a sobreviver se um inimigo conseguir encurralar você.'
      },
      qtdPericias: 4,
      pericias: ['Acrobacia', 'Atletismo', 'Atuação', 'Enganação', 'Furtividade', 'Intimidação', 'Intuição', 'Investigação', 'Percepção', 'Persuasão', 'Prestidigitação'],
      sugeridas: ['Furtividade', 'Percepção', 'Investigação', 'Prestidigitação'],
      truquesNv1: 0,
      magiasNv1: 0,
      dicaMarcial: 'No nível 1, você já causa +1d6 de Ataque Furtivo (com vantagem ou aliado perto do alvo) e tem Especialização (proficiência dobrada em 2 perícias!).',
      kits: [
        {
          nome: 'Kit Infiltrador & Arco',
          desc: 'Armadura de Couro, Rapieira (1d8), Arco Curto (20 flechas), 2 Adagas e Ferramentas de Ladrão.',
          caModo: 'light_11', escudo: false,
          armas: [
            { nome: 'Rapieira', attr: 'DES', dado: '1d8', tipo: 'Perfurante' },
            { nome: 'Arco Curto', attr: 'DES', dado: '1d6', tipo: 'Perfurante' }
          ],
          itens: 'Armadura de Couro, Rapieira, Arco Curto (20 flechas), 2 Adagas, Ferramentas de Ladrão e pacote de assaltante.'
        },
        {
          nome: 'Kit Duas Lâminas',
          desc: 'Armadura de Couro, 2 Espadas Curtas (1d6), 2 Adagas, Ferramentas de Ladrão e pacote de explorador.',
          caModo: 'light_11', escudo: false,
          armas: [
            { nome: 'Espada Curta', attr: 'DES', dado: '1d6', tipo: 'Perfurante' },
            { nome: 'Adaga (Arremesso)', attr: 'DES', dado: '1d4', tipo: 'Perfurante' }
          ],
          itens: 'Armadura de Couro, 2 Espadas Curtas, 2 Adagas, Ferramentas de Ladrão e pacote de explorador.'
        }
      ]
    },
    mago: {
      ordem: ['INT', 'CON', 'DES', 'SAB', 'CAR', 'FOR'],
      principais: ['INT', 'CON'],
      dicasAttr: {
        INT: 'Principal! Define quantas magias você prepara, acerto mágico e CD dos feitiços.',
        CON: 'Secundário! Aumenta seus PV e ajuda a manter Concentração quando sofrer dano.',
        DES: 'Melhora sua CA sem armadura e permite agir antes dos inimigos.'
      },
      qtdPericias: 2,
      pericias: ['Arcanismo', 'História', 'Intuição', 'Investigação', 'Medicina', 'Religião'],
      sugeridas: ['Arcanismo', 'Investigação'],
      truquesNv1: 3,
      magiasNv1: 4,
      kits: [
        {
          nome: 'Kit Acadêmico & Grimório',
          desc: 'Grimório, Foco Arcano (cajado/varinha), Bordão (1d6), Adaga e pacote de estudioso.',
          caModo: 'none_10', escudo: false,
          armas: [
            { nome: 'Raio de Fogo (Truque)', attr: 'INT', dado: '1d10', tipo: 'Fogo' },
            { nome: 'Bordão', attr: 'FOR', dado: '1d6', tipo: 'Concussão' }
          ],
          itens: 'Grimório, Foco Arcano (cajado), Adaga, tinta e pena, pacote de estudioso.'
        },
        {
          nome: 'Kit Mago Explorador',
          desc: 'Grimório, Bolsa de Componentes, Adaga (1d4), Besta Leve e pacote de explorador.',
          caModo: 'none_10', escudo: false,
          armas: [
            { nome: 'Raio de Fogo (Truque)', attr: 'INT', dado: '1d10', tipo: 'Fogo' },
            { nome: 'Adaga', attr: 'DES', dado: '1d4', tipo: 'Perfurante' }
          ],
          itens: 'Grimório, Bolsa de Componentes, Adaga, Besta Leve e pacote de explorador.'
        }
      ]
    },
    monge: {
      ordem: ['DES', 'SAB', 'CON', 'FOR', 'INT', 'CAR'],
      principais: ['DES', 'SAB'],
      dicasAttr: {
        DES: 'Principal! Define acerto/dano das Artes Marciais, CA e Iniciativa.',
        SAB: 'Secundário! Soma direto na sua Defesa sem Armadura (CA = 10 + DES + SAB) e habilidades de Ki.',
        CON: 'Dá fôlego extra (PV) para lutar de perto.'
      },
      qtdPericias: 2,
      pericias: ['Acrobacia', 'Atletismo', 'Furtividade', 'História', 'Intuição', 'Religião'],
      sugeridas: ['Acrobacia', 'Furtividade'],
      truquesNv1: 0,
      magiasNv1: 0,
      dicaMarcial: 'No nível 1, você soma DES + SAB na CA sem armadura e faz um golpe desarmado extra com ação bônus após atacar!',
      kits: [
        {
          nome: 'Kit Lâmina Ágil',
          desc: 'Espada Curta (1d6), 10 Dardos e pacote de aventureiro.',
          caModo: 'unarmored_sab', escudo: false,
          armas: [
            { nome: 'Espada Curta', attr: 'DES', dado: '1d6', tipo: 'Perfurante' },
            { nome: 'Golpe Desarmado', attr: 'DES', dado: '1d4', tipo: 'Concussão' }
          ],
          itens: 'Espada Curta, 10 Dardos, pacote de aventureiro e corda de 15m.'
        },
        {
          nome: 'Kit Bastão do Monastério',
          desc: 'Bordão (1d8 duas mãos), 10 Dardos e pacote de explorador.',
          caModo: 'unarmored_sab', escudo: false,
          armas: [
            { nome: 'Bordão', attr: 'DES', dado: '1d8', tipo: 'Concussão' },
            { nome: 'Golpe Desarmado', attr: 'DES', dado: '1d4', tipo: 'Concussão' }
          ],
          itens: 'Bordão de madeira nobre, 10 Dardos e pacote de explorador.'
        }
      ]
    },
    paladino: {
      ordem: ['FOR', 'CAR', 'CON', 'SAB', 'DES', 'INT'],
      principais: ['FOR', 'CAR'],
      dicasAttr: {
        FOR: 'Principal! Garante ataques corpo a corpo pesados e uso de armaduras pesadas.',
        CAR: 'Secundário! Fortalece suas magias sagradas (Nv. 2+), Aura de Proteção e liderança.',
        CON: 'Mantém seus PV altos para segurar a linha de frente.'
      },
      qtdPericias: 2,
      pericias: ['Atletismo', 'Intimidação', 'Intuição', 'Medicina', 'Persuasão', 'Religião'],
      sugeridas: ['Atletismo', 'Persuasão'],
      truquesNv1: 0,
      magiasNv1: 0,
      dicaMarcial: 'No nível 1, você já tem Cura pelas Mãos (reserva de 5 PV para curar aliados ou venenos) e Sentido Divino para detectar mortos-vivos/corruptores.',
      kits: [
        {
          nome: 'Kit Cavaleiro Protetor',
          desc: 'Cota de Malha (CA 16), Escudo (+2 CA), Espada Longa (1d8), 5 Azagaias e Símbolo Sagrado.',
          caModo: 'heavy_16', escudo: true,
          armas: [
            { nome: 'Espada Longa', attr: 'FOR', dado: '1d8', tipo: 'Cortante' },
            { nome: 'Azagaia', attr: 'FOR', dado: '1d6', tipo: 'Perfurante' }
          ],
          itens: 'Cota de Malha, Escudo com Símbolo Sagrado, Espada Longa, 5 Azagaias e pacote de sacerdote.'
        },
        {
          nome: 'Kit Martelo da Justiça',
          desc: 'Cota de Malha (CA 16), Malho / Martelo de Guerra (2d6), 5 Azagaias e pacote de explorador.',
          caModo: 'heavy_16', escudo: false,
          armas: [
            { nome: 'Malho (Duas Mãos)', attr: 'FOR', dado: '2d6', tipo: 'Concussão' },
            { nome: 'Azagaia', attr: 'FOR', dado: '1d6', tipo: 'Perfurante' }
          ],
          itens: 'Cota de Malha, Malho, 5 Azagaias, Símbolo Sagrado e pacote de explorador.'
        }
      ]
    },
    ranger: {
      ordem: ['DES', 'SAB', 'CON', 'FOR', 'INT', 'CAR'],
      principais: ['DES', 'SAB'],
      dicasAttr: {
        DES: 'Principal! Controla tiros com Arco Longo, lâminas leves, Furtividade e CA.',
        SAB: 'Secundário! Aumenta Percepção, Sobrevivência e suas magias de caçador (Nv. 2+).',
        CON: 'Dá resistência extra durante viagens e combates longos.'
      },
      qtdPericias: 3,
      pericias: ['Atletismo', 'Furtividade', 'Intuição', 'Investigação', 'Lidar com Animais', 'Natureza', 'Percepção', 'Sobrevivência'],
      sugeridas: ['Percepção', 'Furtividade', 'Sobrevivência'],
      truquesNv1: 0,
      magiasNv1: 0,
      dicaMarcial: 'No nível 1, você é mestre em rastrear inimigos e explorar os ermos com vantagem natural em terreno selvagem.',
      kits: [
        {
          nome: 'Kit Arqueiro dos Ermos',
          desc: 'Brunea, Arco Longo (1d8, 20 flechas), 2 Espadas Curtas e pacote de explorador.',
          caModo: 'medium_14', escudo: false,
          armas: [
            { nome: 'Arco Longo', attr: 'DES', dado: '1d8', tipo: 'Perfurante' },
            { nome: 'Espada Curta', attr: 'DES', dado: '1d6', tipo: 'Perfurante' }
          ],
          itens: 'Brunea, Arco Longo (20 flechas), 2 Espadas Curtas e pacote de explorador.'
        },
        {
          nome: 'Kit Batedor Leve',
          desc: 'Armadura de Couro, 2 Cimitarras (1d6), Arco Longo (20 flechas) e pacote de aventureiro.',
          caModo: 'light_11', escudo: false,
          armas: [
            { nome: 'Cimitarra', attr: 'DES', dado: '1d6', tipo: 'Cortante' },
            { nome: 'Arco Longo', attr: 'DES', dado: '1d8', tipo: 'Perfurante' }
          ],
          itens: 'Armadura de Couro, 2 Cimitarras, Arco Longo (20 flechas) e pacote de aventureiro.'
        }
      ]
    }
  };

  function obterConfigClasse(clsId) {
    if (CONFIG_CLASSE[clsId]) return CONFIG_CLASSE[clsId];
    // Fallback amigável para as 4 classes Homebrew
    const presetsHb = {
      ninja: {
        ordem: ['DES', 'INT', 'CON', 'SAB', 'CAR', 'FOR'],
        principais: ['DES', 'INT'],
        dicasAttr: {
          DES: 'Principal! Controla ataques com Katana/Shuriken, Furtividade e CA.',
          INT: 'Secundário! Soma à CA na Esquiva Ninja e fortalece técnicas do clã.'
        },
        qtdPericias: 4,
        pericias: ['Acrobacia', 'Atletismo', 'Enganação', 'Furtividade', 'Intuição', 'Investigação', 'Percepção', 'Prestidigitação'],
        sugeridas: ['Furtividade', 'Acrobacia', 'Percepção', 'Prestidigitação'],
        truquesNv1: 0, magiasNv1: 0,
        dicaMarcial: 'Classe Homebrew: soma INT na CA sem armadura e usa técnicas furtivas do clã.',
        kits: [
          {
            nome: 'Kit Shinobi Clássico',
            desc: 'Katana (1d8), Shurikens (1d4) e Conjunto de Ninja.',
            caModo: 'unarmored_int', escudo: false,
            armas: [
              { nome: 'Katana', attr: 'DES', dado: '1d8', tipo: 'Cortante' },
              { nome: 'Shuriken', attr: 'DES', dado: '1d4', tipo: 'Perfurante' }
            ],
            itens: 'Katana, Wakizashi, 10 Shurikens, estrepes, corda de 15m e conjunto de ninja.'
          },
          {
            nome: 'Kit Batedor das Sombras',
            desc: 'Wakizashi (1d6), Besta de Mão (20 flechas) e Conjunto de Ninja.',
            caModo: 'unarmored_int', escudo: false,
            armas: [
              { nome: 'Wakizashi', attr: 'DES', dado: '1d6', tipo: 'Perfurante' },
              { nome: 'Besta de Mão', attr: 'DES', dado: '1d6', tipo: 'Perfurante' }
            ],
            itens: 'Wakizashi, Besta de Mão (20 virotes), 4 óleos, pé de cabra e conjunto de ninja.'
          }
        ]
      }
    };
    if (presetsHb[clsId]) return presetsHb[clsId];

    const cls = obterClasse(clsId);
    return {
      ordem: ['FOR', 'CON', 'DES', 'SAB', 'CAR', 'INT'],
      principais: ['FOR', 'CON'],
      dicasAttr: {
        FOR: 'Principal! Melhora seus ataques corpo a corpo.',
        CON: 'Secundário! Garante mais Pontos de Vida e resistência.'
      },
      qtdPericias: clsId === 'cacador_sangue' ? 3 : 2,
      pericias: TODAS_PERICIAS,
      sugeridas: ['Atletismo', 'Percepção'],
      truquesNv1: 0,
      magiasNv1: 0,
      dicaMarcial: cls && cls.caracteristicas && cls.caracteristicas[0]
        ? `${cls.caracteristicas[0].nome}: ${cls.caracteristicas[0].desc}`
        : 'Classe Homebrew com habilidades exclusivas de nível 1.',
      kits: [
        {
          nome: 'Kit Combate Equilibrado',
          desc: 'Brunea, Arma Marcial (1d8), Adaga e pacote de aventureiro.',
          caModo: 'medium_14', escudo: false,
          armas: [
            { nome: 'Arma Marcial', attr: 'FOR', dado: '1d8', tipo: 'Cortante' },
            { nome: 'Adaga', attr: 'DES', dado: '1d4', tipo: 'Perfurante' }
          ],
          itens: (cls && cls.equipamentoInicial) || 'Brunea, Arma Marcial, Adaga e pacote de aventureiro.'
        },
        {
          nome: 'Kit Ágil & Explorador',
          desc: 'Armadura de Couro Batido, Espada Curta (1d6), Arco Curto e pacote de explorador.',
          caModo: 'light_12', escudo: false,
          armas: [
            { nome: 'Espada Curta', attr: 'DES', dado: '1d6', tipo: 'Perfurante' },
            { nome: 'Arco Curto', attr: 'DES', dado: '1d6', tipo: 'Perfurante' }
          ],
          itens: 'Armadura de Couro Batido, Espada Curta, Arco Curto (20 flechas) e pacote de explorador.'
        }
      ]
    };
  }

  // Teste de Personalidade (Fase 1 — preservado 100%)
  const PERGUNTAS = [
    {
      titulo: '1) Como você resolve um problema difícil?',
      opcoes: [
        {
          texto: 'Vou direto ao ponto com coragem, força e determinação.',
          desc: 'Se há uma porta trancada, alguém precisa derrubá-la.',
          pontos: { barbaro: 3, guerreiro: 3, paladino: 2 }
        },
        {
          texto: 'Observo, estudo e encontro a brecha mais inteligente.',
          desc: 'Um bom plano vale mais do que força bruta.',
          pontos: { mago: 3, ladino: 2, ranger: 2 }
        },
        {
          texto: 'Uso lábia, carisma ou uma saída fora da caixa.',
          desc: 'Conversar, improvisar e surpreender todo mundo.',
          pontos: { bardo: 3, feiticeiro: 2, bruxo: 2 }
        },
        {
          texto: 'Confio na minha intuição, fé ou equilíbrio interior.',
          desc: 'Calma, sabedoria e conexão com algo maior.',
          pontos: { clerigo: 3, druida: 3, monge: 3 }
        }
      ]
    },
    {
      titulo: '2) Qual papel você gosta de ter em um grupo?',
      opcoes: [
        {
          texto: 'Linha de frente: segurar o perigo e proteger os amigos.',
          desc: 'Gosto de estar no centro da ação e aguentar firme.',
          pontos: { guerreiro: 3, paladino: 3, barbaro: 3 }
        },
        {
          texto: 'Artilharia mágica: efeitos grandiosos e controle de área.',
          desc: 'Bolas de fogo, raios e feitiços que mudam a cena.',
          pontos: { mago: 3, feiticeiro: 3, bruxo: 2 }
        },
        {
          texto: 'Especialista ágil: furtividade, precisão e mobilidade.',
          desc: 'Chegar sem ser visto, acertar em cheio e sair ileso.',
          pontos: { ladino: 3, ranger: 3, monge: 2 }
        },
        {
          texto: 'Apoio estratégico: curar, fortalecer e manter todos vivos.',
          desc: 'Ser o coração da equipe nos momentos críticos.',
          pontos: { clerigo: 3, bardo: 3, druida: 2, paladino: 1 }
        }
      ]
    },
    {
      titulo: '3) Como você vê a magia?',
      opcoes: [
        {
          texto: 'Prefiro confiar no meu aço, reflexos ou treino físico.',
          desc: 'Sem decorar listas longas de feitiços — ação direta!',
          pontos: { barbaro: 3, guerreiro: 3, ladino: 3, monge: 2 }
        },
        {
          texto: 'Quero dominar magia arcana — por estudo, sangue ou pacto.',
          desc: 'Feitiços poderosos são a melhor parte da fantasia.',
          pontos: { mago: 3, feiticeiro: 3, bruxo: 3 }
        },
        {
          texto: 'Vejo como bênção divina, música ou força da natureza.',
          desc: 'Magia ligada a cura, proteção, animais ou inspiração.',
          pontos: { clerigo: 3, druida: 3, bardo: 2 }
        },
        {
          texto: 'Gosto de misturar combate físico com alguns truques mágicos.',
          desc: 'O melhor dos dois mundos sem complicar demais.',
          pontos: { paladino: 3, ranger: 3, bruxo: 1 }
        }
      ]
    },
    {
      titulo: '4) Qual cenário mais combina com você?',
      opcoes: [
        {
          texto: 'Florestas antigas, montanhas selvagens e estradas abertas.',
          desc: 'Natureza indomada, trilhas e acampamentos sob as estrelas.',
          pontos: { druida: 3, ranger: 3, barbaro: 2 }
        },
        {
          texto: 'Templos sagrados, bibliotecas arcanas ou monastérios.',
          desc: 'Conhecimento ancestral, disciplina e mistérios antigos.',
          pontos: { mago: 3, clerigo: 3, monge: 3, paladino: 1 }
        },
        {
          texto: 'Tavernas cheias, becos sombrios e cidades intrigantes.',
          desc: 'Segredos, música, negociações e planos ousados.',
          pontos: { bardo: 3, ladino: 3, bruxo: 2 }
        },
        {
          texto: 'Fortalezas, arenas e grandes campos de batalha.',
          desc: 'Honra, duelos épicos e adrenalina pura.',
          pontos: { guerreiro: 3, paladino: 3, feiticeiro: 2, barbaro: 1 }
        }
      ]
    },
    {
      titulo: '5) Quando a batalha começa, qual é o seu primeiro instinto?',
      opcoes: [
        {
          texto: 'Avançar com tudo contra o maior inimigo da sala!',
          desc: 'Sem hesitar: quem bate primeiro dita o ritmo.',
          pontos: { barbaro: 3, guerreiro: 2, paladino: 2, monge: 2 }
        },
        {
          texto: 'Flanquear, me esconder ou mirar um tiro certeiro de longe.',
          desc: 'Usar o terreno a meu favor para atacar com precisão.',
          pontos: { ladino: 3, ranger: 3, bruxo: 1 }
        },
        {
          texto: 'Conjurar um feitiço decisivo para controlar ou explodir a luta.',
          desc: 'Um bom feitiço pode resolver metade do combate.',
          pontos: { mago: 3, feiticeiro: 3, bruxo: 3, druida: 1 }
        },
        {
          texto: 'Fortalecer, inspirar ou proteger meus aliados primeiro.',
          desc: 'Com o grupo de pé e bem bufado, a vitória vem.',
          pontos: { clerigo: 3, bardo: 3, paladino: 2, druida: 2 }
        }
      ]
    }
  ];

  // Estado interno isolado (draft) — só grava na ficha real ao clicar "Finalizar e Preencher Ficha"
  let aberto = false;
  let tela = 'inicio'; // 'inicio' | 'direto' | 'quiz' | 'resultado' | 'atributos' | 'pericias' | 'magias' | 'final'
  let veioDoQuiz = false;
  let perguntaIdx = 0;
  let respostas = [];
  let top2Sugestoes = [];
  let filtroMagiaWiz = '';
  let draft = null;

  function criarDraftPadrao() {
    const s = RPG.state.sheet || RPG.DEFAULT_SHEET;
    const especieId = s.especieId && s.especieId !== 'revenant' ? s.especieId : 'humano';
    const classeId = s.classeId || 'guerreiro';
    const nomeInicial = s.nome && s.nome !== 'Novo Aventureiro' ? s.nome : '';
    return {
      especieId,
      classeId,
      classePreparadaId: null,
      metodoAtributos: 'padrao', // 'padrao' | '4d6'
      atributos: { FOR: 15, DES: 14, CON: 13, INT: 12, SAB: 10, CAR: 8 },
      rolagens4d6: null, // [{ dados: [6,5,4,2], menorIdx: 3, total: 15 }, ...]
      pericias: [],
      kitIdx: 0,
      truquesIds: [],
      magiasIds: [],
      nome: nomeInicial,
      origem: s.origem || 'Forasteiro',
      personalidade: s.personalidade || ANTECEDENTES[0].traco,
      avatarUrl: s.avatarUrl || '',
      portraitUpload: null, // { dataUrl, hash } se o usuário subir arquivo local
      criarTokenVtt: !RPG.permissions || RPG.permissions.isGM()
    };
  }

  function obterClasse(id) {
    return (RPG.DATA && RPG.DATA.CLASSES || []).find((c) => c.id === id) || null;
  }

  function obterRaca(id) {
    return (RPG.DATA && RPG.DATA.RACES || []).find((r) => r.id === id) || null;
  }

  function racasSelecionaveis() {
    return (RPG.DATA && RPG.DATA.RACES || []).filter((r) => r.id !== 'revenant');
  }

  function calcularTop2Classes(listaRespostas) {
    const placar = {};
    CLASSES_PADRAO_IDS.forEach((id) => { placar[id] = 0; });
    listaRespostas.forEach((optIdx, qIdx) => {
      const perg = PERGUNTAS[qIdx];
      const opt = perg && perg.opcoes[optIdx];
      if (!opt || !opt.pontos) return;
      Object.entries(opt.pontos).forEach(([clsId, pts]) => {
        if (placar[clsId] !== undefined) placar[clsId] += pts;
      });
    });
    return Object.entries(placar)
      .map(([id, pontos]) => ({ id, pontos }))
      .sort((a, b) => b.pontos - a.pontos || a.id.localeCompare(b.id))
      .slice(0, 2);
  }

  function aplicarSugestaoAtributos(valoresBase = null) {
    const cfg = obterConfigClasse(draft.classeId);
    const pool = valoresBase
      ? [...valoresBase].sort((a, b) => b - a)
      : (draft.metodoAtributos === '4d6' && draft.rolagens4d6
        ? draft.rolagens4d6.map((x) => x.total).sort((a, b) => b - a)
        : [...ARRAY_PADRAO]);
    cfg.ordem.forEach((attr, idx) => {
      draft.atributos[attr] = pool[idx] ?? 10;
    });
  }

  function rolarConjunto4d6() {
    const res = [];
    for (let i = 0; i < 6; i++) {
      const dados = [0, 1, 2, 3].map(() => Math.floor(Math.random() * 6) + 1);
      let menorIdx = 0;
      for (let j = 1; j < 4; j++) {
        if (dados[j] < dados[menorIdx]) menorIdx = j;
      }
      const total = dados.reduce((a, b) => a + b, 0) - dados[menorIdx];
      res.push({ dados, menorIdx, total });
    }
    res.sort((a, b) => b.total - a.total);
    draft.rolagens4d6 = res;
    aplicarSugestaoAtributos(res.map((x) => x.total));
  }

  function prepararDraftParaClasse(clsId) {
    if (draft.classePreparadaId === clsId) return;
    draft.classePreparadaId = clsId;
    const cfg = obterConfigClasse(clsId);
    aplicarSugestaoAtributos();
    draft.pericias = cfg.sugeridas.slice(0, cfg.qtdPericias);
    draft.kitIdx = 0;
    draft.truquesIds = [];
    draft.magiasIds = [];
    filtroMagiaWiz = '';
  }

  function calcularResumoNivel1() {
    const cls = obterClasse(draft.classeId);
    const cfg = obterConfigClasse(draft.classeId);
    const kit = (cfg.kits && cfg.kits[draft.kitIdx]) || cfg.kits[0];
    const attrs = draft.atributos;
    const mFor = RPG.mod(attrs.FOR);
    const mDes = RPG.mod(attrs.DES);
    const mCon = RPG.mod(attrs.CON);
    const mInt = RPG.mod(attrs.INT);
    const mSab = RPG.mod(attrs.SAB);

    const hpMax = Math.max(1, (cls && Number(cls.pvNivel1) || 8) + mCon);
    let caBase = 10 + mDes;
    switch (kit && kit.caModo) {
      case 'unarmored_con': caBase = 10 + mDes + mCon; break;
      case 'unarmored_sab': caBase = 10 + mDes + mSab; break;
      case 'unarmored_int': caBase = 10 + mDes + mInt; break;
      case 'light_11': caBase = 11 + mDes; break;
      case 'light_12': caBase = 12 + mDes; break;
      case 'medium_14': caBase = 14 + Math.min(2, mDes); break;
      case 'heavy_16': caBase = 16; break;
      default: caBase = 10 + mDes; break;
    }
    const escudo = Boolean(kit && kit.escudo);
    const caTotal = Math.max(10, caBase) + (escudo ? 2 : 0);
    const bp = 2; // Nível 1

    const armas = ((kit && kit.armas) || []).map((a) => {
      const m = RPG.mod(attrs[a.attr] || 10);
      const bAtq = RPG.fmtMod(bp + m);
      const ehTruque = a.nome.toLowerCase().includes('truque');
      const dano = ehTruque ? a.dado : `${a.dado}${m === 0 ? '' : RPG.fmtMod(m)}`;
      return { nome: a.nome, bonus: bAtq, dano, tipo: a.tipo };
    });

    return {
      hpMax,
      caBase: Math.max(10, caBase),
      escudo,
      caTotal,
      iniciativa: mDes,
      bp,
      kit,
      armas,
      mFor, mDes, mCon
    };
  }

  function magiasDaClasse(nivelMagia) {
    const cls = obterClasse(draft.classeId);
    if (!cls) return [];
    return (RPG.DATA && RPG.DATA.SPELLS || []).filter(
      (m) => m.nivel === nivelMagia && Array.isArray(m.classes) && m.classes.includes(cls.nome)
    );
  }

  function habilidadesNivel1DaClasse() {
    const cls = obterClasse(draft.classeId);
    if (!cls) return [];
    const apiFeats = (RPG.DATA && RPG.DATA.CLASS_FEATURES || [])
      .filter((f) => f.classeId === cls.id && f.nivel === 1)
      .filter((f, idx, arr) => arr.findIndex((x) => x.nome === f.nome) === idx);
    if (apiFeats.length) return apiFeats;
    return (cls.caracteristicas || [])
      .filter((f) => f.nivel === 1)
      .map((f) => ({ nome: f.nome, desc: f.desc, tipoAcao: 'Nível 1' }));
  }

  function finalizarEPreencherFicha() {
    const race = obterRaca(draft.especieId);
    const cls = obterClasse(draft.classeId);
    if (!race || !cls) return false;

    const resumo = calcularResumoNivel1();
    const nomeFinal = (draft.nome || '').trim() || NOMES_SUGERIDOS[0];

    const periciasObj = {};
    (draft.pericias || []).forEach((p) => { periciasObj[p] = true; });

    const salvaguardas = { FOR: false, DES: false, CON: false, INT: false, SAB: false, CAR: false };
    (cls.resistencias || []).forEach((k) => { if (salvaguardas[k] !== undefined) salvaguardas[k] = true; });

    // Magias escolhidas na Etapa C
    const todas = (RPG.DATA && RPG.DATA.SPELLS) || [];
    const idsMagias = [...(draft.truquesIds || []), ...(draft.magiasIds || [])];
    const magiasConhecidas = idsMagias
      .map((id) => todas.find((m) => m.id === id))
      .filter(Boolean)
      .map((m) => ({ id: m.id, nome: m.nome, nivel: m.nivel, escola: m.escola, alcance: m.alcance, desc: m.desc }));

    // Características (traços raciais + habilidades de nível 1)
    const featsNv1 = habilidadesNivel1DaClasse();
    const linhasFeats = [
      ...(race.tracos || []).map((t) => `[${race.nome}] ${t}`),
      ...featsNv1.map((f) => `[Nv.1 ${f.nome}] ${String(f.desc || '').split('\n')[0]}`)
    ];

    // Retrato escolhido (upload local comprimido ou DiceBear ou vazio)
    const avatarUrl = draft.portraitUpload ? draft.portraitUpload.dataUrl : (draft.avatarUrl || '');

    const dadosFicha = {
      nome: nomeFinal,
      origem: draft.origem || 'Forasteiro',
      especieId: race.id,
      subraca: '',
      classeId: cls.id,
      subclasse: '',
      nivel: 1,
      exp: 0,
      ca: resumo.caBase,
      escudo: resumo.escudo,
      pvAtual: resumo.hpMax,
      pvMax: resumo.hpMax,
      pvTemp: 0,
      dadoVida: cls.dadoVida || '1d8',
      morteSucessos: [false, false, false],
      morteFalhas: [false, false, false],
      velocidade: race.deslocamento || '9m',
      tamanho: race.tamanho || 'Médio',
      atributos: Object.assign({}, draft.atributos),
      salvaguardas,
      pericias: periciasObj,
      armas: resumo.armas,
      caracteristicas: linhasFeats.join('\n\n'),
      equipamentos: (resumo.kit && resumo.kit.itens) || cls.equipamentoInicial || 'Mochila, 10 dias de ração e corda de 15m.',
      personalidade: draft.personalidade || '',
      avatarUrl,
      magiasConhecidas,
      moedas: { pc: 0, pp: 0, pe: 0, po: 15, pl: 0 }
    };

    // Snapshot inicial de Nível 1 (prepara o terreno para a Fase 3 — Level Up!)
    const level1Snapshot = {
      criadoEm: Date.now(),
      nivel: 1,
      especieId: race.id,
      classeId: cls.id,
      atributosBase: Object.assign({}, draft.atributos),
      pvMaxNivel1: resumo.hpMax,
      dadoVida: cls.dadoVida || '1d8',
      pericias: [...(draft.pericias || [])],
      magiasIds: [...idsMagias]
    };

    dadosFicha.level1Snapshot = level1Snapshot;
    RPG.state.sheet = RPG.mergeSheet(dadosFicha);

    // Se houve upload de retrato local, salva no cache de imagens de token (fora do estado principal P2P)
    if (draft.portraitUpload && draft.portraitUpload.hash && draft.portraitUpload.dataUrl) {
      RPG.state.tokenImages = RPG.state.tokenImages || {};
      RPG.state.tokenImages[draft.portraitUpload.hash] = draft.portraitUpload.dataUrl;
    }

    RPG.saveLocal();
    if (RPG.sheet && RPG.sheet.render) RPG.sheet.render();

    // Opcional: cria ou atualiza o token no VTT com nome, HP e retrato
    if (draft.criarTokenVtt && RPG.vtt && RPG.vtt.criarOuAtualizarTokenDaFicha) {
      const sheetParaToken = Object.assign({}, RPG.state.sheet);
      if (draft.portraitUpload) sheetParaToken.avatarUrl = '';
      const resTok = RPG.vtt.criarOuAtualizarTokenDaFicha(sheetParaToken);
      if (resTok && resTok.token && draft.portraitUpload) {
        resTok.token.imgHash = draft.portraitUpload.hash;
        resTok.token.avatarUrl = '';
        RPG.saveLocal();
        RPG.vtt.desenhar();
        if (RPG.net) {
          RPG.net.enviarParaTodos({ tipo: 'TOKEN_UPSERT', token: resTok.token });
          RPG.net.enviarImagemEmChunks('token_img', draft.portraitUpload.dataUrl, draft.portraitUpload.hash);
        }
      }
    }

    RPG.logSistema(`🧭 Ficha Nível 1 criada com sucesso: ${nomeFinal} (${race.nome} ${cls.nome}, ${resumo.hpMax} PV, CA ${resumo.caTotal})!`);
    fechar();
    return true;
  }

  // ===== BARRA DE PASSOS =====
  function renderPassos(passoAtual) {
    const passos = [
      { n: 1, nome: 'Raça & Classe' },
      { n: 2, nome: 'Atributos' },
      { n: 3, nome: 'Perícias & Kit' },
      { n: 4, nome: 'Magias / Nv.1' },
      { n: 5, nome: 'Finalizar' }
    ];
    return `
      <div class="wizard-steps">
        ${passos.map((p) => {
          const cls = p.n < passoAtual ? 'feito' : p.n === passoAtual ? 'ativo' : '';
          return `<span class="wizard-step-pill ${cls}">${p.n < passoAtual ? '✓' : p.n}. ${p.nome}</span>`;
        }).join('')}
      </div>
    `;
  }

  // ===== TELAS DA FASE 1 =====
  function renderInicio(body) {
    const sub = document.getElementById('wiz-subtitle');
    if (sub) sub.textContent = 'Passo 1 de 5 • Escolha como prefere começar seu personagem';

    body.innerHTML = `
      ${renderPassos(1)}
      <div class="wizard-intro">
        Vamos montar seu personagem Nível 1 passo a passo. Você pode voltar a qualquer etapa ou cancelar sem perder sua ficha atual.
      </div>
      <div class="grid-2">
        <button id="wiz-opt-direto" class="wizard-choice-card">
          <div class="wizard-choice-icon">⚔️</div>
          <strong>Já sei minha classe e raça</strong>
          <span class="meta-line">Escolha diretamente sua Raça/Espécie e Classe e avance para atributos, perícias e magias.</span>
        </button>

        <button id="wiz-opt-quiz" class="wizard-choice-card wizard-choice-highlight">
          <div class="wizard-choice-icon">🔮</div>
          <strong>Não sei o que escolher (Teste de 5 perguntas)</strong>
          <span class="meta-line">Responda 5 perguntas divertidas e descubra as 2 classes + raça que mais combinam com você!</span>
        </button>
      </div>
    `;

    document.getElementById('wiz-opt-direto').onclick = () => { veioDoQuiz = false; tela = 'direto'; render(); };
    document.getElementById('wiz-opt-quiz').onclick = () => { veioDoQuiz = true; tela = 'quiz'; perguntaIdx = 0; respostas = []; render(); };
  }

  function renderDireto(body) {
    const esc = RPG.esc;
    const sub = document.getElementById('wiz-subtitle');
    if (sub) sub.textContent = 'Passo 1 de 5 • Escolha direta de Raça/Espécie e Classe';

    const racas = racasSelecionaveis();
    const classes = (RPG.DATA && RPG.DATA.CLASSES) || [];
    const rSel = obterRaca(draft.especieId) || racas[0];
    const cSel = obterClasse(draft.classeId) || classes[0];
    if (rSel) draft.especieId = rSel.id;
    if (cSel) draft.classeId = cSel.id;
    const guia = GUIA_CLASSES[draft.classeId];

    body.innerHTML = `
      ${renderPassos(1)}
      <div class="grid-2">
        <div class="card">
          <label class="meta-line"><strong>🧬 Raça / Espécie</strong>
            <select id="wiz-sel-raca" style="width:100%;margin-top:6px;">
              ${racas.map((r) => `<option value="${esc(r.id)}" ${draft.especieId === r.id ? 'selected' : ''}>${esc(r.nome)}</option>`).join('')}
            </select>
          </label>
          ${rSel ? `
            <div class="meta-line">${esc(rSel.deslocamento)} • ${esc(rSel.tamanho)} • Visão no Escuro: ${esc(rSel.visaoEscuro)}</div>
            <div style="font-size:0.82rem;color:#e2e8f0;">${esc((rSel.tracos && rSel.tracos[0]) || rSel.bonus || '')}</div>
          ` : ''}
        </div>

        <div class="card">
          <label class="meta-line"><strong>⚔️ Classe</strong>
            <select id="wiz-sel-classe" style="width:100%;margin-top:6px;">
              ${classes.map((c) => `<option value="${esc(c.id)}" ${draft.classeId === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}
            </select>
          </label>
          ${cSel ? `
            <div class="row" style="gap:6px;">
              <span class="pill" style="background:${cSel.corCard || '#334155'};">DV ${esc(cSel.dadoVida)}</span>
              ${guia ? `<span class="pill" style="background:${guia.corFacilidade};">${esc(guia.facilidade)}</span>` : '<span class="pill">Homebrew</span>'}
              ${guia ? `<span class="pill">${esc(guia.usaMagia)}</span>` : ''}
            </div>
            <div style="font-size:0.82rem;color:#e2e8f0;">
              ${esc(guia ? guia.resumo : (cSel.caracteristicas && cSel.caracteristicas[0] ? cSel.caracteristicas[0].desc : ''))}
            </div>
          ` : ''}
        </div>
      </div>

      <div class="row between wizard-footer">
        <button id="wiz-back-inicio" class="btn-sec">← Voltar</button>
        <button id="wiz-next-attrs" class="btn-green">Próximo: Atributos →</button>
      </div>
    `;

    document.getElementById('wiz-sel-raca').onchange = (e) => { draft.especieId = e.target.value; render(); };
    document.getElementById('wiz-sel-classe').onchange = (e) => { draft.classeId = e.target.value; render(); };
    document.getElementById('wiz-back-inicio').onclick = () => { tela = 'inicio'; render(); };
    document.getElementById('wiz-next-attrs').onclick = () => {
      prepararDraftParaClasse(draft.classeId);
      tela = 'atributos';
      render();
    };
  }

  function renderQuiz(body) {
    const esc = RPG.esc;
    const total = PERGUNTAS.length;
    const perg = PERGUNTAS[perguntaIdx];
    const sub = document.getElementById('wiz-subtitle');
    if (sub) sub.textContent = `Teste de Personalidade • Pergunta ${perguntaIdx + 1} de ${total}`;

    const pct = Math.round(((perguntaIdx + 1) / total) * 100);
    const marcada = respostas[perguntaIdx];

    body.innerHTML = `
      <div class="wizard-progress-track">
        <div class="wizard-progress-fill" style="width:${pct}%;"></div>
      </div>
      <h3 class="wizard-question-title">${esc(perg.titulo)}</h3>
      <div class="wizard-options">
        ${perg.opcoes.map((op, idx) => `
          <button class="wizard-option-btn${marcada === idx ? ' selecionada' : ''}" data-wiz-opt="${idx}">
            <strong>${esc(op.texto)}</strong>
            <span class="meta-line">${esc(op.desc)}</span>
          </button>
        `).join('')}
      </div>
      <div class="row between wizard-footer">
        <button id="wiz-quiz-back" class="btn-sec">← Voltar</button>
        <span class="meta-line">Pergunta ${perguntaIdx + 1} de ${total}</span>
      </div>
    `;

    body.querySelectorAll('[data-wiz-opt]').forEach((btn) => {
      btn.onclick = () => {
        respostas[perguntaIdx] = Number(btn.dataset.wizOpt);
        if (perguntaIdx < total - 1) {
          perguntaIdx++;
          render();
        } else {
          top2Sugestoes = calcularTop2Classes(respostas);
          const primeira = top2Sugestoes[0];
          if (primeira) {
            draft.classeId = primeira.id;
            const g = GUIA_CLASSES[primeira.id];
            if (g && g.racaSugeridaId) draft.especieId = g.racaSugeridaId;
          }
          tela = 'resultado';
          render();
        }
      };
    });

    document.getElementById('wiz-quiz-back').onclick = () => {
      if (perguntaIdx > 0) { perguntaIdx--; render(); }
      else { tela = 'inicio'; render(); }
    };
  }

  function renderResultado(body) {
    const esc = RPG.esc;
    const sub = document.getElementById('wiz-subtitle');
    if (sub) sub.textContent = 'Passo 1 de 5 • Resultado do Teste — Escolha sua favorita ou ajuste livremente';

    const racas = racasSelecionaveis();
    const classes = (RPG.DATA && RPG.DATA.CLASSES) || [];

    body.innerHTML = `
      ${renderPassos(1)}
      <div class="wizard-intro">
        ✨ Com base nas suas respostas, estas são as <strong>2 melhores classes</strong> para você começar:
      </div>

      <div class="grid-2">
        ${top2Sugestoes.map((sug, idx) => {
          const cls = obterClasse(sug.id);
          const guia = GUIA_CLASSES[sug.id];
          const racaSug = guia ? obterRaca(guia.racaSugeridaId) : null;
          const ativo = draft.classeId === sug.id;
          return `
            <article class="wizard-result-card${ativo ? ' ativo' : ''}" data-wiz-pick="${esc(sug.id)}">
              <div class="row between">
                <strong>${idx === 0 ? '🥇 1ª Sugestão: ' : '🥈 2ª Sugestão: '}${esc(cls ? cls.nome : sug.id)}</strong>
                <span class="pill" style="background:${guia ? guia.corFacilidade : '#475569'};">${esc(guia ? guia.facilidade : '')}</span>
              </div>
              <div class="row" style="gap:6px;">
                <span class="pill" style="background:${cls ? cls.corCard : '#334155'};">${esc(guia ? guia.usaMagia : '')}</span>
                ${cls ? `<span class="pill">Dado de Vida ${esc(cls.dadoVida)}</span>` : ''}
              </div>
              <div style="font-size:0.83rem;color:#e2e8f0;line-height:1.42;">${esc(guia ? guia.resumo : '')}</div>
              ${racaSug ? `
                <div class="wizard-race-tip">
                  <strong>🧬 Raça sugerida: ${esc(racaSug.nome)}</strong><br>
                  <span class="meta-line">${esc(guia.motivoRaca)}</span>
                </div>
              ` : ''}
              <div class="meta-line" style="margin-top:auto;">${ativo ? '✅ Selecionada abaixo' : 'Clique neste card para escolher'}</div>
            </article>
          `;
        }).join('')}
      </div>

      <div class="card" style="padding:10px 12px;">
        <div class="meta-line" style="margin-bottom:4px;"><strong>Ajuste livre (opcional):</strong></div>
        <div class="grid-2">
          <label class="meta-line">Classe escolhida
            <select id="wiz-res-classe" style="width:100%;margin-top:4px;">
              ${classes.map((c) => `<option value="${esc(c.id)}" ${draft.classeId === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}
            </select>
          </label>
          <label class="meta-line">Raça / Espécie escolhida
            <select id="wiz-res-raca" style="width:100%;margin-top:4px;">
              ${racas.map((r) => `<option value="${esc(r.id)}" ${draft.especieId === r.id ? 'selected' : ''}>${esc(r.nome)}</option>`).join('')}
            </select>
          </label>
        </div>
      </div>

      <div class="row between wizard-footer">
        <div class="row">
          <button id="wiz-refazer" class="btn-sec">🔄 Refazer teste</button>
          <button id="wiz-ver-direto" class="btn-sec">⚔️ Escolher direto</button>
        </div>
        <button id="wiz-next-attrs" class="btn-green">Próximo: Atributos →</button>
      </div>
    `;

    body.querySelectorAll('[data-wiz-pick]').forEach((card) => {
      card.onclick = () => {
        const clsId = card.dataset.wizPick;
        draft.classeId = clsId;
        const g = GUIA_CLASSES[clsId];
        if (g && g.racaSugeridaId) draft.especieId = g.racaSugeridaId;
        render();
      };
    });

    document.getElementById('wiz-res-classe').onchange = (e) => { draft.classeId = e.target.value; render(); };
    document.getElementById('wiz-res-raca').onchange = (e) => { draft.especieId = e.target.value; render(); };
    document.getElementById('wiz-refazer').onclick = () => { tela = 'quiz'; perguntaIdx = 0; respostas = []; render(); };
    document.getElementById('wiz-ver-direto').onclick = () => { veioDoQuiz = false; tela = 'direto'; render(); };
    document.getElementById('wiz-next-attrs').onclick = () => {
      prepararDraftParaClasse(draft.classeId);
      tela = 'atributos';
      render();
    };
  }

  // ===== ETAPA A — ATRIBUTOS =====
  function renderAtributos(body) {
    const esc = RPG.esc;
    const cls = obterClasse(draft.classeId);
    const cfg = obterConfigClasse(draft.classeId);
    const sub = document.getElementById('wiz-subtitle');
    if (sub) sub.textContent = `Passo 2 de 5 • Etapa A — Atributos para ${cls ? cls.nome : 'seu personagem'}`;

    const poolValores = draft.metodoAtributos === '4d6' && draft.rolagens4d6
      ? draft.rolagens4d6.map((x) => x.total)
      : ARRAY_PADRAO;

    body.innerHTML = `
      ${renderPassos(2)}

      <div class="row between">
        <div class="row">
          <button id="wiz-met-padrao" class="${draft.metodoAtributos === 'padrao' ? 'btn-amber' : 'btn-sec'}">📊 Array Padrão (15, 14, 13, 12, 10, 8)</button>
          <button id="wiz-met-4d6" class="${draft.metodoAtributos === '4d6' ? 'btn-amber' : 'btn-sec'}">🎲 Rolagem 4d6 (descartar menor)</button>
        </div>
        <button id="wiz-attr-sugestao" class="btn-green btn-xs">✨ Aplicar sugestão para ${esc(cls ? cls.nome : 'Classe')}</button>
      </div>

      ${draft.metodoAtributos === '4d6' ? `
        <div class="card" style="padding:10px 12px;">
          <div class="row between">
            <span class="meta-line">Clique para rolar 6 atributos (4d6 descartando o menor dado de cada grupo):</span>
            <button id="wiz-roll-4d6" class="btn-amber btn-xs">🎲 Rolar 4d6</button>
          </div>
          ${draft.rolagens4d6 ? `
            <div class="row" style="gap:6px;margin-top:4px;">
              ${draft.rolagens4d6.map((g) => {
                const nums = g.dados.map((d, di) => (di === g.menorIdx ? `<s style="opacity:0.45;">${d}</s>` : `<b>${d}</b>`)).join(', ');
                return `<span class="wiz-roll-chip">[${nums}] = <strong>${g.total}</strong></span>`;
              }).join('')}
            </div>
          ` : ''}
        </div>
      ` : ''}

      <div class="grid-2">
        ${ATTRS.map((attr) => {
          const val = Number(draft.atributos[attr] ?? 10);
          const mod = RPG.fmtMod(RPG.mod(val));
          const ehPrincipal = cfg.principais[0] === attr;
          const ehSecundario = cfg.principais[1] === attr;
          const dica = (cfg.dicasAttr && cfg.dicasAttr[attr]) || EXPLICACAO_BASE[attr];
          const opcoesVal = [...new Set([...poolValores, val])].sort((a, b) => b - a);
          return `
            <div class="wiz-attr-card${ehPrincipal ? ' principal' : ehSecundario ? ' secundario' : ''}">
              <div class="row between">
                <div class="row" style="gap:6px;">
                  <strong>${attr}</strong>
                  ${ehPrincipal ? '<span class="pill" style="background:var(--amber);">⭐ Principal</span>' : ''}
                  ${ehSecundario ? '<span class="pill" style="background:var(--primary);">Secundário</span>' : ''}
                </div>
                <div class="row" style="gap:6px;">
                  <select data-wiz-attr="${attr}" style="width:68px;text-align:center;font-weight:700;">
                    ${opcoesVal.map((v) => `<option value="${v}" ${v === val ? 'selected' : ''}>${v}</option>`).join('')}
                  </select>
                  <span class="wiz-mod-badge">${val} → <strong>${mod}</strong></span>
                </div>
              </div>
              <div class="meta-line">${esc(dica)}</div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="row between wizard-footer">
        <button id="wiz-a-back" class="btn-sec">← Voltar</button>
        <button id="wiz-a-next" class="btn-green">Próximo: Perícias e Equipamento →</button>
      </div>
    `;

    document.getElementById('wiz-met-padrao').onclick = () => {
      draft.metodoAtributos = 'padrao';
      aplicarSugestaoAtributos(ARRAY_PADRAO);
      render();
    };
    document.getElementById('wiz-met-4d6').onclick = () => {
      draft.metodoAtributos = '4d6';
      if (!draft.rolagens4d6) rolarConjunto4d6();
      else aplicarSugestaoAtributos(draft.rolagens4d6.map((x) => x.total));
      render();
    };
    const btnRoll = document.getElementById('wiz-roll-4d6');
    if (btnRoll) btnRoll.onclick = () => { rolarConjunto4d6(); render(); };

    document.getElementById('wiz-attr-sugestao').onclick = () => {
      aplicarSugestaoAtributos();
      render();
    };

    body.querySelectorAll('[data-wiz-attr]').forEach((sel) => {
      sel.onchange = () => {
        const attrAlvo = sel.dataset.wizAttr;
        const novoVal = Number(sel.value);
        const antigoVal = draft.atributos[attrAlvo];
        // Troca inteligente no Array Padrão (ou 4d6) para evitar duplicar acidentalmente um valor único
        const outroAttr = ATTRS.find((k) => k !== attrAlvo && draft.atributos[k] === novoVal);
        draft.atributos[attrAlvo] = novoVal;
        if (outroAttr) draft.atributos[outroAttr] = antigoVal;
        render();
      };
    });

    document.getElementById('wiz-a-back').onclick = () => {
      tela = veioDoQuiz && top2Sugestoes.length ? 'resultado' : 'direto';
      render();
    };
    document.getElementById('wiz-a-next').onclick = () => {
      tela = 'pericias';
      render();
    };
  }

  // ===== ETAPA B — PERÍCIAS E EQUIPAMENTO INICIAL =====
  function renderPericias(body) {
    const esc = RPG.esc;
    const cls = obterClasse(draft.classeId);
    const cfg = obterConfigClasse(draft.classeId);
    const sub = document.getElementById('wiz-subtitle');
    if (sub) sub.textContent = `Passo 3 de 5 • Etapa B — Perícias e Equipamento Inicial (${cls ? cls.nome : ''})`;

    // Garante que todas as perícias selecionadas são válidas e dentro do limite
    draft.pericias = (draft.pericias || []).filter((p) => cfg.pericias.includes(p)).slice(0, cfg.qtdPericias);
    const qtdSel = draft.pericias.length;
    const limite = cfg.qtdPericias;
    const atingiuLimite = qtdSel >= limite;

    body.innerHTML = `
      ${renderPassos(3)}

      <div class="card">
        <div class="row between">
          <div>
            <strong>🎯 Perícias Iniciais de ${esc(cls ? cls.nome : '')}</strong>
            <span id="wiz-skill-count" class="pill" style="background:${atingiuLimite ? 'var(--green)' : 'var(--amber)'};margin-left:6px;">${qtdSel} de ${limite} selecionadas</span>
          </div>
          <button id="wiz-skill-sug" class="btn-sec btn-xs">✨ Aplicar sugeridas</button>
        </div>
        <div class="wiz-skills-grid">
          ${cfg.pericias.map((sk) => {
            const marcada = draft.pericias.includes(sk);
            const recomendada = cfg.sugeridas.includes(sk);
            const travada = !marcada && atingiuLimite;
            return `
              <label class="wiz-skill-item${marcada ? ' marcada' : ''}${travada ? ' travada' : ''}">
                <input type="checkbox" data-wiz-skill="${esc(sk)}" ${marcada ? 'checked' : ''} ${travada ? 'disabled' : ''}>
                <span>${esc(sk)}</span>
                ${recomendada ? '<span class="meta-line" title="Perícia recomendada para esta classe">⭐</span>' : ''}
              </label>
            `;
          }).join('')}
        </div>
      </div>

      <div class="card">
        <strong>🎒 Escolha seu Kit de Equipamento Inicial</strong>
        <div class="grid-2">
          ${cfg.kits.map((k, idx) => `
            <article class="wizard-result-card${draft.kitIdx === idx ? ' ativo' : ''}" data-wiz-kit="${idx}">
              <div class="row between">
                <strong>${esc(k.nome)}</strong>
                <span class="pill" style="background:${draft.kitIdx === idx ? 'var(--green)' : '#475569'};">${draft.kitIdx === idx ? '✓ Escolhido' : 'Selecionar'}</span>
              </div>
              <div style="font-size:0.81rem;color:#e2e8f0;line-height:1.4;">${esc(k.desc)}</div>
            </article>
          `).join('')}
        </div>
      </div>

      <div class="row between wizard-footer">
        <button id="wiz-b-back" class="btn-sec">← Voltar</button>
        <button id="wiz-b-next" class="btn-green">Próximo: ${cfg.truquesNv1 > 0 || cfg.magiasNv1 > 0 ? 'Magias Nível 1' : 'Habilidades Nível 1'} →</button>
      </div>
    `;

    document.getElementById('wiz-skill-sug').onclick = () => {
      draft.pericias = cfg.sugeridas.slice(0, limite);
      render();
    };

    body.querySelectorAll('[data-wiz-skill]').forEach((chk) => {
      chk.onchange = () => {
        const sk = chk.dataset.wizSkill;
        if (chk.checked) {
          if (draft.pericias.length < limite && !draft.pericias.includes(sk)) {
            draft.pericias.push(sk);
          }
        } else {
          draft.pericias = draft.pericias.filter((x) => x !== sk);
        }
        render();
      };
    });

    body.querySelectorAll('[data-wiz-kit]').forEach((card) => {
      card.onclick = () => { draft.kitIdx = Number(card.dataset.wizKit); render(); };
    });

    document.getElementById('wiz-b-back').onclick = () => { tela = 'atributos'; render(); };
    document.getElementById('wiz-b-next').onclick = () => { tela = 'magias'; render(); };
  }

  // ===== ETAPA C — TRUQUES, MAGIAS E HABILIDADES DE NÍVEL 1 =====
  function renderMagiasOuHabilidades(body) {
    const esc = RPG.esc;
    const cls = obterClasse(draft.classeId);
    const cfg = obterConfigClasse(draft.classeId);
    const ehConjuradorNv1 = cfg.truquesNv1 > 0 || cfg.magiasNv1 > 0;
    const sub = document.getElementById('wiz-subtitle');
    if (sub) {
      sub.textContent = ehConjuradorNv1
        ? `Passo 4 de 5 • Etapa C — Truques e Magias de 1º Círculo (${cls ? cls.nome : ''})`
        : `Passo 4 de 5 • Etapa C — Habilidades de Nível 1 (${cls ? cls.nome : ''})`;
    }

    if (!ehConjuradorNv1) {
      const feats = habilidadesNivel1DaClasse();
      body.innerHTML = `
        ${renderPassos(4)}
        <div class="card">
          <strong>⚡ Habilidades de Nível 1 — ${esc(cls ? cls.nome : '')}</strong>
          <div class="wizard-intro">${esc(cfg.dicaMarcial || 'Esta classe não conjura magias no Nível 1 — sua força vem das habilidades abaixo:')}</div>
          <div class="wiz-feats-list">
            ${feats.map((f) => `
              <div class="wiz-feat-card">
                <div class="row between">
                  <strong>✦ ${esc(f.nome)}</strong>
                  <span class="pill">${esc(f.tipoAcao || 'Nível 1')}</span>
                </div>
                <div class="meta-line" style="color:#cbd5e1;white-space:pre-line;">${esc(String(f.desc || '').slice(0, 360))}${String(f.desc || '').length > 360 ? '…' : ''}</div>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="row between wizard-footer">
          <button id="wiz-c-back" class="btn-sec">← Voltar</button>
          <button id="wiz-c-next" class="btn-green">Próximo: Identidade e Resumo →</button>
        </div>
      `;

      document.getElementById('wiz-c-back').onclick = () => { tela = 'pericias'; render(); };
      document.getElementById('wiz-c-next').onclick = () => { tela = 'final'; render(); };
      return;
    }

    const truquesDisp = magiasDaClasse(0);
    const magias1Disp = magiasDaClasse(1);
    const q = filtroMagiaWiz.trim().toLowerCase();
    const filtra = (arr) => !q ? arr : arr.filter((m) => `${m.nome} ${m.nomeEn || ''} ${m.escola} ${m.desc}`.toLowerCase().includes(q));

    const truquesFiltrados = filtra(truquesDisp);
    const magias1Filtradas = filtra(magias1Disp);

    const limT = cfg.truquesNv1;
    const limM = cfg.magiasNv1;
    const selT = draft.truquesIds.length;
    const selM = draft.magiasIds.length;

    body.innerHTML = `
      ${renderPassos(4)}

      <div class="row between">
        <div class="row" style="gap:6px;">
          <span id="wiz-cantrip-count" class="pill" style="background:${selT >= limT ? 'var(--green)' : 'var(--amber)'};">Truques: ${selT} de ${limT}</span>
          <span id="wiz-spell1-count" class="pill" style="background:${selM >= limM ? 'var(--green)' : 'var(--amber)'};">1º Círculo: ${selM} de ${limM}</span>
        </div>
        <div class="row" style="gap:6px;">
          <input id="wiz-spell-search" type="text" value="${esc(filtroMagiaWiz)}" placeholder="Filtrar magias..." style="width:180px;padding:4px 8px;">
          <button id="wiz-spell-auto" class="btn-sec btn-xs">✨ Sugerir automaticamente</button>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <strong>✨ Truques (Nível 0 — uso ilimitado)</strong>
          <div class="wiz-spell-scroll">
            ${truquesFiltrados.map((m) => {
              const marcada = draft.truquesIds.includes(m.id);
              const travada = !marcada && selT >= limT;
              return `
                <label class="wiz-spell-opt${marcada ? ' marcada' : ''}${travada ? ' travada' : ''}">
                  <input type="checkbox" data-wiz-truque="${esc(m.id)}" ${marcada ? 'checked' : ''} ${travada ? 'disabled' : ''}>
                  <div>
                    <strong>${esc(m.nome)}</strong> <span class="meta-line">(${esc(m.escola)})</span>
                    <div class="meta-line">${esc(String(m.desc || '').slice(0, 110))}…</div>
                  </div>
                </label>
              `;
            }).join('') || '<div class="meta-line">Nenhum truque encontrado.</div>'}
          </div>
        </div>

        <div class="card">
          <strong>📖 Magias de 1º Círculo</strong>
          <div class="wiz-spell-scroll">
            ${magias1Filtradas.map((m) => {
              const marcada = draft.magiasIds.includes(m.id);
              const travada = !marcada && selM >= limM;
              return `
                <label class="wiz-spell-opt${marcada ? ' marcada' : ''}${travada ? ' travada' : ''}">
                  <input type="checkbox" data-wiz-magia1="${esc(m.id)}" ${marcada ? 'checked' : ''} ${travada ? 'disabled' : ''}>
                  <div>
                    <strong>${esc(m.nome)}</strong> <span class="meta-line">(${esc(m.escola)} • ${esc(m.alcance)})</span>
                    <div class="meta-line">${esc(String(m.desc || '').slice(0, 110))}…</div>
                  </div>
                </label>
              `;
            }).join('') || '<div class="meta-line">Nenhuma magia encontrada.</div>'}
          </div>
        </div>
      </div>

      <div class="row between wizard-footer">
        <button id="wiz-c-back" class="btn-sec">← Voltar</button>
        <button id="wiz-c-next" class="btn-green">Próximo: Identidade e Resumo →</button>
      </div>
    `;

    document.getElementById('wiz-spell-search').oninput = (e) => {
      filtroMagiaWiz = e.target.value;
      render();
      const inp = document.getElementById('wiz-spell-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };

    document.getElementById('wiz-spell-auto').onclick = () => {
      draft.truquesIds = truquesDisp.slice(0, limT).map((m) => m.id);
      draft.magiasIds = magias1Disp.slice(0, limM).map((m) => m.id);
      render();
    };

    body.querySelectorAll('[data-wiz-truque]').forEach((chk) => {
      chk.onchange = () => {
        const id = chk.dataset.wizTruque;
        if (chk.checked) {
          if (draft.truquesIds.length < limT && !draft.truquesIds.includes(id)) draft.truquesIds.push(id);
        } else {
          draft.truquesIds = draft.truquesIds.filter((x) => x !== id);
        }
        render();
      };
    });

    body.querySelectorAll('[data-wiz-magia1]').forEach((chk) => {
      chk.onchange = () => {
        const id = chk.dataset.wizMagia1;
        if (chk.checked) {
          if (draft.magiasIds.length < limM && !draft.magiasIds.includes(id)) draft.magiasIds.push(id);
        } else {
          draft.magiasIds = draft.magiasIds.filter((x) => x !== id);
        }
        render();
      };
    });

    document.getElementById('wiz-c-back').onclick = () => { tela = 'pericias'; render(); };
    document.getElementById('wiz-c-next').onclick = () => { tela = 'final'; render(); };
  }

  // ===== ETAPA D — IDENTIDADE E RESUMO FINAL =====
  function renderFinal(body) {
    const esc = RPG.esc;
    const race = obterRaca(draft.especieId);
    const cls = obterClasse(draft.classeId);
    const resumo = calcularResumoNivel1();
    const sub = document.getElementById('wiz-subtitle');
    if (sub) sub.textContent = 'Passo 5 de 5 • Etapa D — Identidade, Retrato e Resumo Final (Nível 1)';

    const previewSrc = draft.portraitUpload ? draft.portraitUpload.dataUrl : (draft.avatarUrl || '');
    const inicial = (draft.nome || (cls && cls.nome) || '?').trim()[0].toUpperCase();

    body.innerHTML = `
      ${renderPassos(5)}

      <div class="grid-2">
        <div class="card">
          <strong>🪪 Identidade &amp; Retrato</strong>
          <label class="meta-line">Nome do Personagem
            <div class="row" style="margin-top:4px;">
              <input id="wiz-nome" class="flex1" type="text" value="${esc(draft.nome)}" placeholder="Ex.: Kaelen Sombraférrea" />
              <button id="wiz-nome-rand" class="btn-sec btn-xs" title="Sugerir nome de fantasia">🎲</button>
            </div>
          </label>
          <label class="meta-line">Antecedente / Origem
            <select id="wiz-origem" style="width:100%;margin-top:4px;">
              ${ANTECEDENTES.map((a) => `<option value="${esc(a.nome)}" ${draft.origem === a.nome ? 'selected' : ''}>${esc(a.nome)}</option>`).join('')}
            </select>
          </label>
          <label class="meta-line">Traço de Personalidade
            <input id="wiz-pers" type="text" style="width:100%;margin-top:4px;" value="${esc(draft.personalidade)}" />
          </label>

          <div class="row" style="margin-top:6px;gap:10px;">
            <div id="wiz-avatar-box" class="sheet-avatar">
              ${previewSrc ? `<img id="wiz-avatar-img" src="${esc(previewSrc)}" alt="Retrato" />` : `<span>${esc(inicial)}</span>`}
            </div>
            <div class="row" style="gap:5px;">
              <button id="wiz-portrait-dicebear" class="btn-sec btn-xs">🎲 DiceBear</button>
              <button id="wiz-portrait-upload" class="btn-sec btn-xs">🖼️ Subir Imagem</button>
              <input id="wiz-portrait-file" type="file" accept="image/png,image/jpeg,image/webp" hidden />
              <button id="wiz-portrait-clear" class="btn-sec btn-xs" ${previewSrc ? '' : 'disabled'} title="Remover retrato">✖</button>
            </div>
          </div>
        </div>

        <div class="card">
          <strong>📋 Resumo Calculado (D&amp;D Nível 1)</strong>
          <div class="meta-line"><strong>${esc(race ? race.nome : '')} • ${esc(cls ? cls.nome : '')}</strong> — Nível 1</div>

          <div class="wiz-summary-stats">
            <div class="wiz-stat-tile"><span>❤️ PV Máx</span><strong>${resumo.hpMax}</strong></div>
            <div class="wiz-stat-tile"><span>🛡️ CA Est.</span><strong>${resumo.caTotal}</strong></div>
            <div class="wiz-stat-tile"><span>⚡ Iniciativa</span><strong>${RPG.fmtMod(resumo.iniciativa)}</strong></div>
            <div class="wiz-stat-tile"><span>🎯 Prof.</span><strong>+${resumo.bp}</strong></div>
          </div>

          <div class="row" style="gap:5px;">
            ${ATTRS.map((a) => `<span class="pill">${a} ${draft.atributos[a]} (${RPG.fmtMod(RPG.mod(draft.atributos[a]))})</span>`).join('')}
          </div>

          <div class="meta-line"><strong>Perícias:</strong> ${esc((draft.pericias || []).join(', ') || 'Nenhuma')}</div>
          <div class="meta-line"><strong>Kit:</strong> ${esc(resumo.kit ? resumo.kit.nome : 'Padrão')}</div>
          ${(draft.truquesIds.length || draft.magiasIds.length)
            ? `<div class="meta-line"><strong>Magias:</strong> ${draft.truquesIds.length} truque(s) + ${draft.magiasIds.length} de 1º círculo</div>`
            : ''}

          <label class="chk" style="margin-top:auto;">
            <input id="wiz-sync-token" type="checkbox" ${draft.criarTokenVtt ? 'checked' : ''}>
            🎭 Também criar/atualizar Token no Tabuleiro VTT
          </label>
        </div>
      </div>

      <div class="row between wizard-footer">
        <button id="wiz-d-back" class="btn-sec">← Voltar</button>
        <button id="wiz-finish" class="btn-green">✅ Finalizar e Preencher Ficha</button>
      </div>
    `;

    const imgAv = document.getElementById('wiz-avatar-img');
    if (imgAv) {
      imgAv.onerror = () => {
        const box = document.getElementById('wiz-avatar-box');
        if (box) box.innerHTML = `<span>${RPG.esc(inicial)}</span>`;
      };
    }

    document.getElementById('wiz-nome').oninput = (e) => { draft.nome = e.target.value; };
    document.getElementById('wiz-nome-rand').onclick = () => {
      draft.nome = NOMES_SUGERIDOS[Math.floor(Math.random() * NOMES_SUGERIDOS.length)];
      render();
    };
    document.getElementById('wiz-origem').onchange = (e) => {
      draft.origem = e.target.value;
      const found = ANTECEDENTES.find((a) => a.nome === draft.origem);
      if (found) draft.personalidade = found.traco;
      render();
    };
    document.getElementById('wiz-pers').oninput = (e) => { draft.personalidade = e.target.value; };

    document.getElementById('wiz-portrait-dicebear').onclick = () => {
      const seed = encodeURIComponent((draft.nome || 'Aventureiro') + '_' + Math.floor(Math.random() * 999));
      draft.portraitUpload = null;
      draft.avatarUrl = `https://api.dicebear.com/9.x/adventurer/svg?seed=${seed}`;
      render();
    };
    document.getElementById('wiz-portrait-upload').onclick = () => document.getElementById('wiz-portrait-file').click();
    document.getElementById('wiz-portrait-file').onchange = (e) => {
      const f = e.target.files[0];
      if (f && RPG.vtt && RPG.vtt.comprimirAvatarToken) {
        RPG.vtt.comprimirAvatarToken(f, (res) => {
          draft.portraitUpload = res;
          draft.avatarUrl = '';
          render();
        });
      }
      e.target.value = '';
    };
    document.getElementById('wiz-portrait-clear').onclick = () => {
      draft.portraitUpload = null;
      draft.avatarUrl = '';
      render();
    };

    document.getElementById('wiz-sync-token').onchange = (e) => { draft.criarTokenVtt = e.target.checked; };
    document.getElementById('wiz-d-back').onclick = () => { tela = 'magias'; render(); };
    document.getElementById('wiz-finish').onclick = finalizarEPreencherFicha;
  }

  function render() {
    const body = document.getElementById('wiz-body');
    if (!body) return;
    if (tela === 'inicio') renderInicio(body);
    else if (tela === 'direto') renderDireto(body);
    else if (tela === 'quiz') renderQuiz(body);
    else if (tela === 'resultado') renderResultado(body);
    else if (tela === 'atributos') renderAtributos(body);
    else if (tela === 'pericias') renderPericias(body);
    else if (tela === 'magias') renderMagiasOuHabilidades(body);
    else renderFinal(body);
  }

  function abrir() {
    const modal = document.getElementById('wizard-modal');
    if (!modal) return;
    draft = criarDraftPadrao();
    tela = 'inicio';
    veioDoQuiz = false;
    perguntaIdx = 0;
    respostas = [];
    top2Sugestoes = [];
    filtroMagiaWiz = '';
    aberto = true;
    modal.classList.remove('hidden');
    render();
  }

  function fechar() {
    const modal = document.getElementById('wizard-modal');
    if (modal) modal.classList.add('hidden');
    aberto = false;
  }

  function init() {
    const btnClose = document.getElementById('wiz-close');
    const modal = document.getElementById('wizard-modal');
    if (btnClose) btnClose.onclick = fechar;
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'wizard-modal') fechar();
      });
    }
    window.addEventListener('keydown', (e) => {
      if (aberto && e.key === 'Escape') fechar();
    });
  }

  return {
    init,
    abrir,
    fechar,
    calcularTop2Classes,
    obterConfigClasse,
    PERGUNTAS,
    GUIA_CLASSES,
    CONFIG_CLASSE
  };
})();
