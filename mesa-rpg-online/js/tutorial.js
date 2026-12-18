window.RPG = window.RPG || {};

window.RPG.tutorial = (function () {
  const STORAGE_KEY = 'rpg_onboarding_done';

  const ETAPAS = [
    {
      titulo: '🐉 Bem-vindo à Mesa RPG P2P',
      alvos: ['#side-sala'],
      preferencia: 'esquerda',
      corpoHtml: `
        <p>Sua mesa roda direto entre os participantes via <strong>P2P</strong>, sem precisar de servidor pago.</p>
        <ul>
          <li><strong>Mestre (Host):</strong> escolha seu nome e clique em <strong>🔗 Convite</strong> para copiar o ID da Sala (ou link de convite na web).</li>
          <li><strong>Jogador:</strong> cole o ID do Mestre no campo indicado e clique em <strong>Entrar</strong>.</li>
        </ul>
      `
    },
    {
      titulo: '🎙️ Voz, Áudio, Chat e Dados 3D',
      alvos: ['#side-voz', '#side-chat'],
      preferencia: 'esquerda',
      corpoHtml: `
        <p>A barra lateral reúne toda a comunicação da mesa em tempo real:</p>
        <ul>
          <li><strong>Canal de Voz P2P &amp; ⚙️ Áudio:</strong> clique em <strong>🎙️ Entrar</strong> para ligar a voz e em <strong>⚙️</strong> para escolher <strong>Voz Aberta ou Push-to-Talk</strong> (teclado ou mouse), microfone e fone/alto-falante.</li>
          <li><strong>Trilha Sonora:</strong> música sincronizada (YouTube ou áudio local) em faixa separada, com volume individual.</li>
          <li><strong>Chat &amp; Dados 3D sincronizados:</strong> role nos botões rápidos ou com <code>/r 2d20+5</code> (público) e <code>/gm 1d20</code> (secreto para o Mestre) vendo os dados 3D caírem sobre o mapa com resultado fiel.</li>
        </ul>
      `
    },
    {
      titulo: '🗺️ Tabuleiro VTT e Combate',
      alvos: ['#tab-vtt .toolbar'],
      preferencia: 'abaixo',
      corpoHtml: `
        <p>Conduza o combate tático com sincronização instantânea e ferramentas visuais:</p>
        <ul>
          <li>Escolha terrenos dark fantasy ou suba seus mapas em <strong>🗺️ Mapas</strong> e projete pistas em <strong>🖼️ Handout</strong>.</li>
          <li>Clique em um token para editar <strong>HP, retrato</strong> e aplicar <strong>✨ Condições Visuais</strong> (com ícones e resumo das regras no hover).</li>
          <li>Use a <strong>Barra de Ações de Combate</strong> na base (Atacar, Magia, Esquivar, Economia do Turno), a <strong>📏 Régua</strong>, a <strong>🔦 Névoa de Guerra</strong> e o botão <strong>🎲 3D</strong>.</li>
        </ul>
      `
    },
    {
      titulo: '📜 Ficha D&D 2024 e Compêndio',
      alvos: ['.tab-btn[data-tab="sheet"]', '.tab-btn[data-tab="compendium"]'],
      preferencia: 'abaixo',
      corpoHtml: `
        <p>Tudo o que os jogadores precisam para criar personagens e consultar regras offline:</p>
        <ul>
          <li><strong>📜 Ficha 2024:</strong> monte seu herói no <strong>Assistente de Ficha</strong>, gere uma <strong>🎲 Ficha Aleatória</strong>, faça rolagens clicáveis e salve/carregue com <strong>Exportar/Importar Ficha (.json)</strong>.</li>
          <li><strong>📚 Compêndio Offline:</strong> mais de <strong>340 magias</strong> em cartões ilustrados, <strong>440 habilidades de classe</strong>, Raças/Espécies e 16 Classes (oficiais + Homebrews).</li>
        </ul>
      `
    },
    {
      titulo: '🛡️ Escudo do Mestre',
      alvos: ['.tab-btn[data-tab="gm"]'],
      preferencia: 'abaixo',
      corpoHtml: `
        <p>Ferramentas exclusivas do Mestre para conduzir a campanha com agilidade:</p>
        <ul>
          <li><strong>Iniciativa &amp; Nível:</strong> controle a ordem de turnos (espelhada no topo do VTT) e libere ou reverta níveis com segurança.</li>
          <li><strong>🎭 Gerador de NPC &amp; Bestiário:</strong> crie NPCs instantâneos (com segredo privado do Mestre) ou invoque monstros do SRD 2024 direto no mapa.</li>
          <li><strong>💾 Backup (.json):</strong> exporte e restaure toda a campanha (mapas, tokens, condições, notas e NPCs salvos) em um arquivo.</li>
        </ul>
        <p style="color:var(--muted);margin:0;">Dica: clique no botão <strong>?</strong> no topo sempre que quiser rever este tutorial.</p>
      `
    }
  ];

  let aberto = false;
  let indiceAtual = 0;

  function jaConcluiu() {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function marcarConcluido() {
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch (e) {}
  }

  function obterRetanguloAlvo(seletores) {
    if (!Array.isArray(seletores) || !seletores.length) return null;
    let minL = Infinity;
    let minT = Infinity;
    let maxR = -Infinity;
    let maxB = -Infinity;
    let encontrou = false;

    seletores.forEach((sel) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 10 || r.height <= 10) return;
      minL = Math.min(minL, r.left);
      minT = Math.min(minT, r.top);
      maxR = Math.max(maxR, r.right);
      maxB = Math.max(maxB, r.bottom);
      encontrou = true;
    });

    if (!encontrou) return null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(4, minL - 6);
    const top = Math.max(4, minT - 6);
    const right = Math.min(vw - 4, maxR + 6);
    const bottom = Math.min(vh - 4, maxB + 6);
    const width = right - left;
    const height = bottom - top;
    if (width <= 16 || height <= 16) return null;
    return { left, top, right, bottom, width, height };
  }

  function centralizarCard(card, spotlight, backdrop) {
    if (spotlight) spotlight.classList.add('hidden');
    if (backdrop) backdrop.classList.remove('hidden');
    if (card) {
      card.classList.add('centralizado');
      card.style.top = '';
      card.style.left = '';
    }
  }

  function posicionar() {
    if (!aberto) return;
    const etapa = ETAPAS[indiceAtual];
    const card = document.getElementById('tutorial-card');
    const spotlight = document.getElementById('tutorial-spotlight');
    const backdrop = document.getElementById('tutorial-backdrop');
    if (!card || !spotlight || !backdrop) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = obterRetanguloAlvo(etapa.alvos);

    // Em janelas compactas ou quando a área alvo não está visível, mantém o card centralizado
    if (!rect || vw < 720 || vh < 520) {
      centralizarCard(card, spotlight, backdrop);
      return;
    }

    spotlight.style.left = `${Math.round(rect.left)}px`;
    spotlight.style.top = `${Math.round(rect.top)}px`;
    spotlight.style.width = `${Math.round(rect.width)}px`;
    spotlight.style.height = `${Math.round(rect.height)}px`;
    spotlight.classList.remove('hidden');
    backdrop.classList.add('hidden');

    card.classList.remove('centralizado');
    const cw = card.offsetWidth || 380;
    const ch = card.offsetHeight || 260;
    const gap = 14;
    const margem = 14;

    const clampX = (x) => Math.max(margem, Math.min(vw - cw - margem, x));
    const clampY = (y) => Math.max(margem, Math.min(vh - ch - margem, y));

    const candidatos = {
      esquerda: {
        cabe: rect.left - gap - cw >= margem,
        x: rect.left - gap - cw,
        y: clampY(rect.top + Math.min(40, Math.max(0, (rect.height - ch) / 2)))
      },
      direita: {
        cabe: rect.right + gap + cw <= vw - margem,
        x: rect.right + gap,
        y: clampY(rect.top)
      },
      abaixo: {
        cabe: rect.bottom + gap + ch <= vh - margem,
        x: clampX(rect.left),
        y: rect.bottom + gap
      },
      acima: {
        cabe: rect.top - gap - ch >= margem,
        x: clampX(rect.left),
        y: rect.top - gap - ch
      }
    };

    const ordem = [etapa.preferencia, 'abaixo', 'esquerda', 'acima', 'direita'];
    let escolhido = null;
    for (let i = 0; i < ordem.length; i++) {
      const c = candidatos[ordem[i]];
      if (c && c.cabe) {
        escolhido = c;
        break;
      }
    }

    if (!escolhido) {
      centralizarCard(card, spotlight, backdrop);
      return;
    }

    card.style.left = `${Math.round(escolhido.x)}px`;
    card.style.top = `${Math.round(escolhido.y)}px`;
  }

  function renderEtapa() {
    const etapa = ETAPAS[indiceAtual];
    const total = ETAPAS.length;
    const elProg = document.getElementById('tut-progresso');
    const elTit = document.getElementById('tut-titulo');
    const elCorpo = document.getElementById('tut-corpo');
    const elDots = document.getElementById('tut-dots');
    const btnAnt = document.getElementById('tut-anterior');
    const btnProx = document.getElementById('tut-proximo');

    if (elProg) elProg.textContent = `Etapa ${indiceAtual + 1} de ${total}`;
    if (elTit) elTit.textContent = etapa.titulo;
    if (elCorpo) elCorpo.innerHTML = etapa.corpoHtml;
    if (elDots) {
      elDots.innerHTML = ETAPAS.map((_, i) => `<span class="tut-dot${i === indiceAtual ? ' ativo' : ''}"></span>`).join('');
    }
    if (btnAnt) btnAnt.disabled = indiceAtual === 0;
    if (btnProx) {
      const ultima = indiceAtual === total - 1;
      btnProx.textContent = ultima ? 'Começar a jogar' : 'Próximo →';
      btnProx.className = ultima ? 'btn-amber' : 'btn-green';
    }

    // Posiciona de imediato (evita flash) e refina no próximo frame após layout
    posicionar();
    requestAnimationFrame(posicionar);
  }

  function abrir(etapaInicial = 0) {
    const overlay = document.getElementById('tutorial-overlay');
    if (!overlay) return;
    indiceAtual = Math.max(0, Math.min(ETAPAS.length - 1, Number(etapaInicial) || 0));
    aberto = true;
    overlay.classList.remove('hidden');
    renderEtapa();
  }

  function fechar() {
    const overlay = document.getElementById('tutorial-overlay');
    if (overlay) overlay.classList.add('hidden');
    aberto = false;
    marcarConcluido();
  }

  function proximo() {
    if (indiceAtual >= ETAPAS.length - 1) {
      fechar();
      return;
    }
    indiceAtual++;
    renderEtapa();
  }

  function anterior() {
    if (indiceAtual <= 0) return;
    indiceAtual--;
    renderEtapa();
  }

  function fecharSemMarcar() {
    const overlay = document.getElementById('tutorial-overlay');
    if (overlay) overlay.classList.add('hidden');
    aberto = false;
  }

  function abrirSePrimeiraVezNoRpg() {
    if (document.body.classList.contains('mode-discord')) return;
    if (RPG.launcher && RPG.launcher.estaAberto && RPG.launcher.estaAberto()) return;
    if (!jaConcluiu()) {
      abrir(0);
    }
  }

  function init() {
    const btnAjuda = document.getElementById('btn-ajuda-tutorial');
    const btnPular = document.getElementById('tut-pular');
    const btnAnt = document.getElementById('tut-anterior');
    const btnProx = document.getElementById('tut-proximo');

    if (btnAjuda) btnAjuda.onclick = () => abrir(0);
    if (btnPular) btnPular.onclick = fechar;
    if (btnAnt) btnAnt.onclick = anterior;
    if (btnProx) btnProx.onclick = proximo;

    window.addEventListener('keydown', (e) => {
      if (!aberto) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        fechar();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (indiceAtual < ETAPAS.length - 1) proximo();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        anterior();
      }
    });

    window.addEventListener('resize', () => {
      if (aberto) posicionar();
    });
  }

  return { init, abrir, fechar, fecharSemMarcar, abrirSePrimeiraVezNoRpg, proximo, anterior };
})();
