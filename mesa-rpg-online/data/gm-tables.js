window.RPG = window.RPG || {};
window.RPG.DATA = window.RPG.DATA || {};

window.RPG.DATA.GM_TABLES = {
  lojas: [
    'Loja de penhores', 'Ervas / incensos', 'Frutas / vegetais', 'Carnes secas', 'Cerâmica',
    'Funerária', 'Livros', 'Agiota', 'Armas / armaduras', 'Mercearia',
    'Ferreiro', 'Carpinteiro', 'Tecelão', 'Joalheiro', 'Padeiro',
    'Cartógrafo', 'Alfaiate', 'Cordoeiro', 'Pedreiro', 'Escriba'
  ],
  armazens: [
    { min: 1, max: 4, texto: 'Vazio ou abandonado' },
    { min: 5, max: 6, texto: 'Bem guardado, mercadorias caras' },
    { min: 7, max: 10, texto: 'Mercadorias baratas' },
    { min: 11, max: 14, texto: 'Mercadorias volumosas' },
    { min: 15, max: 15, texto: 'Animais vivos' },
    { min: 16, max: 17, texto: 'Armas / armaduras' },
    { min: 18, max: 19, texto: 'Mercadorias de uma terra distante' },
    { min: 20, max: 20, texto: 'Antro secreto de contrabandistas' }
  ],
  masmorraInicial: [
    'Quadrada, 6 x 6 m; passagem em cada parede',
    'Quadrada, 6 x 6 m; porta em duas paredes, passagem na terceira parede',
    'Quadrada, 12 x 12 m; porta em três paredes',
    'Retangular, 24 x 6 m, com fileiras de colunas no meio; duas passagens nas paredes longas e portas nas curtas',
    'Retangular, 6 x 12 m; passagem em cada parede',
    'Circular, 12 m de diâmetro; uma passagem em cada direção cardinal',
    'Circular, 12 m de diâmetro; uma passagem em cada direção cardinal; poço no meio da sala (leva a nível inferior)',
    'Quadrada, 6 x 6 m; porta em duas paredes, passagem na terceira, porta secreta na quarta',
    'Passagem, 3 m de largura; interseção em T',
    'Passagem, 3 m de largura; interseção de quatro vias'
  ],
  camaraArmadilhaMortal: [
    { min: 1, max: 1, texto: 'Antecâmara ou sala de estar para espectadores' },
    { min: 2, max: 8, texto: 'Casa da guarda fortificada contra intrusos' },
    { min: 9, max: 11, texto: 'Cofre para guardar tesouros importantes, acessível apenas por porta trancada ou secreta (75% de chance de armadilha)' },
    { min: 12, max: 14, texto: 'Sala contendo um enigma que deve ser resolvido para evitar uma armadilha ou monstro' },
    { min: 15, max: 19, texto: 'Armadilha projetada para matar ou capturar criaturas' },
    { min: 20, max: 20, texto: 'Sala de observação permitindo que guardas ou espectadores observem invasores' }
  ],
  camaraCovil: [
    { min: 1, max: 1, texto: 'Armorial abastecido com armas e armaduras' },
    { min: 2, max: 2, texto: 'Câmara de audiência para receber convidados' },
    { min: 3, max: 3, texto: 'Salão de banquete para celebrações importantes' },
    { min: 4, max: 4, texto: 'Quartéis onde os defensores do covil ficam aquartelados' },
    { min: 5, max: 5, texto: 'Quarto para uso dos líderes' },
    { min: 6, max: 6, texto: 'Capela onde os habitantes do covil cultuam' },
    { min: 7, max: 7, texto: 'Cisterna ou poço de água potável' },
    { min: 8, max: 9, texto: 'Casa da guarda para defender o covil' },
    { min: 10, max: 10, texto: 'Canil para animais de estimação e bestas de guarda' },
    { min: 11, max: 11, texto: 'Cozinha para armazenar e preparar comida' },
    { min: 12, max: 12, texto: 'Baia ou prisão onde os cativos são mantidos' },
    { min: 13, max: 14, texto: 'Armazém, maioria de bens não-perecíveis' },
    { min: 15, max: 15, texto: 'Sala do trono onde os líderes mantêm a corte' },
    { min: 16, max: 16, texto: 'Câmara de tortura' },
    { min: 17, max: 17, texto: 'Sala de treino e exercício' },
    { min: 18, max: 18, texto: 'Sala de troféus ou museu' },
    { min: 19, max: 19, texto: 'Latrina ou banheiro' },
    { min: 20, max: 20, texto: 'Oficina para construção de armas, armaduras e ferramentas' }
  ],
  teleporte: {
    'Círculo Permanente': { azar: 0, similar: 0, fora: 0 },
    'Objeto Associado':   { azar: 0, similar: 0, fora: 0 },
    'Muito Familiar':     { azar: 5, similar: 13, fora: 24 },
    'Visto Casualmente':  { azar: 33, similar: 43, fora: 53 },
    'Visto uma Vez':      { azar: 43, similar: 53, fora: 73 },
    'Descrição':          { azar: 43, similar: 53, fora: 73 },
    'Falso Destino':      { azar: 50, similar: 100, fora: 100 }
  }
};
