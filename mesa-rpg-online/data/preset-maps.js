window.RPG = window.RPG || {};
window.RPG.DATA = window.RPG.DATA || {};

window.RPG.DATA.PRESET_MAPS = [
  {
    id: 'bg3_floresta',
    nome: 'Floresta Esmeralda',
    subtitulo: 'Bosque dos Druidas • Clareira, riacho e árvores antigas',
    corTema: '#15803d',
    seed: 104729
  },
  {
    id: 'bg3_dungeon',
    nome: 'Dungeon de Pedra',
    subtitulo: 'Ruínas Sombrias / Templo de Shar • Lajes, pilares e tochas',
    corTema: '#6d28d9',
    seed: 224737
  },
  {
    id: 'bg3_esgoto',
    nome: 'Esgoto Subterrâneo',
    subtitulo: 'Esgotos de Baldur\'s Gate • Canais turvos, passarelas e grades',
    corTema: '#0f766e',
    seed: 350377
  },
  {
    id: 'bg3_acampamento',
    nome: 'Acampamento na Estrada',
    subtitulo: 'Descanso Longo • Fogueira central, tendas e vegetação noturna',
    corTema: '#d97706',
    seed: 479909
  },
  {
    id: 'bg3_terras_amaldicoadas',
    nome: 'Terras Amaldiçoadas',
    subtitulo: 'Ato 2 • Solo acinzentado, árvores retorcidas, ruínas e névoa',
    corTema: '#475569',
    seed: 611953
  }
];

