window.RPG = window.RPG || {};
window.RPG.DATA = window.RPG.DATA || {};

window.RPG.DATA.RACES = [
  {
    id: 'humano',
    nome: 'Humano',
    fonte: 'Livro do Jogador (5e / 2024)',
    bonus: '+1 em todos os atributos (ou Talento de Origem na 2024)',
    deslocamento: '9m',
    tamanho: 'Médio',
    visaoEscuro: 'Nenhuma',
    idiomas: 'Comum e mais um idioma',
    tracos: ['Versátil: proficiência em uma perícia extra e Inspiração Heroica após descanso longo (2024).'],
    subracas: [
      { nome: 'Humano Padrão', desc: '+1 em todos os atributos.' },
      { nome: 'Revenant Humano (Heróis Góticos)', desc: '+1 em dois atributos diferentes e +1 CON. Natureza Implacável: regenera 1 PV/turno abaixo da metade do PV e retorna em 24h até cumprir seu objetivo.' }
    ]
  },
  {
    id: 'anao',
    nome: 'Anão',
    fonte: 'Resumo das Raças / Livro do Jogador',
    bonus: '+2 Constituição',
    deslocamento: '7,5m (9m na 2024)',
    tamanho: 'Médio',
    visaoEscuro: '18m (36m Duergar)',
    idiomas: 'Comum e Anão',
    tracos: ['Resiliência Anã: vantagem contra veneno e resistência a dano venenoso.', 'Treinamento em Combate e Ferramentas de Artesão.'],
    subracas: [
      { nome: 'Anão da Colina', desc: '+1 Sabedoria. Tenacidade Anã: +1 PV máximo por nível.' },
      { nome: 'Anão da Montanha', desc: '+2 Força. Proficiência com armaduras leves e médias.' },
      { nome: 'Anão Cinzento (Duergar)', desc: '+1 Força. Visão no Escuro Superior (36m), Resistência Duergar (ilusões, enfeitiçado, paralisado), Magia Duergar (Aumentar/Reduzir no 3º e Invisibilidade no 5º nível).' }
    ]
  },
  {
    id: 'elfo',
    nome: 'Elfo',
    fonte: 'Resumo das Raças / Livro do Jogador',
    bonus: '+2 Destreza',
    deslocamento: '9m',
    tamanho: 'Médio',
    visaoEscuro: '18m (36m Drow)',
    idiomas: 'Comum e Élfico',
    tracos: ['Ancestral Feérico: vantagem contra ser enfeitiçado e imune a sono mágico.', 'Transe (4h de descanso) e Sentidos Aguçados (Percepção).'],
    subracas: [
      { nome: 'Alto Elfo', desc: '+1 Inteligência. Conhece 1 truque de Mago e idioma adicional.' },
      { nome: 'Elfo da Floresta', desc: '+1 Sabedoria. Deslocamento 10,5m e Máscara da Natureza.' },
      { nome: 'Elfo Negro (Drow)', desc: '+1 Carisma. Visão no Escuro Superior (36m), Sensibilidade à Luz Solar, Magia Drow (Globos de Luz; Fogo das Fadas nv.3; Escuridão nv.5) e armas drows.' }
    ]
  },
  {
    id: 'halfling',
    nome: 'Halfling',
    fonte: 'Resumo das Raças',
    bonus: '+2 Destreza',
    deslocamento: '7,5m (9m na 2024)',
    tamanho: 'Pequeno',
    visaoEscuro: 'Nenhuma',
    idiomas: 'Comum e Halfling',
    tracos: ['Sortudo: rerrola 1 natural em ataques, testes ou salvaguardas.', 'Bravura: vantagem contra ser amedrontado.'],
    subracas: [
      { nome: 'Pés Leves', desc: '+1 Carisma. Furtividade Natural: pode se esconder atrás de criaturas maiores.' },
      { nome: 'Robusto', desc: '+1 Constituição. Resiliência contra venenos.' },
      { nome: 'Fantasma', desc: '+1 Sabedoria. Dialeto Silencioso: telepatia a 9m com uma criatura que compartilhe idioma.' }
    ]
  },
  {
    id: 'draconato',
    nome: 'Draconato',
    fonte: 'Resumo das Raças / Heróis Góticos',
    bonus: '+2 Força, +1 Carisma',
    deslocamento: '9m',
    tamanho: 'Médio',
    visaoEscuro: 'Nenhuma (18m na 2024)',
    idiomas: 'Comum e Dracônico',
    tracos: [
      'Ancestral Dracônico (Sopro e Resistência): Azul/Bronze (Elétrico, linha 1,5x9m DES), Branco/Prata (Gelo, cone 4,5m CON), Preto/Cobre (Ácido, linha 1,5x9m DES), Verde (Veneno, cone 4,5m CON), Vermelho/Latão/Ouro (Fogo, cone 4,5m DES).'
    ],
    subracas: [
      { nome: 'Draconato Padrão', desc: 'Escolha um dos 10 ancestrais cromáticos ou metálicos.' },
      { nome: 'Revenant Draconato (Heróis Góticos)', desc: '+1 FOR, +1 CAR, +1 CON. Sopro e resistência mudam para dano Necrótico + Natureza Implacável.' }
    ]
  },
  {
    id: 'gnomo',
    nome: 'Gnomo',
    fonte: 'Resumo das Raças',
    bonus: '+2 Inteligência',
    deslocamento: '7,5m (9m na 2024)',
    tamanho: 'Pequeno',
    visaoEscuro: '18m',
    idiomas: 'Comum e Gnomo',
    tracos: ['Esperteza Gnômica: vantagem em testes de resistência de INT, SAB e CAR contra magias.'],
    subracas: [
      { nome: 'Gnomo da Floresta', desc: '+1 Destreza. Ilusionista nato (Ilusão Menor) e falar com pequenos animais.' },
      { nome: 'Gnomo das Rochas', desc: '+1 Constituição. Engenhoqueiro e Conhecimento de Artífice.' }
    ]
  },
  {
    id: 'meio_elfo',
    nome: 'Meio-Elfo',
    fonte: 'Resumo das Raças',
    bonus: '+2 Carisma, +1 em dois atributos à escolha',
    deslocamento: '9m',
    tamanho: 'Médio',
    visaoEscuro: '18m',
    idiomas: 'Comum, Élfico e +1 idioma',
    tracos: ['Ancestral Feérico (vantagem contra enfeitiçado, imune a sono mágico).', 'Versatilidade: proficiência em duas perícias à escolha.'],
    subracas: []
  },
  {
    id: 'meio_orc',
    nome: 'Meio-Orc / Orc',
    fonte: 'Livro do Jogador (5e / 2024)',
    bonus: '+2 Força, +1 Constituição',
    deslocamento: '9m',
    tamanho: 'Médio',
    visaoEscuro: '18m',
    idiomas: 'Comum e Orc',
    tracos: ['Resistência Implacável: ao cair a 0 PV, cai para 1 PV (1x/descanso longo).', 'Ataques Selvagens: dado extra de dano em acerto crítico.'],
    subracas: []
  },
  {
    id: 'tiefling',
    nome: 'Tiefling',
    fonte: 'Resumo das Raças',
    bonus: '+2 Carisma, +1 Inteligência',
    deslocamento: '9m',
    tamanho: 'Médio',
    visaoEscuro: '18m',
    idiomas: 'Comum e Infernal',
    tracos: ['Resistência Diabólica: resistência a dano de Fogo.', 'Legado Infernal: Taumaturgia (nv.1), Repreensão Infernal (nv.3) e Escuridão (nv.5).'],
    subracas: [
      { nome: 'Legado Infernal', desc: 'Conjuração inata baseada em Carisma.' },
      { nome: 'Tiefling Alado (Variação)', desc: 'Substitui Legado Infernal por asas de morcego com deslocamento de voo de 9m.' }
    ]
  },
  {
    id: 'genasi',
    nome: 'Genasi',
    fonte: 'Resumo das Raças',
    bonus: '+2 Constituição',
    deslocamento: '9m',
    tamanho: 'Médio',
    visaoEscuro: 'Nenhuma (Fogo: 18m)',
    idiomas: 'Comum e Primordial',
    tracos: ['Herança elemental com conjuração inata baseada em Constituição.'],
    subracas: [
      { nome: 'Genasi da Terra', desc: '+1 Força. Caminhada Terrestre (ignora terreno difícil de terra/pedra) e Passos sem Pegadas (1x/dia).' },
      { nome: 'Genasi do Ar', desc: '+1 Destreza. Fôlego Interminável e Levitação (1x/dia).' },
      { nome: 'Genasi do Fogo', desc: '+1 Inteligência. Visão no Escuro 18m, resistência a fogo, Produzir Chamas e Mãos Flamejantes.' },
      { nome: 'Genasi da Água', desc: '+1 Sabedoria. Resistência a ácido, anfíbio, natação 9m, Moldar Água e Criar/Destruir Água.' }
    ]
  },
  {
    id: 'revenant',
    nome: 'Sub-raça: Revenant (Morto-Vivo Vingativo)',
    fonte: 'Unearthed Arcana — Heróis Góticos',
    bonus: '+1 Constituição (substitui sub-raça original)',
    deslocamento: 'Conforme raça base',
    tamanho: 'Conforme raça base',
    visaoEscuro: 'Conforme raça base',
    idiomas: 'Conforme raça base',
    tracos: [
      'Natureza Implacável: se iniciar o turno abaixo da metade dos PV, recupera 1 PV.',
      'Retorno Inevitável: se morrer, retorna à vida 24h depois a até 1 milha de onde caiu até concluir seu objetivo.',
      'Sentido do Objetivo: sabe sempre a distância e direção de qualquer criatura ligada ao seu objetivo no mesmo plano.'
    ],
    subracas: []
  }
];
