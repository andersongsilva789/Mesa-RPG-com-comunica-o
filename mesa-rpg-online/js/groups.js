window.RPG = window.RPG || {};

window.RPG.groups = (function () {
  const STORAGE_KEY = 'rpg_v2_groups_enc';
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  let grupos = [];
  let grupoAtivoId = null;
  let canalTextoAtivoId = 'txt_geral';
  let canalVozAtivoId = '';
  let mensagensPorGrupo = {}; // { [groupId]: { [channelId]: [...] } }
  let naoLidasPorGrupo = {};  // { [groupId]: { [channelId]: count } }
  let senhaPendenteEntrada = '';
  let tipoNovoCanal = 'text';
  let audioPanelOrigParent = null;
  let audioPanelOrigNext = null;

  function canaisPadrao() {
    return [
      { id: 'txt_geral', name: 'geral', type: 'text' },
      { id: 'txt_clipes', name: 'clipes', type: 'text' },
      { id: 'txt_offtopic', name: 'off-topic', type: 'text' },
      { id: 'voz_geral', name: 'Geral', type: 'voice' },
      { id: 'voz_sala2', name: 'Sala 2', type: 'voice' }
    ];
  }

  function gerarCodigoAmigavel() {
    const bytes = new Uint8Array(4);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 4; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    let sufixo = '';
    for (let i = 0; i < 4; i++) {
      sufixo += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    return `RPG-${sufixo}`;
  }

  function codigoParaHostPeerId(codigo) {
    const limpo = String(codigo || '').trim();
    const upper = limpo.toUpperCase();
    if (/^[A-Z]{2,6}-[A-Z0-9]{4,8}$/.test(upper)) {
      return 'mesa-v2-' + upper.toLowerCase();
    }
    return limpo;
  }

  function normalizarEntradaCodigo(raw) {
    const txt = String(raw || '').trim();
    if (!txt) return '';
    try {
      if (txt.includes('?')) {
        const u = new URL(txt.startsWith('http') ? txt : 'https://mesa.local/' + txt);
        const g = u.searchParams.get('grupo') || u.searchParams.get('sala');
        if (g) return g.trim();
      }
    } catch (e) {}
    return txt;
  }

  async function carregar() {
    let salvo = null;
    if (RPG.security && RPG.security.loadEncryptedStorage) {
      salvo = await RPG.security.loadEncryptedStorage(STORAGE_KEY);
    }
    if (Array.isArray(salvo)) {
      grupos = salvo.filter((g) => g && g.id && g.code).map((g) => ({
        id: g.id,
        code: String(g.code).trim(),
        hostPeerId: g.hostPeerId || codigoParaHostPeerId(g.code),
        name: String(g.name || 'Grupo RPG').slice(0, 40),
        icon: String(g.icon || '🐉').slice(0, 4),
        isOwner: !!g.isOwner,
        hasPassword: !!g.hasPassword,
        passwordRecord: g.passwordRecord || null,
        channels: Array.isArray(g.channels) && g.channels.length ? g.channels : canaisPadrao(),
        createdAt: Number(g.createdAt) || Date.now()
      }));
    } else {
      grupos = [];
    }
    return grupos;
  }

  async function salvar() {
    if (RPG.security && RPG.security.saveEncryptedStorage) {
      await RPG.security.saveEncryptedStorage(STORAGE_KEY, grupos);
    }
    if (RPG.launcher && RPG.launcher.renderListaGruposLauncher) {
      RPG.launcher.renderListaGruposLauncher();
    }
    renderListaIconesGrupos();
  }

  function obterGrupoAtivo() {
    return grupos.find((g) => g.id === grupoAtivoId) || null;
  }

  function garantirBuffersGrupo(groupId) {
    if (!mensagensPorGrupo[groupId]) mensagensPorGrupo[groupId] = {};
    if (!naoLidasPorGrupo[groupId]) naoLidasPorGrupo[groupId] = {};
  }

  function garantirCanaisAtivosValidos(grupo) {
    if (!grupo) return;
    const textos = grupo.channels.filter((c) => c.type === 'text');
    if (textos.length && !textos.some((c) => c.id === canalTextoAtivoId)) {
      canalTextoAtivoId = textos[0].id;
    }
    const vozes = grupo.channels.filter((c) => c.type === 'voice');
    if (canalVozAtivoId && !vozes.some((c) => c.id === canalVozAtivoId)) {
      canalVozAtivoId = '';
      if (RPG.net && RPG.net.definirCanalVoz) RPG.net.definirCanalVoz('');
    }
  }

  async function criarGrupo({ name, icon = '🐉', password = '', code = '' }) {
    const nomeLimpo = String(name || '').trim().slice(0, 40) || 'Mesa dos Amigos';
    const iconeLimpo = String(icon || '🐉').trim().slice(0, 4) || '🐉';
    const cod = String(code || gerarCodigoAmigavel()).trim().toUpperCase();
    let passwordRecord = null;
    const senhaLimpa = String(password || '').trim();
    if (senhaLimpa && RPG.security && RPG.security.hashSecret) {
      passwordRecord = await RPG.security.hashSecret(senhaLimpa);
    }

    const novo = {
      id: 'grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      code: cod,
      hostPeerId: codigoParaHostPeerId(cod),
      name: nomeLimpo,
      icon: iconeLimpo,
      isOwner: true,
      hasPassword: !!passwordRecord,
      passwordRecord,
      channels: canaisPadrao(),
      createdAt: Date.now()
    };

    grupos.push(novo);
    await salvar();
    return novo;
  }

  async function entrarEmGrupoPorCodigo(codigoRaw, senha = '') {
    const codigo = normalizarEntradaCodigo(codigoRaw);
    if (!codigo) return null;
    const upper = codigo.toUpperCase();
    const codigoFmt = /^[A-Z]{2,6}-[A-Z0-9]{4,8}$/.test(upper) ? upper : codigo;
    const hostPeerId = codigoParaHostPeerId(codigoFmt);
    senhaPendenteEntrada = String(senha || '').trim();

    let existente = grupos.find((g) => g.code.toUpperCase() === codigoFmt.toUpperCase() || g.hostPeerId === hostPeerId);
    if (!existente) {
      existente = {
        id: 'grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        code: codigoFmt,
        hostPeerId,
        name: `Grupo ${codigoFmt}`,
        icon: '🎧',
        isOwner: false,
        hasPassword: !!senhaPendenteEntrada,
        passwordRecord: null,
        channels: canaisPadrao(),
        createdAt: Date.now()
      };
      grupos.push(existente);
      await salvar();
    }

    await abrirGrupo(existente.id, senhaPendenteEntrada);
    return existente;
  }

  async function removerGrupoLocal(groupId) {
    grupos = grupos.filter((g) => g.id !== groupId);
    if (grupoAtivoId === groupId) {
      grupoAtivoId = grupos.length ? grupos[0].id : null;
    }
    await salvar();
    renderTudoDiscord();
  }

  function moverAudioPanelParaDiscord(paraDiscord) {
    const panel = document.getElementById('audio-panel');
    const slot = document.getElementById('discord-audio-slot');
    if (!panel || !slot) return;
    if (paraDiscord) {
      if (!audioPanelOrigParent) {
        audioPanelOrigParent = panel.parentNode;
        audioPanelOrigNext = panel.nextSibling;
      }
      if (panel.parentNode !== slot) {
        slot.appendChild(panel);
      }
    } else if (audioPanelOrigParent && panel.parentNode !== audioPanelOrigParent) {
      if (audioPanelOrigNext && audioPanelOrigNext.parentNode === audioPanelOrigParent) {
        audioPanelOrigParent.insertBefore(panel, audioPanelOrigNext);
      } else {
        audioPanelOrigParent.appendChild(panel);
      }
    }
  }

  async function abrirGrupo(groupId, senhaEntrada = '') {
    let grupo = grupos.find((g) => g.id === groupId);
    if (!grupo) {
      if (!grupos.length) {
        grupo = await criarGrupo({ name: 'Meu Grupo RPG', icon: '🐉' });
      } else {
        grupo = grupos[0];
      }
    }

    grupoAtivoId = grupo.id;
    RPG.state.activeGroupId = grupo.id;
    garantirBuffersGrupo(grupo.id);
    garantirCanaisAtivosValidos(grupo);
    senhaPendenteEntrada = String(senhaEntrada || senhaPendenteEntrada || '');

    if (RPG.state.appMode !== 'discord') {
      ativarLayoutDiscord(true);
    }

    // Conecta ou hospeda via PeerJS usando o código amigável do grupo
    if (RPG.net) {
      if (grupo.isOwner) {
        RPG.net.hospedarGrupo(grupo);
      } else {
        RPG.net.conectarEmGrupo(grupo.hostPeerId, senhaPendenteEntrada);
      }
    }

    renderTudoDiscord();
  }

  function ativarLayoutDiscord(ativo) {
    RPG.state.appMode = ativo ? 'discord' : 'rpg';
    document.body.classList.toggle('mode-discord', !!ativo);
    const shell = document.getElementById('discord-shell');
    if (shell) shell.classList.toggle('hidden', !ativo);
    moverAudioPanelParaDiscord(!!ativo);

    if (ativo) {
      if (!grupoAtivoId && grupos.length) grupoAtivoId = grupos[0].id;
      renderTudoDiscord();
    } else {
      // Ao voltar ao modo RPG, limpa restrição de canal de voz para que todos no canal de voz RPG se ouçam
      canalVozAtivoId = '';
      if (RPG.net && RPG.net.definirCanalVoz) RPG.net.definirCanalVoz('');
      if (RPG.vtt) RPG.vtt.redimensionar();
    }
    if (RPG.screenshare && RPG.screenshare.renderPalcoVideo) {
      RPG.screenshare.renderPalcoVideo();
    }
    if (RPG.watchYt && RPG.watchYt.aoMudarModoApp) {
      RPG.watchYt.aoMudarModoApp(ativo ? 'discord' : 'rpg');
    }
  }

  // ===== CANAIS DE TEXTO E VOZ (CRIAÇÃO/REMOÇÃO PELO DONO + P2P) =====
  function adicionarCanal(type, nomeRaw) {
    const grupo = obterGrupoAtivo();
    if (!grupo || !grupo.isOwner) return null;
    const limpo = type === 'text'
      ? String(nomeRaw || '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-_áàâãéêíóôõúç]/gi, '').slice(0, 24)
      : String(nomeRaw || '').trim().slice(0, 28);
    if (!limpo) return null;

    const novo = {
      id: (type === 'text' ? 'txt_' : 'voz_') + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      name: limpo,
      type: type === 'voice' ? 'voice' : 'text'
    };
    grupo.channels.push(novo);
    salvar();
    if (RPG.net && RPG.net.enviarParaTodos) {
      RPG.net.enviarParaTodos({ tipo: 'GROUP_CHANNELS_SYNC', groupCode: grupo.code, channels: grupo.channels });
    }
    if (novo.type === 'text') selecionarCanalTexto(novo.id);
    else renderCanais();
    return novo;
  }

  function removerCanal(channelId) {
    const grupo = obterGrupoAtivo();
    if (!grupo || !grupo.isOwner) return false;
    const alvo = grupo.channels.find((c) => c.id === channelId);
    if (!alvo) return false;
    const mesmoTipo = grupo.channels.filter((c) => c.type === alvo.type);
    if (mesmoTipo.length <= 1) return false; // Sempre mantém ao menos 1 canal de cada tipo

    grupo.channels = grupo.channels.filter((c) => c.id !== channelId);
    garantirCanaisAtivosValidos(grupo);
    salvar();
    if (RPG.net && RPG.net.enviarParaTodos) {
      RPG.net.enviarParaTodos({ tipo: 'GROUP_CHANNELS_SYNC', groupCode: grupo.code, channels: grupo.channels });
    }
    renderTudoDiscord();
    return true;
  }

  function selecionarCanalTexto(channelId) {
    const grupo = obterGrupoAtivo();
    if (!grupo) return;
    if (!grupo.channels.some((c) => c.id === channelId && c.type === 'text')) return;
    canalTextoAtivoId = channelId;
    garantirBuffersGrupo(grupo.id);
    naoLidasPorGrupo[grupo.id][channelId] = 0;
    renderCanais();
    renderChatCanal();
  }

  async function entrarCanalVoz(channelId) {
    const grupo = obterGrupoAtivo();
    if (!grupo) return;
    if (!grupo.channels.some((c) => c.id === channelId && c.type === 'voice')) return;

    canalVozAtivoId = channelId;
    if (RPG.net) {
      if (!RPG.net.estaNaVoz()) {
        await RPG.net.alternarVoz();
      }
      if (RPG.net.definirCanalVoz) {
        RPG.net.definirCanalVoz(channelId);
      }
    }
    renderCanais();
    renderPalcoParticipantes();
    renderFooterPerfil();
  }

  async function sairCanalVoz() {
    canalVozAtivoId = '';
    if (RPG.net) {
      if (RPG.net.definirCanalVoz) RPG.net.definirCanalVoz('');
      if (RPG.net.estaNaVoz()) {
        await RPG.net.alternarVoz();
      }
    }
    renderCanais();
    renderPalcoParticipantes();
    renderFooterPerfil();
  }

  // ===== MENSAGENS ISOLADAS POR CHANNELID =====
  function registrarMensagemCanal(msg, propagar = false) {
    const grupo = obterGrupoAtivo();
    if (!grupo || !msg) return;
    const chId = msg.channelId || canalTextoAtivoId || 'txt_geral';
    garantirBuffersGrupo(grupo.id);
    if (!mensagensPorGrupo[grupo.id][chId]) mensagensPorGrupo[grupo.id][chId] = [];

    const prof = RPG.profile ? RPG.profile.getProfile() : null;
    const entrada = {
      id: msg.id || ('msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
      channelId: chId,
      autor: String(msg.autor || (prof && prof.displayName) || RPG.getNome()).slice(0, 40),
      username: String(msg.username || (prof && prof.username) || '').slice(0, 28),
      avatar: msg.avatar || '',
      texto: String(msg.texto || '').slice(0, 1000),
      ts: Number(msg.ts) || Date.now(),
      sistema: !!msg.sistema
    };

    const lista = mensagensPorGrupo[grupo.id][chId];
    if (lista.some((m) => m.id === entrada.id)) return;
    lista.push(entrada);
    if (lista.length > 200) lista.splice(0, lista.length - 200);

    if (chId !== canalTextoAtivoId) {
      naoLidasPorGrupo[grupo.id][chId] = (naoLidasPorGrupo[grupo.id][chId] || 0) + 1;
      renderCanais();
    } else {
      renderChatCanal();
    }

    if (propagar && RPG.net && RPG.net.enviarParaTodos) {
      RPG.net.enviarParaTodos({ tipo: 'GROUP_CHAT', msg: entrada });
    }
  }

  function enviarMensagemChatDiscord() {
    const inp = document.getElementById('dc-chat-input');
    if (!inp) return;
    const txt = inp.value.trim();
    if (!txt) return;
    inp.value = '';

    const prof = RPG.profile ? RPG.profile.getProfile() : null;
    // Suporte rápido a /r também no chat do Modo Discord
    if (/^\/(r|rolar)\s+/i.test(txt)) {
      const expr = txt.replace(/^\/(r|rolar)\s+/i, '');
      const res = RPG.rolarFormula ? RPG.rolarFormula(expr) : null;
      if (!res) {
        registrarMensagemCanal({ channelId: canalTextoAtivoId, autor: 'Sistema', texto: 'Formato inválido. Exemplo: /r 2d20+5', sistema: true }, false);
        return;
      }
      registrarMensagemCanal({
        channelId: canalTextoAtivoId,
        autor: (prof && prof.displayName) || RPG.getNome(),
        username: (prof && prof.username) || '',
        texto: `🎲 Rolou ${res.formula}: ${res.rollsTexto}${res.modTxt} = ${res.total}${res.crit}`
      }, true);
      return;
    }

    registrarMensagemCanal({
      channelId: canalTextoAtivoId,
      autor: (prof && prof.displayName) || RPG.getNome(),
      username: (prof && prof.username) || '',
      texto: txt
    }, true);
  }

  // ===== SINCRONIZAÇÃO P2P DE GRUPO =====
  function obterSnapshotGrupo() {
    const grupo = obterGrupoAtivo();
    if (!grupo) return null;
    return {
      code: grupo.code,
      name: grupo.name,
      icon: grupo.icon,
      hasPassword: !!grupo.hasPassword,
      channels: grupo.channels
    };
  }

  function aplicarSnapshotGrupo(snap) {
    if (!snap || !snap.code) return;
    let grupo = obterGrupoAtivo();
    if (!grupo) {
      grupo = grupos.find((g) => g.code.toUpperCase() === String(snap.code).toUpperCase());
    }
    if (!grupo) return;
    grupo.name = String(snap.name || grupo.name).slice(0, 40);
    grupo.icon = String(snap.icon || grupo.icon).slice(0, 4);
    grupo.hasPassword = !!snap.hasPassword;
    if (Array.isArray(snap.channels) && snap.channels.length) {
      grupo.channels = snap.channels.map((c) => ({
        id: String(c.id),
        name: String(c.name || 'canal').slice(0, 28),
        type: c.type === 'voice' ? 'voice' : 'text'
      }));
    }
    garantirCanaisAtivosValidos(grupo);
    salvar();
    renderTudoDiscord();
  }

  function aplicarCanaisRemotos(channels) {
    const grupo = obterGrupoAtivo();
    if (!grupo || !Array.isArray(channels) || !channels.length) return;
    grupo.channels = channels.map((c) => ({
      id: String(c.id),
      name: String(c.name || 'canal').slice(0, 28),
      type: c.type === 'voice' ? 'voice' : 'text'
    }));
    garantirCanaisAtivosValidos(grupo);
    salvar();
    renderTudoDiscord();
  }

  function solicitarSenhaGrupoChallenge(info, onResponder) {
    // Se o usuário já digitou a senha ao clicar em Entrar, responde direto
    if (senhaPendenteEntrada) {
      const s = senhaPendenteEntrada;
      senhaPendenteEntrada = '';
      onResponder(s);
      return;
    }

    const modal = document.getElementById('group-password-modal');
    const title = document.getElementById('gp-auth-title');
    const inp = document.getElementById('gp-auth-input');
    const err = document.getElementById('gp-auth-error');
    const btnOk = document.getElementById('gp-auth-confirm');
    const btnCancel = document.getElementById('gp-auth-cancel');
    if (!modal || !inp || !btnOk) {
      onResponder('');
      return;
    }

    if (title) title.textContent = `🔒 Senha do grupo ${info.groupIcon || '🎧'} ${info.groupName || ''}`;
    inp.value = '';
    if (err) { err.textContent = ''; err.classList.add('hidden'); }
    modal.classList.remove('hidden');
    setTimeout(() => inp.focus(), 50);

    const finalizar = (val) => {
      modal.classList.add('hidden');
      btnOk.onclick = null;
      if (btnCancel) btnCancel.onclick = null;
      inp.onkeydown = null;
      onResponder(val);
    };

    btnOk.onclick = () => finalizar(inp.value.trim());
    if (btnCancel) btnCancel.onclick = () => finalizar(null);
    inp.onkeydown = (e) => { if (e.key === 'Enter') finalizar(inp.value.trim()); };
  }

  function notificarErroAuthGrupo(motivo) {
    const err = document.getElementById('gp-auth-error');
    if (err) {
      err.textContent = '❌ ' + (motivo || 'Senha incorreta.');
      err.classList.remove('hidden');
    }
    registrarMensagemCanal({
      channelId: canalTextoAtivoId,
      autor: '🔒 Acesso',
      texto: motivo || 'Falha na autenticação do grupo.',
      sistema: true
    }, false);
  }

  // ===== RENDERIZAÇÃO DO MODO DISCORD (4 ÁREAS) =====
  function renderListaIconesGrupos() {
    const rail = document.getElementById('dc-groups-rail-list');
    if (!rail) return;
    rail.innerHTML = '';
    grupos.forEach((g) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dc-group-pill' + (g.id === grupoAtivoId ? ' ativo' : '');
      btn.title = `${g.name} (${g.code})${g.hasPassword ? ' 🔒' : ''}`;
      btn.textContent = g.icon || g.name[0].toUpperCase();
      btn.onclick = () => abrirGrupo(g.id);
      rail.appendChild(btn);
    });
  }

  function renderCanais() {
    const grupo = obterGrupoAtivo();
    const nomeEl = document.getElementById('dc-group-name');
    const codeEl = document.getElementById('dc-group-code');
    const listTxt = document.getElementById('dc-text-channels');
    const listVoz = document.getElementById('dc-voice-channels');
    const btnAddTxt = document.getElementById('dc-btn-add-text');
    const btnAddVoz = document.getElementById('dc-btn-add-voice');

    if (!grupo) {
      if (nomeEl) nomeEl.textContent = 'Nenhum grupo';
      if (codeEl) codeEl.textContent = '—';
      if (listTxt) listTxt.innerHTML = '';
      if (listVoz) listVoz.innerHTML = '';
      return;
    }

    if (nomeEl) nomeEl.textContent = `${grupo.icon} ${grupo.name}${grupo.hasPassword ? ' 🔒' : ''}`;
    if (codeEl) codeEl.textContent = grupo.code;
    if (btnAddTxt) btnAddTxt.classList.toggle('hidden', !grupo.isOwner);
    if (btnAddVoz) btnAddVoz.classList.toggle('hidden', !grupo.isOwner);

    garantirBuffersGrupo(grupo.id);
    const textos = grupo.channels.filter((c) => c.type === 'text');
    const vozes = grupo.channels.filter((c) => c.type === 'voice');

    if (listTxt) {
      listTxt.innerHTML = '';
      textos.forEach((ch) => {
        const unread = naoLidasPorGrupo[grupo.id][ch.id] || 0;
        const item = document.createElement('div');
        item.className = 'dc-channel-item' + (ch.id === canalTextoAtivoId ? ' ativo' : '') + (unread > 0 ? ' nao-lido' : '');
        item.dataset.channelId = ch.id;

        const btnMain = document.createElement('button');
        btnMain.type = 'button';
        btnMain.className = 'dc-channel-btn';
        btnMain.innerHTML = `<span class="dc-ch-hash">#</span><span class="dc-ch-name">${RPG.esc(ch.name)}</span>`;
        if (unread > 0) {
          const badge = document.createElement('span');
          badge.className = 'dc-unread-badge';
          badge.textContent = unread > 99 ? '99+' : String(unread);
          btnMain.appendChild(badge);
        }
        btnMain.onclick = () => selecionarCanalTexto(ch.id);
        item.appendChild(btnMain);

        if (grupo.isOwner && textos.length > 1) {
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'dc-ch-del';
          del.title = 'Remover canal de texto';
          del.textContent = '🗑️';
          del.onclick = (e) => { e.stopPropagation(); removerCanal(ch.id); };
          item.appendChild(del);
        }
        listTxt.appendChild(item);
      });
    }

    if (listVoz) {
      listVoz.innerHTML = '';
      const participantes = RPG.state.participantes || {};
      const meuId = RPG.state.peerId;

      vozes.forEach((ch) => {
        const wrap = document.createElement('div');
        wrap.className = 'dc-voice-group';

        const item = document.createElement('div');
        item.className = 'dc-channel-item' + (ch.id === canalVozAtivoId ? ' ativo' : '');
        item.dataset.voiceChannelId = ch.id;

        const btnMain = document.createElement('button');
        btnMain.type = 'button';
        btnMain.className = 'dc-channel-btn';
        btnMain.innerHTML = `<span class="dc-ch-hash">🔊</span><span class="dc-ch-name">${RPG.esc(ch.name)}</span>`;
        btnMain.onclick = () => entrarCanalVoz(ch.id);
        item.appendChild(btnMain);

        if (grupo.isOwner && vozes.length > 1) {
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'dc-ch-del';
          del.title = 'Remover canal de voz';
          del.textContent = '🗑️';
          del.onclick = (e) => { e.stopPropagation(); removerCanal(ch.id); };
          item.appendChild(del);
        }
        wrap.appendChild(item);

        // Participantes conectados neste canal de voz (com volume individual 0-200%, latência ms e selo AO VIVO)
        const membros = Object.entries(participantes).filter(([, info]) => info && (info.naVoz || info.transmitindoTela) && info.voiceChannelId === ch.id);
        if (membros.length) {
          const memWrap = document.createElement('div');
          memWrap.className = 'dc-voice-members';
          membros.forEach(([pid, info]) => {
            const ehLocal = meuId && pid === meuId;
            const row = document.createElement('div');
            row.className = 'dc-voice-member';
            row.dataset.voicePeerId = pid;

            const top = document.createElement('div');
            top.className = 'dc-vm-top';

            const av = document.createElement('div');
            av.className = 'avatar dc-vm-avatar';
            if (RPG.profile) RPG.profile.renderAvatarEmElemento(av, info.nome, ehLocal ? RPG.profile.getProfile().avatarDataUrl : (info.avatar || ''));
            top.appendChild(av);

            const nm = document.createElement('span');
            nm.className = 'dc-vm-name';
            nm.textContent = (info.nome || 'Participante') + (ehLocal ? ' (você)' : '');
            top.appendChild(nm);

            if (info.transmitindoTela) {
              const live = document.createElement('span');
              live.className = 'live-badge';
              live.textContent = 'AO VIVO';
              live.title = `Transmitindo tela (${info.telaQualidade || 'ao vivo'})`;
              top.appendChild(live);
            }

            if (!ehLocal && RPG.net && RPG.net.calcularInfoLatencia) {
              const lat = RPG.net.calcularInfoLatencia(pid);
              if (lat) {
                const b = document.createElement('span');
                b.className = `ping-badge ${lat.classe}`;
                b.textContent = lat.texto;
                b.title = lat.titulo;
                top.appendChild(b);
              }
            }

            const ico = document.createElement('span');
            ico.textContent = info.mutado ? '🔇' : '🎙️';
            top.appendChild(ico);
            row.appendChild(top);

            // Volume individual 0% a 200% + mute local no Modo Discord
            if (!ehLocal && RPG.net && RPG.net.obterPrefVolumePeer) {
              const pref = RPG.net.obterPrefVolumePeer(pid, info.nome);
              const volRow = document.createElement('div');
              volRow.className = 'participante-vol-row';

              const btnM = document.createElement('button');
              btnM.type = 'button';
              btnM.className = 'btn-peer-mute' + (pref.muted || pref.volume === 0 ? ' mutado' : '');
              btnM.textContent = pref.muted || pref.volume === 0 ? '🔇' : '🔊';
              btnM.onclick = () => {
                RPG.net.alternarMuteLocalPeer(pid);
                renderCanais();
              };

              const sl = document.createElement('input');
              sl.type = 'range';
              sl.min = '0';
              sl.max = '200';
              sl.step = '5';
              sl.value = String(pref.volume);
              sl.className = 'peer-vol-slider' + (pref.volume > 100 ? ' boost' : '');
              sl.oninput = () => {
                const v = Number(sl.value);
                RPG.net.definirVolumePeer(pid, v, v === 0);
                lbl.textContent = v === 0 ? 'Mudo' : `${v}%`;
                lbl.classList.toggle('boost', v > 100);
                sl.classList.toggle('boost', v > 100);
                btnM.textContent = v === 0 ? '🔇' : '🔊';
                btnM.classList.toggle('mutado', v === 0);
              };

              const lbl = document.createElement('span');
              lbl.className = 'peer-vol-label' + (!pref.muted && pref.volume > 100 ? ' boost' : '');
              lbl.textContent = pref.muted ? 'Mudo' : `${pref.volume}%`;

              volRow.appendChild(btnM);
              volRow.appendChild(sl);
              volRow.appendChild(lbl);
              row.appendChild(volRow);
            }

            memWrap.appendChild(row);
          });
          wrap.appendChild(memWrap);
        }

        listVoz.appendChild(wrap);
      });
    }
  }

  function renderPalcoParticipantes() {
    const grid = document.getElementById('dc-voice-stage-grid');
    const title = document.getElementById('dc-stage-channel-label');
    const grupo = obterGrupoAtivo();
    if (!grid) return;

    const chVoz = grupo && grupo.channels.find((c) => c.id === canalVozAtivoId && c.type === 'voice');
    if (title) {
      title.textContent = chVoz ? `🔊 Conectado em ${chVoz.name}` : '🔇 Clique em um Canal de Voz na barra esquerda para entrar';
    }

    const participantes = RPG.state.participantes || {};
    const meuId = RPG.state.peerId;
    const membros = canalVozAtivoId
      ? Object.entries(participantes).filter(([, info]) => info && (info.naVoz || info.transmitindoTela) && info.voiceChannelId === canalVozAtivoId)
      : [];

    grid.innerHTML = '';
    if (!membros.length) {
      grid.innerHTML = '<div class="dc-stage-empty">Nenhum participante no canal de voz selecionado ainda.</div>';
      return;
    }

    membros.forEach(([pid, info]) => {
      const ehLocal = meuId && pid === meuId;
      const card = document.createElement('div');
      card.className = 'dc-stage-card';
      card.dataset.stagePeerId = pid;

      const av = document.createElement('div');
      av.className = 'dc-stage-avatar';
      if (RPG.profile) {
        RPG.profile.renderAvatarEmElemento(av, info.nome, ehLocal ? RPG.profile.getProfile().avatarDataUrl : (info.avatar || ''));
      }
      card.appendChild(av);

      const nm = document.createElement('div');
      nm.className = 'dc-stage-name';
      nm.textContent = (info.nome || 'Participante') + (ehLocal ? ' (você)' : '');
      card.appendChild(nm);

      const meta = document.createElement('div');
      meta.className = 'dc-stage-meta';
      if (info.transmitindoTela) {
        const live = document.createElement('span');
        live.className = 'live-badge';
        live.textContent = 'AO VIVO';
        meta.appendChild(live);
      }
      const st = document.createElement('span');
      st.textContent = info.mutado ? '🔇 Mutado' : '🎙️ Na voz';
      meta.appendChild(st);
      if (!ehLocal && RPG.net && RPG.net.calcularInfoLatencia) {
        const lat = RPG.net.calcularInfoLatencia(pid);
        if (lat) {
          const b = document.createElement('span');
          b.className = `ping-badge ${lat.classe}`;
          b.textContent = lat.texto;
          meta.appendChild(b);
        }
      }
      card.appendChild(meta);
      grid.appendChild(card);
    });
  }

  function renderChatCanal() {
    const grupo = obterGrupoAtivo();
    const header = document.getElementById('dc-chat-channel-title');
    const feed = document.getElementById('dc-chat-feed');
    if (!feed) return;

    const ch = grupo && grupo.channels.find((c) => c.id === canalTextoAtivoId && c.type === 'text');
    if (header) header.textContent = ch ? `# ${ch.name}` : '# geral';

    feed.innerHTML = '';
    if (!grupo || !ch) return;
    garantirBuffersGrupo(grupo.id);
    const msgs = mensagensPorGrupo[grupo.id][ch.id] || [];
    if (!msgs.length) {
      feed.innerHTML = `<div class="dc-chat-empty">Bem-vindo ao canal <strong>#${RPG.esc(ch.name)}</strong>! As mensagens deste canal ficam isoladas dos demais canais.</div>`;
      return;
    }

    msgs.forEach((m) => {
      const div = document.createElement('div');
      div.className = 'dc-msg' + (m.sistema ? ' sistema' : '');
      const hora = new Date(m.ts || Date.now()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const userTag = m.username ? `<span class="dc-msg-user">@${RPG.esc(m.username)}</span>` : '';
      div.innerHTML = `
        <div class="dc-msg-head">
          <strong>${RPG.esc(m.autor)}</strong> ${userTag} <span class="dc-msg-time">${hora}</span>
        </div>
        <div class="dc-msg-body">${RPG.esc(m.texto)}</div>
      `;
      feed.appendChild(div);
    });
    feed.scrollTop = feed.scrollHeight;
  }

  function renderFooterPerfil() {
    const prof = RPG.profile ? RPG.profile.getProfile() : { displayName: 'Aventureiro', username: 'aventureiro', avatarDataUrl: '' };
    const av = document.getElementById('dc-footer-avatar');
    const nm = document.getElementById('dc-footer-name');
    const us = document.getElementById('dc-footer-user');
    const btnMute = document.getElementById('dc-btn-mute');
    const btnLeave = document.getElementById('dc-btn-leave-voice');
    const pttBadge = document.getElementById('dc-footer-ptt');

    if (RPG.profile) RPG.profile.renderAvatarEmElemento(av, prof.displayName, prof.avatarDataUrl);
    if (nm) nm.textContent = prof.displayName;
    if (us) us.textContent = '@' + prof.username;

    const naVoz = !!(RPG.net && RPG.net.estaNaVoz && RPG.net.estaNaVoz());
    const mutado = !!(RPG.net && RPG.net.estaMutadoVoz && RPG.net.estaMutadoVoz());
    if (btnMute) {
      btnMute.disabled = !naVoz;
      btnMute.textContent = mutado ? '🔊' : '🔇';
      btnMute.className = mutado ? 'btn-red btn-xs' : 'btn-sec btn-xs';
      btnMute.title = mutado ? 'Desmutar microfone' : 'Mutar microfone';
    }
    if (btnLeave) {
      btnLeave.disabled = !naVoz;
    }
    if (pttBadge && RPG.voiceSettings) {
      const modo = RPG.voiceSettings.getMode();
      pttBadge.textContent = modo === 'ptt' ? `PTT [${RPG.voiceSettings.getPrefs().pttBinding.label}]` : 'Voz Aberta';
    }
  }

  function atualizarIndicadorFalando(peerId, falando) {
    document.querySelectorAll(`[data-voice-peer-id="${CSS.escape(peerId)}"], [data-stage-peer-id="${CSS.escape(peerId)}"]`).forEach((el) => {
      el.classList.toggle('falando', !!falando);
    });
  }

  function renderTudoDiscord() {
    renderListaIconesGrupos();
    renderCanais();
    renderPalcoParticipantes();
    renderChatCanal();
    renderFooterPerfil();
  }

  // ===== MODAIS DE CRIAR/ENTRAR EM GRUPO E CRIAR CANAL =====
  function abrirModalGrupo(abaInicial = 'criar') {
    const modal = document.getElementById('group-modal');
    if (!modal) return;
    alternarAbaModalGrupo(abaInicial);
    const inpNome = document.getElementById('grp-create-name');
    const inpIcon = document.getElementById('grp-create-icon');
    const inpPass = document.getElementById('grp-create-pass');
    const inpCode = document.getElementById('grp-join-code');
    const inpJoinPass = document.getElementById('grp-join-pass');
    const err = document.getElementById('grp-modal-error');
    if (inpNome) inpNome.value = '';
    if (inpIcon) inpIcon.value = '🐉';
    if (inpPass) inpPass.value = '';
    if (inpCode) inpCode.value = '';
    if (inpJoinPass) inpJoinPass.value = '';
    if (err) { err.textContent = ''; err.classList.add('hidden'); }
    modal.classList.remove('hidden');
  }

  function fecharModalGrupo() {
    const modal = document.getElementById('group-modal');
    if (modal) modal.classList.add('hidden');
  }

  function alternarAbaModalGrupo(aba) {
    const pCriar = document.getElementById('grp-pane-create');
    const pEntrar = document.getElementById('grp-pane-join');
    const bCriar = document.getElementById('grp-tab-create');
    const bEntrar = document.getElementById('grp-tab-join');
    const ehCriar = aba !== 'entrar';
    if (pCriar) pCriar.classList.toggle('hidden', !ehCriar);
    if (pEntrar) pEntrar.classList.toggle('hidden', ehCriar);
    if (bCriar) bCriar.className = ehCriar ? 'btn-amber flex1' : 'btn-sec flex1';
    if (bEntrar) bEntrar.className = !ehCriar ? 'btn-amber flex1' : 'btn-sec flex1';
  }

  function abrirModalNovoCanal(type) {
    const grupo = obterGrupoAtivo();
    if (!grupo || !grupo.isOwner) return;
    tipoNovoCanal = type === 'voice' ? 'voice' : 'text';
    const modal = document.getElementById('channel-modal');
    const titulo = document.getElementById('ch-modal-title');
    const inp = document.getElementById('ch-modal-name');
    if (!modal || !inp) return;
    if (titulo) titulo.textContent = tipoNovoCanal === 'voice' ? '🔊 Novo Canal de Voz' : '# Novo Canal de Texto';
    inp.value = '';
    inp.placeholder = tipoNovoCanal === 'voice' ? 'Ex.: Taverna, Sala VIP' : 'Ex.: memes, lore, notas';
    modal.classList.remove('hidden');
    setTimeout(() => inp.focus(), 50);
  }

  function fecharModalNovoCanal() {
    const modal = document.getElementById('channel-modal');
    if (modal) modal.classList.add('hidden');
  }

  function copiarConviteGrupo() {
    const grupo = obterGrupoAtivo();
    if (!grupo) return;
    const isWeb = location.protocol.startsWith('http');
    const texto = isWeb ? `${location.origin}${location.pathname}?grupo=${grupo.code}` : grupo.code;
    const btn = document.getElementById('dc-btn-copy-invite');
    const confirmar = () => {
      if (!btn) return;
      const orig = btn.textContent;
      btn.textContent = '✅ Copiado!';
      setTimeout(() => { btn.textContent = orig; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(confirmar).catch(confirmar);
    } else {
      confirmar();
    }
  }

  function init() {
    const btnAddGrp = document.getElementById('dc-btn-add-group');
    if (btnAddGrp) btnAddGrp.onclick = () => abrirModalGrupo('criar');

    const btnCopy = document.getElementById('dc-btn-copy-invite');
    if (btnCopy) btnCopy.onclick = copiarConviteGrupo;

    const btnAddTxt = document.getElementById('dc-btn-add-text');
    const btnAddVoz = document.getElementById('dc-btn-add-voice');
    if (btnAddTxt) btnAddTxt.onclick = () => abrirModalNovoCanal('text');
    if (btnAddVoz) btnAddVoz.onclick = () => abrirModalNovoCanal('voice');

    const btnSend = document.getElementById('dc-chat-send');
    const inpChat = document.getElementById('dc-chat-input');
    if (btnSend) btnSend.onclick = enviarMensagemChatDiscord;
    if (inpChat) inpChat.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviarMensagemChatDiscord(); });

    const btnMute = document.getElementById('dc-btn-mute');
    const btnCfg = document.getElementById('dc-btn-audio-cfg');
    const btnLeave = document.getElementById('dc-btn-leave-voice');
    const btnEditProf = document.getElementById('dc-btn-edit-profile');

    if (btnMute) btnMute.onclick = () => { if (RPG.net) RPG.net.alternarMute(); renderFooterPerfil(); };
    if (btnCfg) btnCfg.onclick = () => { if (RPG.voiceSettings) RPG.voiceSettings.abrirModal(); };
    if (btnLeave) btnLeave.onclick = () => { sairCanalVoz(); };
    if (btnEditProf) btnEditProf.onclick = () => { if (RPG.profile) RPG.profile.abrirModal(false); };

    // Modal de Grupo
    const btnGrpClose = document.getElementById('grp-modal-close');
    const btnTabC = document.getElementById('grp-tab-create');
    const btnTabJ = document.getElementById('grp-tab-join');
    const btnConfirmC = document.getElementById('grp-btn-confirm-create');
    const btnConfirmJ = document.getElementById('grp-btn-confirm-join');

    if (btnGrpClose) btnGrpClose.onclick = fecharModalGrupo;
    if (btnTabC) btnTabC.onclick = () => alternarAbaModalGrupo('criar');
    if (btnTabJ) btnTabJ.onclick = () => alternarAbaModalGrupo('entrar');

    if (btnConfirmC) {
      btnConfirmC.onclick = async () => {
        const nome = (document.getElementById('grp-create-name') || {}).value || '';
        const icon = (document.getElementById('grp-create-icon') || {}).value || '🐉';
        const pass = (document.getElementById('grp-create-pass') || {}).value || '';
        const err = document.getElementById('grp-modal-error');
        if (!nome.trim()) {
          if (err) { err.textContent = 'Informe um nome para o grupo.'; err.classList.remove('hidden'); }
          return;
        }
        const g = await criarGrupo({ name: nome, icon, password: pass });
        fecharModalGrupo();
        if (RPG.launcher) RPG.launcher.fecharLauncher();
        await abrirGrupo(g.id);
      };
    }

    if (btnConfirmJ) {
      btnConfirmJ.onclick = async () => {
        const cod = (document.getElementById('grp-join-code') || {}).value || '';
        const pass = (document.getElementById('grp-join-pass') || {}).value || '';
        const err = document.getElementById('grp-modal-error');
        if (!cod.trim()) {
          if (err) { err.textContent = 'Cole o código de convite do grupo (ex.: RPG-7K2M).'; err.classList.remove('hidden'); }
          return;
        }
        fecharModalGrupo();
        if (RPG.launcher) RPG.launcher.fecharLauncher();
        await entrarEmGrupoPorCodigo(cod, pass);
      };
    }

    // Modal de Novo Canal
    const btnChClose = document.getElementById('ch-modal-close');
    const btnChConfirm = document.getElementById('ch-modal-confirm');
    const inpChName = document.getElementById('ch-modal-name');
    if (btnChClose) btnChClose.onclick = fecharModalNovoCanal;
    const criarDoModal = () => {
      const val = inpChName ? inpChName.value.trim() : '';
      if (!val) return;
      adicionarCanal(tipoNovoCanal, val);
      fecharModalNovoCanal();
    };
    if (btnChConfirm) btnChConfirm.onclick = criarDoModal;
    if (inpChName) inpChName.addEventListener('keydown', (e) => { if (e.key === 'Enter') criarDoModal(); });
  }

  return {
    init,
    carregar,
    salvar,
    criarGrupo,
    entrarEmGrupoPorCodigo,
    removerGrupoLocal,
    abrirGrupo,
    ativarLayoutDiscord,
    adicionarCanal,
    removerCanal,
    selecionarCanalTexto,
    entrarCanalVoz,
    sairCanalVoz,
    registrarMensagemCanal,
    obterSnapshotGrupo,
    aplicarSnapshotGrupo,
    aplicarCanaisRemotos,
    solicitarSenhaGrupoChallenge,
    notificarErroAuthGrupo,
    renderTudoDiscord,
    renderCanais,
    renderPalcoParticipantes,
    renderFooterPerfil,
    atualizarIndicadorFalando,
    abrirModalGrupo,
    gerarCodigoAmigavel,
    codigoParaHostPeerId,
    getGrupos: () => grupos.slice(),
    getGrupoAtivo: obterGrupoAtivo,
    getCanalTextoAtivoId: () => canalTextoAtivoId,
    getCanalVozAtivoId: () => canalVozAtivoId,
    getMensagensCanal: (gid, cid) => ((mensagensPorGrupo[gid] && mensagensPorGrupo[gid][cid]) || []).slice(),
    getNaoLidasCanal: (gid, cid) => (naoLidasPorGrupo[gid] && naoLidasPorGrupo[gid][cid]) || 0
  };
})();