window.RPG.presetMaps = (function () {
  const MAP_W = 1800; // 30 quadrados (GRID = 60)
  const MAP_H = 1200; // 20 quadrados (GRID = 60)
  const cacheCanvas = new Map();
  const cacheThumbs = new Map();

  // PRNG determinístico (Mulberry32) para garantir mapa 100% idêntico entre Mestre e Jogadores
  function criarRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function faixa(rng, min, max) {
    return min + rng() * (max - min);
  }

  // Gera padrão procedural repetível de ruído orgânico para quebrar superfícies lisas
  function aplicarTexturaRuido(ctx, w, h, seed, pontos, corClara, corEscura, tamanhoMax = 3) {
    const rng = criarRng(seed);
    const tile = document.createElement('canvas');
    tile.width = 160;
    tile.height = 160;
    const tctx = tile.getContext('2d');

    for (let i = 0; i < pontos; i++) {
      const x = rng() * 160;
      const y = rng() * 160;
      const r = faixa(rng, 0.8, tamanhoMax);
      tctx.fillStyle = rng() > 0.5 ? corClara : corEscura;
      tctx.beginPath();
      tctx.arc(x, y, r, 0, Math.PI * 2);
      tctx.fill();
    }

    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function desenharManchasOrganicas(ctx, w, h, rng, qtd, minR, maxR, cores) {
    for (let i = 0; i < qtd; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const rx = faixa(rng, minR, maxR);
      const ry = rx * faixa(rng, 0.55, 1.35);
      const rot = rng() * Math.PI;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      const g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      const cor = cores[Math.floor(rng() * cores.length)];
      g.addColorStop(0, cor);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function desenharRocha(ctx, x, y, r, corBase, corLuz, rng, musgo = false) {
    const lados = 7 + Math.floor(rng() * 4);
    const pts = [];
    for (let i = 0; i < lados; i++) {
      const ang = (i / lados) * Math.PI * 2 + faixa(rng, -0.18, 0.18);
      const rr = r * faixa(rng, 0.72, 1.08);
      pts.push({ x: x + Math.cos(ang) * rr, y: y + Math.sin(ang) * rr });
    }

    // Sombra projetada
    ctx.save();
    ctx.translate(r * 0.22, r * 0.26);
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fill();
    ctx.restore();

    // Corpo da pedra
    const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r * 1.1);
    grad.addColorStop(0, corLuz);
    grad.addColorStop(1, corBase);
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Musgo opcional
    if (musgo && rng() > 0.35) {
      ctx.fillStyle = 'rgba(54, 110, 52, 0.45)';
      ctx.beginPath();
      ctx.arc(x - r * 0.25, y - r * 0.15, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function desenharArvoreFrondosa(ctx, x, y, r, rng, paleta) {
    // Sombra projetada no solo
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.26, y + r * 0.3, r * 1.05, r * 0.92, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Camadas de copa (base escura -> corpo -> folhas iluminadas)
    const camadas = [
      { qtd: 7, dist: 0.42, rad: 0.56, cor: paleta[0] },
      { qtd: 6, dist: 0.34, rad: 0.48, cor: paleta[1] },
      { qtd: 5, dist: 0.22, rad: 0.36, cor: paleta[2] }
    ];

    camadas.forEach((cam, ci) => {
      for (let i = 0; i < cam.qtd; i++) {
        const ang = (i / cam.qtd) * Math.PI * 2 + ci * 0.6 + faixa(rng, -0.25, 0.25);
        const cx = x + Math.cos(ang) * r * cam.dist - ci * 3;
        const cy = y + Math.sin(ang) * r * cam.dist - ci * 3;
        const cr = r * cam.rad * faixa(rng, 0.82, 1.15);
        ctx.fillStyle = cam.cor;
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Destaque central sutil
    ctx.fillStyle = paleta[3] || 'rgba(134, 239, 172, 0.16)';
    ctx.beginPath();
    ctx.arc(x - r * 0.18, y - r * 0.18, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  function desenharArvoreRetorcida(ctx, x, y, r, rng) {
    // Sombra alongada
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.32, y + r * 0.35, r * 0.9, r * 0.6, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Raízes e galhos retorcidos vistos de cima
    const galhos = 5 + Math.floor(rng() * 3);
    for (let i = 0; i < galhos; i++) {
      const ang = (i / galhos) * Math.PI * 2 + faixa(rng, -0.3, 0.3);
      const comp = r * faixa(rng, 0.7, 1.25);
      const midX = x + Math.cos(ang + 0.25) * comp * 0.55;
      const midY = y + Math.sin(ang + 0.25) * comp * 0.55;
      const fimX = x + Math.cos(ang) * comp;
      const fimY = y + Math.sin(ang) * comp;

      ctx.strokeStyle = '#1f2126';
      ctx.lineWidth = faixa(rng, 6, 10);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(midX, midY, fimX, fimY);
      ctx.stroke();

      ctx.strokeStyle = '#3b3e47';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 1, y - 1);
      ctx.quadraticCurveTo(midX - 1, midY - 1, fimX, fimY);
      ctx.stroke();

      // Subgalho retorcido
      const subAng = ang + (rng() > 0.5 ? 0.65 : -0.65);
      ctx.strokeStyle = '#272930';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.lineTo(midX + Math.cos(subAng) * comp * 0.45, midY + Math.sin(subAng) * comp * 0.45);
      ctx.stroke();
    }

    // Tronco central nodoso
    ctx.fillStyle = '#191b1f';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#474b54';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function desenharLuz(ctx, x, y, raio, corNucleo, corMeio, corExterna) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(x, y, 2, x, y, raio);
    g.addColorStop(0, corNucleo);
    g.addColorStop(0.35, corMeio);
    g.addColorStop(1, corExterna || 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, raio, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function desenharPilar(ctx, x, y, r) {
    // Sombra projetada
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.42, y + r * 0.45, r * 1.15, r * 1.05, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Base quadrada
    ctx.fillStyle = '#25242c';
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.strokeStyle = '#111016';
    ctx.lineWidth = 3;
    ctx.strokeRect(x - r, y - r, r * 2, r * 2);

    // Coluna circular interna com gradiente de relevo
    const g = ctx.createRadialGradient(x - r * 0.28, y - r * 0.28, r * 0.1, x, y, r * 0.9);
    g.addColorStop(0, '#5a586b');
    g.addColorStop(0.7, '#343240');
    g.addColorStop(1, '#1d1c24');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function desenharVinheta(ctx, w, h, intensidade = 0.55, cor = '0,0,0') {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, `rgba(${cor}, 0)`);
    g.addColorStop(1, `rgba(${cor}, ${intensidade})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // ===== 1. FLORESTA ESMERALDA (Bosque dos Druidas / Ato 1) =====
  function renderFlorestaEsmeralda(ctx, w, h, seed) {
    const rng = criarRng(seed);

    // Base de grama/musgo dark fantasy
    ctx.fillStyle = '#1e3222';
    ctx.fillRect(0, 0, w, h);
    desenharManchasOrganicas(ctx, w, h, rng, 55, 70, 220, [
      'rgba(40, 74, 42, 0.55)',
      'rgba(24, 48, 30, 0.65)',
      'rgba(62, 92, 46, 0.35)',
      'rgba(48, 56, 32, 0.35)'
    ]);
    aplicarTexturaRuido(ctx, w, h, seed + 11, 1400, 'rgba(120, 175, 95, 0.09)', 'rgba(8, 18, 10, 0.16)', 2.4);

    // Trilha de terra batida cruzando a clareira
    const desenharCaminho = (largura, cor) => {
      ctx.strokeStyle = cor;
      ctx.lineWidth = largura;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-40, 760);
      ctx.bezierCurveTo(380, 740, 560, 560, 880, 590);
      ctx.bezierCurveTo(1180, 620, 1440, 450, 1840, 420);
      ctx.stroke();
    };
    desenharCaminho(165, 'rgba(72, 56, 38, 0.55)');
    desenharCaminho(125, '#594530');
    desenharCaminho(86, '#6a533a');
    aplicarTexturaRuido(ctx, w, h, seed + 22, 650, 'rgba(180, 150, 110, 0.08)', 'rgba(20, 15, 10, 0.12)', 2.2);

    // Riacho serpenteando pelo bosque
    const traçarRiacho = () => {
      ctx.beginPath();
      ctx.moveTo(420, -40);
      ctx.bezierCurveTo(470, 260, 620, 320, 610, 580);
      ctx.bezierCurveTo(600, 820, 880, 920, 1140, 1240);
    };
    ctx.lineCap = 'round';
    traçarRiacho(); ctx.strokeStyle = '#3d3629'; ctx.lineWidth = 152; ctx.stroke(); // margem lama/cascalho
    traçarRiacho(); ctx.strokeStyle = '#1b4752'; ctx.lineWidth = 122; ctx.stroke(); // água rasa
    traçarRiacho(); ctx.strokeStyle = '#123440'; ctx.lineWidth = 86; ctx.stroke();  // canal fundo
    traçarRiacho(); ctx.strokeStyle = 'rgba(130, 215, 225, 0.22)'; ctx.lineWidth = 22; ctx.stroke(); // reflexo

    // Ondulações sutis na água
    ctx.strokeStyle = 'rgba(190, 240, 245, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const rx = faixa(rng, 450, 960);
      const ry = faixa(rng, 80, 1120);
      ctx.beginPath();
      ctx.arc(rx, ry, faixa(rng, 8, 22), 0.2, 1.4);
      ctx.stroke();
    }

    // Ponte rústica de madeira sobre o riacho no cruzamento com a trilha
    ctx.save();
    ctx.translate(612, 632);
    ctx.rotate(-0.18);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-82, -52, 168, 114);
    for (let i = -78; i < 78; i += 16) {
      ctx.fillStyle = i % 32 === 0 ? '#5b3f28' : '#4e3521';
      ctx.fillRect(i, -54, 14, 108);
      ctx.strokeStyle = '#2a1b10';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(i, -54, 14, 108);
    }
    ctx.fillStyle = '#3a2515';
    ctx.fillRect(-82, -58, 164, 10);
    ctx.fillRect(-82, 48, 164, 10);
    ctx.restore();

    // Círculo de pedras druídicas na clareira leste
    const cx = 1140, cy = 560;
    ctx.strokeStyle = 'rgba(110, 180, 130, 0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 125, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      desenharRocha(ctx, cx + Math.cos(ang) * 135, cy + Math.sin(ang) * 135, faixa(rng, 18, 28), '#434c48', '#7a8780', rng, true);
    }
    desenharLuz(ctx, cx, cy, 140, 'rgba(74, 222, 128, 0.22)', 'rgba(34, 197, 94, 0.08)');

    // Rochas e pedregulhos ao longo do bosque e do riacho
    for (let i = 0; i < 24; i++) {
      desenharRocha(ctx, faixa(rng, 80, w - 80), faixa(rng, 80, h - 80), faixa(rng, 14, 34), '#3d4540', '#6f7b74', rng, true);
    }

    // Árvores antigas emoldurando a clareira central (deixando área tática livre)
    const paletaFloresta = ['#132919', '#1f4226', '#2c5b31', 'rgba(163, 230, 135, 0.16)'];
    const posArvores = [
      [110, 130, 82], [270, 110, 74], [150, 310, 76], [85, 510, 70], [210, 980, 84], [410, 1070, 78],
      [740, 120, 76], [960, 105, 86], [1220, 135, 80], [1480, 125, 88], [1690, 190, 82],
      [1680, 710, 84], [1580, 940, 90], [1390, 1090, 82], [860, 1090, 72], [105, 1080, 76],
      [330, 440, 58], [1430, 770, 62], [840, 290, 56]
    ];
    posArvores.forEach(([ax, ay, ar]) => desenharArvoreFrondosa(ctx, ax, ay, ar, rng, paletaFloresta));

    desenharVinheta(ctx, w, h, 0.48, '8, 16, 10');
  }

  // ===== 2. DUNGEON DE PEDRA (Ruínas Sombrias / Templo de Shar) =====
  function renderDungeonPedra(ctx, w, h, seed) {
    const rng = criarRng(seed);

    // Fundo escuro de argamassa
    ctx.fillStyle = '#131218';
    ctx.fillRect(0, 0, w, h);

    // Lajes irregulares em cantaria
    const tileH = 60;
    for (let y = 60; y < h - 60; y += tileH) {
      let x = 60;
      const offset = ((y / tileH) % 2) * 28;
      x -= offset;
      while (x < w - 60) {
        const lw = [60, 90, 120][Math.floor(rng() * 3)];
        const tom = Math.floor(faixa(rng, 28, 46));
        const roxo = Math.floor(faixa(rng, 32, 54));
        ctx.fillStyle = `rgb(${tom}, ${tom - 1}, ${roxo})`;
        ctx.fillRect(x + 2, y + 2, lw - 4, tileH - 4);

        // Chanfro sutil superior
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 2.5, y + 2.5, lw - 5, tileH - 5);

        // Rachaduras aleatórias em algumas lajes
        if (rng() > 0.82) {
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x + faixa(rng, 8, lw - 8), y + 4);
          ctx.lineTo(x + faixa(rng, 10, lw - 10), y + tileH * 0.5);
          ctx.lineTo(x + faixa(rng, 8, lw - 8), y + tileH - 4);
          ctx.stroke();
        }
        x += lw;
      }
    }

    aplicarTexturaRuido(ctx, w, h, seed + 33, 1500, 'rgba(180, 175, 210, 0.06)', 'rgba(0, 0, 0, 0.2)', 2.4);

    // Círculo ritual estilo Templo de Shar no centro
    const cx = w / 2, cy = h / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(18, 12, 30, 0.72)';
    ctx.beginPath();
    ctx.arc(cx, cy, 175, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 165, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.stroke();
    // Disco escuro central (símbolo de Shar)
    ctx.fillStyle = '#09080f';
    ctx.beginPath();
    ctx.arc(cx, cy, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // Paredes grossas de pedra ao redor e divisórias de alcoves (com portas abertas)
    const desenharParede = (x, y, pw, ph) => {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x + 12, y + 12, pw, ph);
      ctx.fillStyle = '#1e1c26';
      ctx.fillRect(x, y, pw, ph);
      ctx.strokeStyle = '#3b374c';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, pw - 3, ph - 3);
      ctx.strokeStyle = '#0b0a0f';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 8, y + 8, Math.max(2, pw - 16), Math.max(2, ph - 16));
    };

    // Bordas externas com entradas norte/sul/leste/oeste
    desenharParede(0, 0, 780, 72);
    desenharParede(1020, 0, 780, 72);
    desenharParede(0, h - 72, 780, 72);
    desenharParede(1020, h - 72, 780, 72);
    desenharParede(0, 72, 72, 408);
    desenharParede(0, 720, 72, 408);
    desenharParede(w - 72, 72, 72, 408);
    desenharParede(w - 72, 720, 72, 408);

    // Muros internos parciais criando cobertura tática
    desenharParede(360, 240, 180, 48);
    desenharParede(360, h - 288, 180, 48);
    desenharParede(w - 540, 240, 180, 48);
    desenharParede(w - 540, h - 288, 180, 48);

    // Pilares simétricos
    const pilares = [
      [540, 420], [540, 780],
      [900, 240], [900, 960],
      [1260, 420], [1260, 780]
    ];
    pilares.forEach(([px, py]) => desenharPilar(ctx, px, py, 34));

    // Escurecimento dramático das sombras da masmorra
    desenharVinheta(ctx, w, h, 0.72, '5, 4, 10');

    // Braseiros e tochas com brilho quente alaranjado
    const tochas = [
      [750, 92], [1050, 92], [750, h - 92], [1050, h - 92],
      [540, 420], [540, 780], [1260, 420], [1260, 780],
      [100, 450], [100, 750], [w - 100, 450], [w - 100, 750]
    ];
    tochas.forEach(([tx, ty]) => {
      desenharLuz(ctx, tx, ty, 195, 'rgba(255, 190, 90, 0.42)', 'rgba(234, 88, 12, 0.18)');
      ctx.fillStyle = '#292524';
      ctx.beginPath();
      ctx.arc(tx, ty, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(tx, ty, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(tx, ty, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // ===== 3. ESGOTO SUBTERRÂNEO (Esgotos de Baldur's Gate) =====
  function renderEsgoto(ctx, w, h, seed) {
    const rng = criarRng(seed);

    // Base das passarelas de pedra úmida
    ctx.fillStyle = '#252b2a';
    ctx.fillRect(0, 0, w, h);

    // Lajes de pedra úmida com manchas de limo
    for (let y = 0; y < h; y += 60) {
      for (let x = 0; x < w; x += 60) {
        const g = Math.floor(faixa(rng, 36, 52));
        ctx.fillStyle = `rgb(${g - 4}, ${g + 2}, ${g})`;
        ctx.fillRect(x + 1.5, y + 1.5, 57, 57);
      }
    }
    desenharManchasOrganicas(ctx, w, h, rng, 42, 45, 140, [
      'rgba(32, 68, 44, 0.38)',
      'rgba(15, 25, 24, 0.5)',
      'rgba(70, 96, 58, 0.22)'
    ]);
    aplicarTexturaRuido(ctx, w, h, seed + 44, 1500, 'rgba(150, 190, 170, 0.06)', 'rgba(0, 0, 0, 0.2)', 2.2);

    // Canais de água esverdeada/turva (canal horizontal principal + canal vertical central)
    const desenharCanal = (x, y, cw, ch) => {
      // Borda rebaixada de pedra
      ctx.fillStyle = '#141918';
      ctx.fillRect(x - 10, y - 10, cw + 20, ch + 20);
      // Água turva esverdeada
      const grad = ctx.createLinearGradient(x, y, x + (cw < ch ? cw : 0), y + (ch < cw ? ch : 0));
      grad.addColorStop(0, '#132a24');
      grad.addColorStop(0.5, '#1f4435');
      grad.addColorStop(1, '#122620');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cw, ch);
    };

    desenharCanal(0, 480, w, 240);      // Canal principal Leste-Oeste
    desenharCanal(780, 0, 240, h);      // Canal perpendicular Norte-Sul

    // Limo, espuma e correnteza na água turva
    desenharManchasOrganicas(ctx, w, 240, rng, 28, 25, 80, ['rgba(101, 163, 78, 0.25)', 'rgba(20, 45, 32, 0.4)']);
    ctx.save();
    ctx.strokeStyle = 'rgba(163, 230, 135, 0.18)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 36; i++) {
      const lx = faixa(rng, 20, w - 100);
      const ly = faixa(rng, 495, 705);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + faixa(rng, 35, 95), ly + faixa(rng, -4, 4));
      ctx.stroke();
    }
    for (let i = 0; i < 24; i++) {
      const lx = faixa(rng, 795, 1005);
      const ly = faixa(rng, 20, h - 100);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + faixa(rng, -4, 4), ly + faixa(rng, 35, 90));
      ctx.stroke();
    }
    ctx.restore();

    // Passarelas/Pontes de pedra e tábuas cruzando os canais
    const desenharPonte = (x, y, pw, ph, vertical) => {
      ctx.fillStyle = 'rgba(0,0,0,0.52)';
      ctx.fillRect(x + 8, y + 8, pw, ph);
      ctx.fillStyle = '#3c4240';
      ctx.fillRect(x, y, pw, ph);
      ctx.strokeStyle = '#1b201f';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, pw, ph);
      // Tábuas / lajes transversais
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      if (vertical) {
        for (let py = y + 20; py < y + ph; py += 20) {
          ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x + pw, py); ctx.stroke();
        }
      } else {
        for (let px = x + 20; px < x + pw; px += 20) {
          ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + ph); ctx.stroke();
        }
      }
    };
    desenharPonte(300, 465, 120, 270, true);
    desenharPonte(1380, 465, 120, 270, true);
    desenharPonte(765, 180, 270, 120, false);
    desenharPonte(765, 900, 270, 120, false);

    // Paredes de tijolo úmido nas bordas
    ctx.fillStyle = '#181d1c';
    ctx.fillRect(0, 0, 760, 56);
    ctx.fillRect(1040, 0, 760, 56);
    ctx.fillRect(0, h - 56, 760, 56);
    ctx.fillRect(1040, h - 56, 760, 56);

    // Grades metálicas enferrujadas sobre ralos nas passarelas
    const grades = [[180, 240], [540, 960], [1260, 240], [1620, 960]];
    grades.forEach(([gx, gy]) => {
      ctx.fillStyle = '#0d1110';
      ctx.fillRect(gx - 36, gy - 36, 72, 72);
      ctx.strokeStyle = '#6b4c3b';
      ctx.lineWidth = 4;
      ctx.strokeRect(gx - 36, gy - 36, 72, 72);
      for (let i = -24; i <= 24; i += 12) {
        ctx.beginPath(); ctx.moveTo(gx + i, gy - 36); ctx.lineTo(gx + i, gy + 36); ctx.stroke();
      }
    });

    // Tubulações de ferro saindo das paredes
    const tubos = [[240, 48, true], [1500, 48, true], [240, h - 48, false], [1500, h - 48, false]];
    tubos.forEach(([tx, ty, topo]) => {
      ctx.fillStyle = '#3f3b39';
      ctx.fillRect(tx - 24, topo ? 0 : ty - 38, 48, 84);
      ctx.strokeStyle = '#1b1817';
      ctx.lineWidth = 3;
      ctx.strokeRect(tx - 24, topo ? 0 : ty - 38, 48, 84);
      ctx.fillStyle = '#5c4d44';
      ctx.fillRect(tx - 28, topo ? 64 : ty - 42, 56, 12);
    });

    // Iluminação úmida de lampiões ao longo das passarelas
    desenharVinheta(ctx, w, h, 0.65, '5, 10, 9');
    [[360, 450], [1440, 750], [750, 240], [1050, 960]].forEach(([lx, ly]) => {
      desenharLuz(ctx, lx, ly, 210, 'rgba(163, 230, 150, 0.34)', 'rgba(52, 211, 153, 0.12)');
      ctx.fillStyle = '#d9f99d';
      ctx.beginPath();
      ctx.arc(lx, ly, 5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // ===== 4. ACAMPAMENTO NA ESTRADA =====
  function renderAcampamento(ctx, w, h, seed) {
    const rng = criarRng(seed);

    // Grama noturna ao redor
    ctx.fillStyle = '#18241b';
    ctx.fillRect(0, 0, w, h);
    desenharManchasOrganicas(ctx, w, h, rng, 50, 60, 200, [
      'rgba(32, 50, 34, 0.55)',
      'rgba(18, 28, 22, 0.6)',
      'rgba(52, 46, 30, 0.35)'
    ]);

    // Estrada de terra batida passando ao sul
    ctx.strokeStyle = '#4a3a28';
    ctx.lineWidth = 148;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-40, 960);
    ctx.bezierCurveTo(500, 900, 1250, 1020, 1840, 920);
    ctx.stroke();
    ctx.strokeStyle = '#5d4a34';
    ctx.lineWidth = 96;
    ctx.stroke();

    // Clareira de terra batida no centro do acampamento
    const cx = 900, cy = 540;
    const gradTerra = ctx.createRadialGradient(cx, cy, 40, cx, cy, 380);
    gradTerra.addColorStop(0, '#624b34');
    gradTerra.addColorStop(0.65, '#4b3a29');
    gradTerra.addColorStop(1, 'rgba(42, 34, 24, 0)');
    ctx.fillStyle = gradTerra;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 410, 310, 0, 0, Math.PI * 2);
    ctx.fill();

    aplicarTexturaRuido(ctx, w, h, seed + 55, 1500, 'rgba(195, 165, 120, 0.08)', 'rgba(8, 10, 14, 0.16)', 2.3);

    // Tendas vistas de cima (com cumeeira e dobras de lona)
    const desenharTenda = (x, y, ang, cor1, cor2) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-62, -40, 134, 92);
      ctx.fillStyle = cor1;
      ctx.fillRect(-66, -46, 132, 46);
      ctx.fillStyle = cor2;
      ctx.fillRect(-66, 0, 132, 46);
      ctx.strokeStyle = '#1f1914';
      ctx.lineWidth = 3;
      ctx.strokeRect(-66, -46, 132, 92);
      // Cumeeira central
      ctx.strokeStyle = '#d6c3a5';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-68, 0); ctx.lineTo(68, 0); ctx.stroke();
      ctx.restore();
    };

    desenharTenda(620, 360, 0.45, '#7c3f2c', '#5e2e20');
    desenharTenda(1160, 350, -0.5, '#3b526b', '#2b3d52');
    desenharTenda(590, 690, -0.35, '#6b5e3b', '#52472b');
    desenharTenda(1210, 680, 0.4, '#5a3a5c', '#422944');

    // Toras usadas como bancos ao redor da fogueira
    const desenharTora = (x, y, ang) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-46, -10, 96, 26);
      ctx.fillStyle = '#5c3c24';
      ctx.beginPath();
      ctx.roundRect(-48, -12, 96, 24, 8);
      ctx.fill();
      ctx.strokeStyle = '#2d1c10';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    };
    desenharTora(cx, cy - 118, 0.05);
    desenharTora(cx - 122, cy + 16, 1.48);
    desenharTora(cx + 124, cy + 12, -1.52);

    // Fogueira central com círculo de pedras e lenha
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      desenharRocha(ctx, cx + Math.cos(ang) * 34, cy + Math.sin(ang) * 34, 10, '#44403c', '#78716c', rng, false);
    }
    ctx.strokeStyle = '#3b2414';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(cx - 22, cy - 14); ctx.lineTo(cx + 22, cy + 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 22, cy - 14); ctx.lineTo(cx - 22, cy + 14); ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.arc(cx - 2, cy - 2, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();

    // Vegetação noturna emoldurando o acampamento
    const paletaNoite = ['#0e1a13', '#162a1d', '#203b28', 'rgba(134, 239, 172, 0.08)'];
    const arvores = [
      [110, 120, 86], [300, 110, 78], [520, 95, 72], [1340, 105, 80], [1560, 130, 88], [1700, 310, 82],
      [130, 360, 80], [95, 620, 78], [1680, 620, 82], [170, 1100, 76], [1610, 1100, 82], [900, 1110, 68]
    ];
    arvores.forEach(([ax, ay, ar]) => desenharArvoreFrondosa(ctx, ax, ay, ar, rng, paletaNoite));

    // Penumbra azulada noturna + grande clarão quente da fogueira
    desenharVinheta(ctx, w, h, 0.78, '6, 10, 22');
    desenharLuz(ctx, cx, cy, 420, 'rgba(255, 200, 100, 0.5)', 'rgba(234, 88, 12, 0.24)');
  }

  // ===== 5. TERRAS AMALDIÇOADAS (Ato 2 — Maldição das Sombras) =====
  function renderTerrasAmaldicoadas(ctx, w, h, seed) {
    const rng = criarRng(seed);

    // Solo acinzentado e morto
    ctx.fillStyle = '#24262b';
    ctx.fillRect(0, 0, w, h);
    desenharManchasOrganicas(ctx, w, h, rng, 65, 60, 220, [
      'rgba(58, 62, 70, 0.45)',
      'rgba(18, 20, 24, 0.65)',
      'rgba(46, 56, 54, 0.35)',
      'rgba(74, 72, 68, 0.25)'
    ]);
    aplicarTexturaRuido(ctx, w, h, seed + 66, 1700, 'rgba(200, 205, 215, 0.08)', 'rgba(0, 0, 0, 0.24)', 2.5);

    // Estrada antiga de pedras quebradas
    ctx.strokeStyle = 'rgba(65, 68, 76, 0.55)';
    ctx.lineWidth = 110;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-30, 650);
    ctx.bezierCurveTo(460, 610, 980, 520, 1830, 580);
    ctx.stroke();

    // Fendas sombrias no solo
    ctx.strokeStyle = '#0d0e12';
    ctx.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      let fx = faixa(rng, 140, w - 140);
      let fy = faixa(rng, 140, h - 140);
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      for (let s = 0; s < 4; s++) {
        fx += faixa(rng, -45, 45);
        fy += faixa(rng, -35, 35);
        ctx.lineTo(fx, fy);
      }
      ctx.stroke();
    }

    // Ruínas quebradas de pedra antiga
    const desenharRuina = (x, y, rw, rh) => {
      ctx.fillStyle = 'rgba(0,0,0,0.58)';
      ctx.fillRect(x + 10, y + 10, rw, rh);
      ctx.fillStyle = '#383a42';
      ctx.fillRect(x, y, rw, rh);
      ctx.strokeStyle = '#18191d';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, rw, rh);
    };
    desenharRuina(460, 260, 220, 36);
    desenharRuina(460, 260, 36, 170);
    desenharRuina(1120, 740, 240, 36);
    desenharRuina(1324, 590, 36, 186);
    desenharRuina(840, 210, 160, 32);

    // Escombros e rochas acinzentadas
    for (let i = 0; i < 28; i++) {
      desenharRocha(ctx, faixa(rng, 90, w - 90), faixa(rng, 90, h - 90), faixa(rng, 12, 30), '#2d3038', '#5c606b', rng, false);
    }

    // Árvores mortas com galhos retorcidos
    const mortas = [
      [180, 190, 88], [320, 890, 82], [190, 560, 74], [760, 960, 84],
      [1540, 240, 92], [1620, 840, 86], [1180, 240, 76], [640, 160, 68], [1460, 510, 72]
    ];
    mortas.forEach(([ax, ay, ar]) => desenharArvoreRetorcida(ctx, ax, ay, ar, rng));

    // Névoa sombria sutil flutuando sobre o terreno
    desenharManchasOrganicas(ctx, w, h, rng, 26, 120, 280, [
      'rgba(148, 163, 184, 0.11)',
      'rgba(100, 120, 118, 0.12)',
      'rgba(15, 23, 28, 0.25)'
    ]);

    desenharVinheta(ctx, w, h, 0.74, '6, 8, 12');

    // Lampião solitário de luz pálida na encruzilhada
    desenharLuz(ctx, 880, 560, 220, 'rgba(226, 232, 240, 0.34)', 'rgba(148, 163, 184, 0.12)');
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(880, 560, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  const RENDERIZADORES = {
    bg3_floresta: renderFlorestaEsmeralda,
    bg3_dungeon: renderDungeonPedra,
    bg3_esgoto: renderEsgoto,
    bg3_acampamento: renderAcampamento,
    bg3_terras_amaldicoadas: renderTerrasAmaldicoadas
  };

  function obterPreset(presetId) {
    return window.RPG.DATA.PRESET_MAPS.find((m) => m.id === presetId) || null;
  }

  function renderizarCanvas(presetId) {
    const meta = obterPreset(presetId);
    const fn = RENDERIZADORES[presetId];
    if (!meta || !fn) return null;

    if (cacheCanvas.has(presetId)) return cacheCanvas.get(presetId);

    const c = document.createElement('canvas');
    c.width = MAP_W;
    c.height = MAP_H;
    const ctx = c.getContext('2d');
    fn(ctx, MAP_W, MAP_H, meta.seed);
    cacheCanvas.set(presetId, c);
    return c;
  }

  function renderizarMiniatura(presetId) {
    if (cacheThumbs.has(presetId)) return cacheThumbs.get(presetId);
    const meta = obterPreset(presetId);
    const fn = RENDERIZADORES[presetId];
    if (!meta || !fn) return '';

    const tw = 300;
    const th = 200;
    const tc = document.createElement('canvas');
    tc.width = tw;
    tc.height = th;
    const tctx = tc.getContext('2d');
    if (cacheCanvas.has(presetId)) {
      tctx.drawImage(cacheCanvas.get(presetId), 0, 0, tw, th);
    } else {
      tctx.save();
      tctx.scale(tw / MAP_W, th / MAP_H);
      fn(tctx, MAP_W, MAP_H, meta.seed);
      tctx.restore();
    }
    let url = tc.toDataURL('image/webp', 0.8);
    if (!url || !url.startsWith('data:image/webp')) {
      url = tc.toDataURL('image/jpeg', 0.8);
    }
    cacheThumbs.set(presetId, url);
    return url;
  }

  return {
    obterPreset,
    renderizarCanvas,
    renderizarMiniatura,
    MAP_W,
    MAP_H
  };
})();
