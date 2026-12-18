(function () {
  // 1. Carrega dados salvos (Ficha 2024, Caderno e Magias customizadas)
  RPG.loadLocal();

  // 2. Navegação de Abas
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
      if (RPG.conditions) RPG.conditions.esconderTooltip();

      if (btn.dataset.tab === 'vtt') {
        RPG.vtt.redimensionar();
        if (RPG.initiative) RPG.initiative.renderBarraVTT();
        if (RPG.combatBar) RPG.combatBar.render();
      }
      if (btn.dataset.tab === 'sheet') RPG.sheet.render();
      if (btn.dataset.tab === 'compendium') RPG.compendium.renderCompendium();
      if (btn.dataset.tab === 'gm') RPG.compendium.renderGM();
    });
  });

  // 3. Eventos da Barra Lateral (Conexão + Voz)
  document.getElementById('btn-copiar-link').onclick = () => RPG.net.copiarConvite();
  document.getElementById('btn-conectar').onclick = () => {
    const id = document.getElementById('id-destino').value.trim();
    RPG.net.conectarEm(id);
  };
  document.getElementById('btn-sair-sala').onclick = () => RPG.net.sairDaSala();
  document.getElementById('nome').onchange = () => RPG.net.atualizarMeuStatus();
  document.getElementById('btn-voz').onclick = () => RPG.net.alternarVoz();
  document.getElementById('btn-mutar').onclick = () => RPG.net.alternarMute();

  // 4. Chat e Comandos (/r e /gm)
  const elTexto = document.getElementById('texto-msg');
  function enviarChat() {
    const txt = elTexto.value.trim();
    if (!txt) return;
    elTexto.value = '';

    if (/^\/(r|rolar)\s+/i.test(txt)) {
      const expr = txt.replace(/^\/(r|rolar)\s+/i, '');
      if (!RPG.enviarRolagem('', expr, false)) RPG.logSistema('Formato inválido. Exemplo: /r 2d20+5');
      return;
    }
    if (/^\/gm\s+/i.test(txt)) {
      const expr = txt.replace(/^\/gm\s+/i, '');
      if (!RPG.enviarRolagem('Segredo', expr, true)) RPG.logSistema('Formato inválido. Exemplo: /gm 1d20+3');
      return;
    }
    if (/^\/a[cç][aã]o\s+/i.test(txt)) {
      const desc = txt.replace(/^\/a[cç][aã]o\s+/i, '').trim();
      if (RPG.permissions && !RPG.permissions.isGM() && RPG.state.battleMode) {
        RPG.permissions.solicitarAcao({ actionType: 'Ação', description: desc });
      } else {
        const pacote = { tipo: 'chat', autor: RPG.getNome(), texto: `⚔️ ${desc}` };
        RPG.mostrarNoChat(pacote);
        RPG.net.enviarParaTodos(pacote);
      }
      return;
    }

    const pacote = { tipo: 'chat', autor: RPG.getNome(), texto: txt };
    RPG.mostrarNoChat(pacote);
    RPG.net.enviarParaTodos(pacote);
  }

  document.getElementById('btn-enviar').onclick = enviarChat;
  elTexto.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviarChat(); });

  document.querySelectorAll('[data-roll]').forEach((btn) => {
    btn.onclick = () => RPG.enviarRolagem('', btn.dataset.roll, false);
  });

  // 5. Inicializa os módulos
  RPG.vtt.init();
  if (RPG.dice3d) RPG.dice3d.init();
  if (RPG.conditions) RPG.conditions.init();
  if (RPG.initiative) RPG.initiative.init();
  if (RPG.combatBar) RPG.combatBar.init();
  if (RPG.audio) RPG.audio.init();
  if (RPG.voiceSettings) RPG.voiceSettings.init();
  if (RPG.permissions) RPG.permissions.init();
  if (RPG.wizard) RPG.wizard.init();
  if (RPG.levelup) RPG.levelup.init();
  if (RPG.backup) RPG.backup.init();
  RPG.sheet.render();
  RPG.compendium.renderCompendium();
  RPG.compendium.renderGM();
  if (RPG.tutorial) RPG.tutorial.init();
  if (RPG.profile) RPG.profile.init();
  if (RPG.groups) RPG.groups.init();
  if (RPG.screenshare) RPG.screenshare.init();
  if (RPG.watchYt) RPG.watchYt.init();
  if (RPG.launcher) RPG.launcher.init();
})();
