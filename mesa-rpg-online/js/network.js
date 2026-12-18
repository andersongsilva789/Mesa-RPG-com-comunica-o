window.RPG = window.RPG || {};

window.RPG.net = (function () {
  const peerDisponivel = typeof Peer !== 'undefined';
  const peer = peerDisponivel
    ? new Peer({
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ]
      }
    })
    : { id: null, on: () => {}, connect: () => null, call: () => null };

  const conexoes = new Map();
  const pendentesConexoes = new Map();
  const pendentesAuthGrupo = new Map(); // peerId -> { conn, nonce, groupId }
  const chamadas = new Map();
  const chamadasTelaSaida = new Map(); // peerId -> MediaConnection de tela que eu envio
  const chamadasTelaEntrada = new Map(); // peerId -> MediaConnection de tela que eu recebo
  const espectadoresSemTela = new Set(); // peers que clicaram em "Parar de assistir"
  const audiosRemotos = new Map(); // peerId -> { outAudio, anchorAudio, sourceNode, gainNode, destNode, usandoGain }
  let minhaTelaStream = null;
  let minhaTelaMeta = null;
  const analisadores = new Map();
  const buffersImg = new Map();
  const buffersAudio = new Map();
  const metricasRede = new Map(); // peerId -> { rtt, lastPongAt, stale }
  const historicoNomesSala = new Set(); // nomes já presentes na sala (evita duplicação e identifica reconexão)
  const peersAprovados = new Set(); // peers já aprovados pelo Mestre na sessão atual
  let groupHostPeer = null; // Peer auxiliar opcional para hospedar grupo pelo código amigável (mesa-v2-rpg-xxxx)
  let groupHostPeerIdAtivo = '';
  let meuVoiceChannelId = '';

  const PEER_VOL_STORAGE_KEY = 'rpg_peer_volumes';
  const HEARTBEAT_INTERVAL_MS = 5000;
  const HEARTBEAT_STALE_MS = 15000;
  const RECONNECT_BACKOFFS = [2000, 4000, 8000, 15000, 15000];

  let peerVolumes = {};
  try {
    const salvoVol = localStorage.getItem(PEER_VOL_STORAGE_KEY);
    if (salvoVol) {
      const parsed = JSON.parse(salvoVol);
      if (parsed && typeof parsed === 'object') peerVolumes = parsed;
    }
  } catch (e) {}

  let meuStream = null;
  let mutado = false;
  let audioCtx = null;
  let mestrePeerId = null;
  let conectandoTimer = null;
  let tentativaConexaoAtiva = false;
  let jaConectouAoMestre = false;
  let desconexaoIntencional = false;
  let reconectando = false;
  let tentativaReconexao = 0;
  let reconectarTimer = null;
  let reconectarTimeout = null;
  let signalReconnectTimer = null;
  let tentativasSinalizacao = 0;

  function normalizarNomePeer(nome) {
    return String(nome || '').trim().toLowerCase();
  }

  function salvarPeerVolumes() {
    try {
      localStorage.setItem(PEER_VOL_STORAGE_KEY, JSON.stringify(peerVolumes));
    } catch (e) {}
  }

  function obterChaveVolumePeer(peerId, nomeExplicito = '') {
    const info = peerId && RPG.state.participantes ? RPG.state.participantes[peerId] : null;
    const nome = normalizarNomePeer(nomeExplicito || (info && info.nome) || '');
    return nome || ('peer:' + String(peerId || ''));
  }

  function obterPrefVolumePeer(peerId, nomeExplicito = '') {
    const chave = obterChaveVolumePeer(peerId, nomeExplicito);
    const salvo = peerVolumes[chave];
    if (!salvo || typeof salvo !== 'object') {
      return { volume: 100, muted: false };
    }
    const vol = Math.max(0, Math.min(200, Math.round(Number(salvo.volume) || 0)));
    return { volume: Number.isFinite(Number(salvo.volume)) ? vol : 100, muted: !!salvo.muted };
  }

  function peerPodeOuvirNoCanal(peerId) {
    if (RPG.state.appMode !== 'discord') return true;
    if (!meuVoiceChannelId) return false;
    const info = RPG.state.participantes && RPG.state.participantes[peerId];
    return !!(info && info.naVoz && info.voiceChannelId && info.voiceChannelId === meuVoiceChannelId);
  }

  function aplicarGanhoPeer(peerId) {
    const entry = audiosRemotos.get(peerId);
    if (!entry) return;
    const pref = obterPrefVolumePeer(peerId);
    const mesmoCanal = peerPodeOuvirNoCanal(peerId);
    const efetivoMudo = !mesmoCanal || !!pref.muted;
    const ganho = efetivoMudo ? 0 : Math.max(0, Math.min(2, pref.volume / 100));
    if (entry.usandoGain && entry.gainNode) {
      try {
        entry.gainNode.gain.value = ganho;
      } catch (e) {}
      if (entry.outAudio) {
        entry.outAudio.muted = false;
        entry.outAudio.volume = 1;
      }
    } else if (entry.outAudio) {
      entry.outAudio.muted = efetivoMudo;
      entry.outAudio.volume = Math.max(0, Math.min(1, ganho));
    }
  }

  function definirCanalVoz(channelId) {
    meuVoiceChannelId = String(channelId || '');
    RPG.state.voiceChannelId = meuVoiceChannelId;
    audiosRemotos.forEach((_, pid) => aplicarGanhoPeer(pid));
    if (RPG.screenshare && RPG.screenshare.aoTrocarCanalVoz) {
      RPG.screenshare.aoTrocarCanalVoz(meuVoiceChannelId);
    }
    if (RPG.watchYt && RPG.watchYt.aoTrocarCanalVoz) {
      RPG.watchYt.aoTrocarCanalVoz(meuVoiceChannelId);
    }
    // Encerra chamadas de tela recebidas de peers que ficaram em outro canal
    Array.from(chamadasTelaEntrada.keys()).forEach((pid) => {
      if (!peerPodeOuvirNoCanal(pid)) {
        try { chamadasTelaEntrada.get(pid).close(); } catch (e) {}
        chamadasTelaEntrada.delete(pid);
      }
    });
    atualizarMeuStatus();
    sincronizarChamadasVoz();
    sincronizarChamadasTela();
  }

  function definirVolumePeer(peerId, volumePct, mutedOpt) {
    if (!peerId || peerId === peer.id || (RPG.state.peerId && peerId === RPG.state.peerId)) return;
    const chave = obterChaveVolumePeer(peerId);
    const atual = obterPrefVolumePeer(peerId);
    const novoVol = Math.max(0, Math.min(200, Math.round(Number(volumePct))));
    const novoMuted = typeof mutedOpt === 'boolean' ? mutedOpt : atual.muted;
    peerVolumes[chave] = {
      volume: Number.isFinite(novoVol) ? novoVol : atual.volume,
      muted: novoMuted
    };
    salvarPeerVolumes();
    aplicarGanhoPeer(peerId);

    const card = document.getElementById('part-' + peerId);
    if (card) {
      const slider = card.querySelector('.peer-vol-slider');
      const label = card.querySelector('.peer-vol-label');
      const btnMute = card.querySelector('.btn-peer-mute');
      const pref = peerVolumes[chave];
      if (slider) {
        slider.value = String(pref.volume);
        slider.classList.toggle('boost', pref.volume > 100);
      }
      if (label) {
        label.textContent = pref.muted ? 'Mudo' : `${pref.volume}%`;
        label.classList.toggle('boost', !pref.muted && pref.volume > 100);
      }
      if (btnMute) {
        btnMute.textContent = pref.muted || pref.volume === 0 ? '🔇' : '🔊';
        btnMute.classList.toggle('mutado', pref.muted || pref.volume === 0);
        btnMute.title = pref.muted ? 'Desmutar este jogador localmente' : 'Mutar este jogador só para você';
      }
    }
  }

  function alternarMuteLocalPeer(peerId) {
    if (!peerId || peerId === peer.id || (RPG.state.peerId && peerId === RPG.state.peerId)) return;
    const atual = obterPrefVolumePeer(peerId);
    definirVolumePeer(peerId, atual.volume, !atual.muted);
  }

  function calcularInfoLatencia(peerId) {
    const m = metricasRede.get(peerId);
    if (!m) return null;
    const agora = Date.now();
    const semResp = m.stale || (m.lastPongAt && (agora - m.lastPongAt) > HEARTBEAT_STALE_MS);
    if (semResp) {
      return { texto: 'Sem resp.', classe: 'lat-bad', titulo: 'Sem resposta há mais de 15s', rtt: null, stale: true };
    }
    if (m.rtt === null || typeof m.rtt !== 'number') {
      return { texto: '···', classe: 'lat-wait', titulo: 'Medindo latência P2P...', rtt: null, stale: false };
    }
    const rtt = Math.max(1, Math.round(m.rtt));
    if (rtt < 80) return { texto: `${rtt} ms`, classe: 'lat-good', titulo: `Latência: ${rtt} ms (boa)`, rtt, stale: false };
    if (rtt <= 200) return { texto: `${rtt} ms`, classe: 'lat-warn', titulo: `Latência: ${rtt} ms (média)`, rtt, stale: false };
    return { texto: `${rtt} ms`, classe: 'lat-bad', titulo: `Latência: ${rtt} ms (alta)`, rtt, stale: false };
  }

  function atualizarBadgesLatencia() {
    metricasRede.forEach((m, pid) => {
      if (m.lastPongAt && (Date.now() - m.lastPongAt) > HEARTBEAT_STALE_MS) {
        m.stale = true;
      }
      const badge = document.querySelector(`#part-${CSS.escape(pid)} .ping-badge`);
      if (!badge) return;
      const info = calcularInfoLatencia(pid);
      if (!info) return;
      badge.textContent = info.texto;
      badge.className = `ping-badge ${info.classe}`;
      badge.title = info.titulo;
    });
    atualizarStatusConexao();
  }

  function atualizarBannerReconexao(visivel, texto = '', ehErro = false) {
    const box = document.getElementById('reconnect-banner');
    const txt = document.getElementById('reconnect-text');
    if (!box) return;
    if (!visivel) {
      box.classList.add('hidden');
      box.classList.remove('erro');
      return;
    }
    if (txt && texto) txt.textContent = texto;
    box.classList.toggle('erro', !!ehErro);
    box.classList.remove('hidden');
  }

  function cancelarReconexao() {
    if (reconectarTimer) { clearTimeout(reconectarTimer); reconectarTimer = null; }
    if (reconectarTimeout) { clearTimeout(reconectarTimeout); reconectarTimeout = null; }
    reconectando = false;
    tentativaReconexao = 0;
    atualizarBannerReconexao(false);
  }

  function limparParticipanteOrfaoPorNome(nome, novoPeerId) {
    const chave = normalizarNomePeer(nome);
    if (!chave) return false;
    let removeu = false;
    Object.entries(RPG.state.participantes || {}).forEach(([pid, info]) => {
      if (pid === novoPeerId || pid === peer.id) return;
      if (normalizarNomePeer(info && info.nome) !== chave) return;
      const connExist = conexoes.get(pid);
      if (!connExist || !connExist.open) {
        conexoes.delete(pid);
        metricasRede.delete(pid);
        limparChamada(pid);
        delete RPG.state.participantes[pid];
        if (RPG.state.playerLevels) delete RPG.state.playerLevels[pid];
        removeu = true;
      }
    });
    return removeu;
  }

  function atualizarBadgeRole() {
    if (RPG.permissions) {
      RPG.permissions.definirPapel(RPG.state.souMestre ? 'GM' : 'PLAYER');
      return;
    }
    const b = document.getElementById('role-badge');
    if (!b) return;
    if (RPG.state.souMestre) {
      b.textContent = '👑 Mestre';
      b.className = 'badge badge-gm';
    } else {
      b.textContent = '⚔️ Jogador';
      b.className = 'badge badge-player';
    }
    if (RPG.monsters) RPG.monsters.render();
    if (RPG.audio) RPG.audio.atualizarPermissoes();
  }

  function atualizarStatusConexao() {
    const el = document.getElementById('status-conexao');
    if (!el) return;
    const qtd = conexoes.size;
    if (reconectando && !RPG.state.souMestre) {
      el.textContent = `🟡 Conexão oscilou — reconectando (${tentativaReconexao}/${RECONNECT_BACKOFFS.length})...`;
      return;
    }
    if (qtd === 0) {
      el.textContent = RPG.state.souMestre ? 'Aguardando jogadores...' : 'Aguardando conexão...';
      return;
    }

    // Exibe selo discreto de latência ao lado do status da sala
    let latHtml = '';
    if (!RPG.state.souMestre && mestrePeerId) {
      const info = calcularInfoLatencia(mestrePeerId);
      if (info) {
        latHtml = ` <span class="ping-badge ${info.classe}" title="${RPG.esc(info.titulo)}">${RPG.esc(info.texto)}</span>`;
      }
    } else if (RPG.state.souMestre) {
      let piorInfo = null;
      conexoes.forEach((_, pid) => {
        const inf = calcularInfoLatencia(pid);
        if (!inf) return;
        if (!piorInfo || inf.stale || ((inf.rtt || 0) > (piorInfo.rtt || 0) && !piorInfo.stale)) {
          piorInfo = inf;
        }
      });
      if (piorInfo) {
        latHtml = ` <span class="ping-badge ${piorInfo.classe}" title="${RPG.esc(piorInfo.titulo)}">${RPG.esc(piorInfo.texto)}</span>`;
      }
    }
    el.innerHTML = `🟢 Conectado P2P (${qtd} ativa)${latHtml}`;
  }

  function buscarAvatarPorNome(nome) {
    if (!nome || !RPG.vtt || !RPG.vtt.obterSrcImagemToken) return null;
    const alvo = nome.trim().toLowerCase();
    const tok = Object.values(RPG.state.tokens || {}).find(
      (t) => t && t.nome && t.nome.trim().toLowerCase() === alvo && (t.imgHash || t.avatarUrl)
    );
    const info = tok ? RPG.vtt.obterSrcImagemToken(tok) : null;
    return info ? info.src : null;
  }

  function renderizarParticipantes() {
    const lista = document.getElementById('lista-participantes');
    if (!lista) return;
    lista.innerHTML = '';
    Object.entries(RPG.state.participantes).forEach(([id, info]) => {
      const ehLocal = (peer.id && id === peer.id) || (RPG.state.peerId && id === RPG.state.peerId);
      const div = document.createElement('div');
      div.id = 'part-' + id;
      div.className = 'participante';

      const topRow = document.createElement('div');
      topRow.className = 'participante-top';

      const inicial = (info.nome || '?')[0].toUpperCase();
      const icone = !info.naVoz ? '💤' : info.mutado ? '🔇' : '🎙️';

      const avatarEl = document.createElement('div');
      avatarEl.className = 'avatar';
      const avatarSrc = buscarAvatarPorNome(info.nome);
      if (avatarSrc) {
        const img = document.createElement('img');
        img.src = avatarSrc;
        img.alt = info.nome || '';
        img.onerror = () => { avatarEl.textContent = inicial; };
        avatarEl.appendChild(img);
      } else {
        avatarEl.textContent = inicial;
      }
      topRow.appendChild(avatarEl);

      const nomeSpan = document.createElement('span');
      nomeSpan.className = 'p-nome';
      nomeSpan.textContent = (info.nome || 'Jogador') + (ehLocal ? ' (você)' : '');
      topRow.appendChild(nomeSpan);

      if (info.transmitindoTela) {
        const liveBadge = document.createElement('span');
        liveBadge.className = 'live-badge';
        liveBadge.textContent = 'AO VIVO';
        liveBadge.title = `Transmitindo tela (${info.telaQualidade || 'ao vivo'})`;
        topRow.appendChild(liveBadge);
      }

      // Selo de latência (ms) para peers com canal direto (no Host: todos remotos; no Jogador: o Mestre)
      if (!ehLocal && (conexoes.has(id) || metricasRede.has(id))) {
        const lat = calcularInfoLatencia(id) || { texto: '···', classe: 'lat-wait', titulo: 'Medindo latência...' };
        const pingSpan = document.createElement('span');
        pingSpan.className = `ping-badge ${lat.classe}`;
        pingSpan.textContent = lat.texto;
        pingSpan.title = lat.titulo;
        topRow.appendChild(pingSpan);
      }

      const vozIcon = document.createElement('span');
      vozIcon.textContent = icone;
      topRow.appendChild(vozIcon);

      if (RPG.state.souMestre && !ehLocal) {
        const btnKick = document.createElement('button');
        btnKick.className = 'btn-kick';
        btnKick.title = 'Remover participante da sala';
        btnKick.textContent = '✖';
        btnKick.onclick = () => expulsarParticipante(id);
        topRow.appendChild(btnKick);
      }
      div.appendChild(topRow);

      // Controle individual de volume (0% a 200%) + mute local para cada peer remoto
      if (!ehLocal) {
        const pref = obterPrefVolumePeer(id, info.nome);
        const volRow = document.createElement('div');
        volRow.className = 'participante-vol-row';

        const btnMuteLocal = document.createElement('button');
        btnMuteLocal.type = 'button';
        btnMuteLocal.className = 'btn-peer-mute' + (pref.muted || pref.volume === 0 ? ' mutado' : '');
        btnMuteLocal.textContent = pref.muted || pref.volume === 0 ? '🔇' : '🔊';
        btnMuteLocal.title = pref.muted ? 'Desmutar este jogador localmente' : 'Mutar este jogador só para você';
        btnMuteLocal.onclick = () => alternarMuteLocalPeer(id);

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '200';
        slider.step = '5';
        slider.value = String(pref.volume);
        slider.className = 'peer-vol-slider' + (pref.volume > 100 ? ' boost' : '');
        slider.title = `Volume individual de ${info.nome || 'participante'} (0% a 200%)`;
        slider.oninput = () => {
          const val = Number(slider.value);
          definirVolumePeer(id, val, val === 0 ? true : false);
        };

        const lbl = document.createElement('span');
        lbl.className = 'peer-vol-label' + (!pref.muted && pref.volume > 100 ? ' boost' : '');
        lbl.textContent = pref.muted ? 'Mudo' : `${pref.volume}%`;

        volRow.appendChild(btnMuteLocal);
        volRow.appendChild(slider);
        volRow.appendChild(lbl);
        div.appendChild(volRow);

        // Garante aplicação do volume salvo por nome mesmo se o peer reconectou com novo ID
        aplicarGanhoPeer(id);
      }

      lista.appendChild(div);
    });
    if (RPG.vtt && RPG.vtt.atualizarOpcoesDonoToken) RPG.vtt.atualizarOpcoesDonoToken();
    if (RPG.levelup && RPG.levelup.renderPainelMestre) RPG.levelup.renderPainelMestre();
    if (RPG.groups && RPG.state.appMode === 'discord') {
      RPG.groups.renderCanais();
      RPG.groups.renderPalcoParticipantes();
      RPG.groups.renderFooterPerfil();
    }
  }

  function enviarParaTodos(pacote, ignorarPeerId = null) {
    conexoes.forEach((conn, pid) => {
      if (pid !== ignorarPeerId && conn.open) conn.send(pacote);
    });
  }

  function enviarParaPeer(peerId, pacote) {
    const conn = conexoes.get(peerId);
    if (conn && conn.open) conn.send(pacote);
  }

  function enviarParaMestre(pacote) {
    if (RPG.state.souMestre) return;
    if (mestrePeerId && conexoes.has(mestrePeerId)) {
      const conn = conexoes.get(mestrePeerId);
      if (conn.open) conn.send(pacote);
    }
  }

  function expulsarParticipante(peerId) {
    if (!RPG.state.souMestre || !peerId || peerId === peer.id) return;
    const conn = conexoes.get(peerId);
    if (conn && conn.open) {
      conn.send({ tipo: 'KICKED', motivo: 'Você foi removido da sala pelo Mestre.' });
      setTimeout(() => { try { conn.close(); } catch (e) {} }, 80);
    }
    conexoes.delete(peerId);
    metricasRede.delete(peerId);
    peersAprovados.delete(peerId);
    limparChamada(peerId);
    delete RPG.state.participantes[peerId];
    if (RPG.permissions) RPG.permissions.limparPedidosDePeer(peerId);
    atualizarStatusConexao();
    propagarSala();
    RPG.logSistema('Participante removido da sala.');
  }

  function enviarEstadoInicialParaConn(conn) {
    if (!conn || !conn.open) return;
    const temMapaCustom = !RPG.state.mapaPresetId && !!RPG.state.mapaDataUrl;
    conn.send({
      tipo: 'VTT_SYNC',
      tokens: RPG.state.tokens,
      fogEnabled: RPG.state.fogEnabled,
      fogRevealed: RPG.state.fogRevealed,
      templates: RPG.state.templates || [],
      iniciativa: RPG.state.iniciativa,
      iniciativaRodada: RPG.state.iniciativaRodada || 1,
      battleMode: !!RPG.state.battleMode,
      mapaPresetId: RPG.state.mapaPresetId || null,
      temMapaCustom,
      audio: RPG.state.audio
    });
    if (temMapaCustom) enviarImagemEmChunks('mapa', RPG.state.mapaDataUrl, '', conn);
    // Envia retratos de tokens em uso via chunks de 16KB (fora do VTT_SYNC)
    const hashesTokens = new Set(
      Object.values(RPG.state.tokens || {})
        .map((t) => t && t.imgHash)
        .filter(Boolean)
    );
    hashesTokens.forEach((h) => {
      if (RPG.state.tokenImages && RPG.state.tokenImages[h]) {
        enviarImagemEmChunks('token_img', RPG.state.tokenImages[h], h, conn);
      }
    });
    if (RPG.state.audio && RPG.state.audio.modo === 'local' && RPG.audio) {
      const pl = RPG.audio.getLocalPayload();
      if (pl) enviarAudioEmChunks(pl, conn);
    }
    if (RPG.state.appMode === 'discord' && RPG.groups && RPG.groups.obterSnapshotGrupo) {
      const snap = RPG.groups.obterSnapshotGrupo();
      if (snap) conn.send({ tipo: 'GROUP_SYNC', group: snap });
    }
    if (RPG.watchYt && RPG.watchYt.obterSnapshot) {
      const wtSnap = RPG.watchYt.obterSnapshot();
      if (wtSnap && wtSnap.open && wtSnap.videoId) {
        conn.send(Object.assign({ tipo: 'YT_LOAD' }, wtSnap));
      }
    }
  }

  function sincronizarEstadoCompletoParaTodos() {
    if (!RPG.state.souMestre) return 0;
    let qtd = 0;
    conexoes.forEach((conn) => {
      if (conn && conn.open) {
        enviarEstadoInicialParaConn(conn);
        qtd++;
      }
    });
    return qtd;
  }

  function decidirEntrada(peerId, aprovado) {
    if (!RPG.state.souMestre) return;
    const pend = pendentesConexoes.get(peerId);
    pendentesConexoes.delete(peerId);
    RPG.state.pendingJoinRequests = (RPG.state.pendingJoinRequests || []).filter((p) => p.peerId !== peerId);
    if (RPG.permissions) RPG.permissions.renderPedidosEntrada();
    if (!pend) return;

    const { conn, status } = pend;
    if (!aprovado) {
      if (conn.open) {
        conn.send({ tipo: 'KICKED', motivo: 'Entrada recusada pelo Mestre.' });
        setTimeout(() => { try { conn.close(); } catch (e) {} }, 80);
      }
      RPG.logSistema(`Entrada de ${status.nome} recusada.`);
      return;
    }

    conexoes.set(conn.peer, conn);
    peersAprovados.add(conn.peer);
    limparParticipanteOrfaoPorNome(status.nome, conn.peer);
    const chaveNome = normalizarNomePeer(status.nome);
    const ehReconexao = chaveNome && historicoNomesSala.has(chaveNome);
    if (chaveNome) historicoNomesSala.add(chaveNome);
    RPG.state.participantes[conn.peer] = status;
    metricasRede.set(conn.peer, { rtt: null, lastPongAt: Date.now(), stale: false });
    atualizarStatusConexao();
    enviarEstadoInicialParaConn(conn);
    propagarSala();
    setTimeout(() => { if (conn.open) conn.send({ tipo: 'NET_PING', ts: Date.now() }); }, 400);
    RPG.logSistema(ehReconexao ? `🔄 ${status.nome} reconectou à sala! Estado sincronizado.` : `✅ ${status.nome} entrou na sala!`);
  }

  // Envia Mapas, Handouts e Retratos de Tokens quebrados em chunks de 16KB com controle de fluxo
  async function enviarImagemEmChunks(canal, dataUrl, titulo = '', connUnica = null) {
    if (!dataUrl) return;
    const alvos = connUnica
      ? (connUnica.open ? [connUnica] : [])
      : Array.from(conexoes.values()).filter((c) => c.open);
    if (!alvos.length) return;

    const CHUNK = 16000;
    const total = Math.ceil(dataUrl.length / CHUNK);
    const transferId = canal + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const send = (msg) => {
      alvos.forEach((c) => { if (c.open) c.send(msg); });
    };

    send({ tipo: 'IMG_START', transferId, canal, titulo, total });
    for (let i = 0; i < total; i++) {
      send({ tipo: 'IMG_CHUNK', transferId, index: i, data: dataUrl.slice(i * CHUNK, (i + 1) * CHUNK) });
      if (total > 8 && (i % 8 === 7 || i === total - 1)) {
        let tentativas = 0;
        while (tentativas < 25 && alvos.some((c) => c.open && c.dataChannel && c.dataChannel.bufferedAmount > 512 * 1024)) {
          await new Promise((r) => setTimeout(r, 20));
          tentativas++;
        }
        await new Promise((r) => setTimeout(r, 8));
      }
    }
    send({ tipo: 'IMG_END', transferId });
  }

  // Envia arquivos de áudio local em chunks de 16KB com controle de fluxo do RTCDataChannel
  async function enviarAudioEmChunks(payload, connUnica = null) {
    if (!payload || !payload.buffer) return;
    const alvos = connUnica
      ? (connUnica.open ? [connUnica] : [])
      : Array.from(conexoes.values()).filter((c) => c.open);
    if (!alvos.length) return;

    const CHUNK = 16384; // 16KB
    const bytes = new Uint8Array(payload.buffer);
    const total = Math.ceil(bytes.byteLength / CHUNK);
    const transferId = payload.localId + '_' + Date.now();
    const enviar = (msg) => {
      alvos.forEach((c) => { if (c.open) c.send(msg); });
    };

    enviar({
      tipo: 'AUDIO_START',
      transferId,
      localId: payload.localId,
      nome: payload.nome,
      mime: payload.mime,
      total
    });

    for (let i = 0; i < total; i++) {
      const fatia = bytes.slice(i * CHUNK, (i + 1) * CHUNK).buffer;
      enviar({ tipo: 'AUDIO_CHUNK', transferId, index: i, data: fatia });

      if (i % 8 === 7 || i === total - 1) {
        const pct = Math.round(((i + 1) / total) * 100);
        if (RPG.audio && !connUnica) {
          RPG.audio.mostrarProgressoTransferencia(`Enviando trilha P2P: ${pct}%`);
        }
        // Aguarda drenagem do RTCDataChannel para evitar sobrecarga de buffer
        let tentativas = 0;
        while (tentativas < 25 && alvos.some((c) => c.open && c.dataChannel && c.dataChannel.bufferedAmount > 512 * 1024)) {
          await new Promise((r) => setTimeout(r, 25));
          tentativas++;
        }
        await new Promise((r) => setTimeout(r, 10));
      }
    }

    enviar({ tipo: 'AUDIO_END', transferId });
    if (RPG.audio && !connUnica) RPG.audio.mostrarProgressoTransferencia('');
  }

  function propagarSala() {
    enviarParaTodos({ tipo: 'SALA', participantes: RPG.state.participantes });
    renderizarParticipantes();
    audiosRemotos.forEach((_, pid) => aplicarGanhoPeer(pid));
    sincronizarChamadasVoz();
    sincronizarChamadasTela();
  }

  function atualizarMeuStatus() {
    const meuId = peer.id || RPG.state.peerId;
    if (!meuId) return;
    const prof = RPG.profile ? RPG.profile.getProfile() : null;
    const st = {
      nome: RPG.getNome(),
      naVoz: !!meuStream,
      mutado,
      voiceChannelId: RPG.state.appMode === 'discord' ? meuVoiceChannelId : '',
      avatar: (prof && prof.avatarDataUrl) ? prof.avatarDataUrl : '',
      transmitindoTela: !!minhaTelaStream,
      telaQualidade: minhaTelaMeta ? (minhaTelaMeta.qualityLabel || '') : ''
    };
    RPG.state.participantes[meuId] = st;
    if (RPG.state.souMestre) propagarSala();
    else {
      enviarParaTodos({ tipo: 'STATUS', peerId: meuId, ...st });
      renderizarParticipantes();
    }
  }

  async function processarPacote(pacote, connOrigem) {
    if (!pacote || !pacote.tipo) return;
    const peerRemetente = connOrigem ? connOrigem.peer : null;

    // Gate de autenticação de Grupo com senha (nunca recebe senha em texto puro — apenas prova criptográfica PBKDF2 + nonce)
    if (RPG.state.souMestre && peerRemetente && pendentesAuthGrupo.has(peerRemetente)) {
      if (pacote.tipo !== 'GROUP_AUTH_RESPONSE') return;
      const pendAuth = pendentesAuthGrupo.get(peerRemetente);
      const grupoAtivo = RPG.groups ? RPG.groups.getGrupoAtivo() : null;
      const storedHash = grupoAtivo && grupoAtivo.passwordRecord ? grupoAtivo.passwordRecord.hash : '';
      const ok = !!(storedHash && RPG.security && await RPG.security.verifyAuthProof(storedHash, pendAuth.nonce, pacote.proof));
      pendentesAuthGrupo.delete(peerRemetente);

      if (!ok) {
        if (connOrigem && connOrigem.open) {
          connOrigem.send({ tipo: 'GROUP_AUTH_RESULT', ok: false, motivo: 'Senha do grupo incorreta.' });
          setTimeout(() => { try { connOrigem.close(); } catch (e) {} }, 100);
        }
        return;
      }

      if (connOrigem && connOrigem.open) {
        connOrigem.send({ tipo: 'GROUP_AUTH_RESULT', ok: true });
      }
      conexoes.set(peerRemetente, connOrigem);
      peersAprovados.add(peerRemetente);
      metricasRede.set(peerRemetente, { rtt: null, lastPongAt: Date.now(), stale: false });
      const nomeLimpo = String(pacote.nome || 'Membro').slice(0, 60);
      limparParticipanteOrfaoPorNome(nomeLimpo, peerRemetente);
      RPG.state.participantes[peerRemetente] = {
        nome: nomeLimpo,
        naVoz: !!pacote.naVoz,
        mutado: !!pacote.mutado,
        voiceChannelId: String(pacote.voiceChannelId || '').slice(0, 48),
        avatar: String(pacote.avatar || '').slice(0, 60000)
      };
      atualizarStatusConexao();
      enviarEstadoInicialParaConn(connOrigem);
      propagarSala();
      setTimeout(() => { if (connOrigem.open) connOrigem.send({ tipo: 'NET_PING', ts: Date.now() }); }, 400);
      return;
    }

    // Se o peer ainda aguarda aprovação de entrada no Host, só aceita STATUS inicial
    if (RPG.state.souMestre && peerRemetente && pendentesConexoes.has(peerRemetente)) {
      if (pacote.tipo === 'STATUS') {
        const pend = pendentesConexoes.get(peerRemetente);
        pend.status = {
          nome: pacote.nome || 'Jogador',
          naVoz: !!pacote.naVoz,
          mutado: !!pacote.mutado,
          voiceChannelId: String(pacote.voiceChannelId || '').slice(0, 48),
          avatar: String(pacote.avatar || '').slice(0, 60000)
        };
        if (!RPG.state.pendingJoinRequests.some((p) => p.peerId === peerRemetente)) {
          RPG.state.pendingJoinRequests.push({ peerId: peerRemetente, nome: pend.status.nome });
        }
        if (RPG.permissions) RPG.permissions.renderPedidosEntrada();
        RPG.logSistema(`👤 ${pend.status.nome} solicitou entrada na sala.`);
      }
      return;
    }

    switch (pacote.tipo) {
      case 'GROUP_AUTH_CHALLENGE':
        if (!RPG.state.souMestre && RPG.groups && RPG.security) {
          RPG.groups.solicitarSenhaGrupoChallenge(pacote, async (senhaDigitada) => {
            if (senhaDigitada === null) {
              sairDaSala();
              return;
            }
            try {
              const proof = await RPG.security.computeAuthProof(
                senhaDigitada,
                pacote.salt,
                pacote.iterations,
                pacote.nonce
              );
              const prof = RPG.profile ? RPG.profile.getProfile() : null;
              if (connOrigem && connOrigem.open) {
                connOrigem.send({
                  tipo: 'GROUP_AUTH_RESPONSE',
                  proof,
                  nome: RPG.getNome(),
                  username: (prof && prof.username) || '',
                  naVoz: !!meuStream,
                  mutado,
                  voiceChannelId: meuVoiceChannelId,
                  avatar: (prof && prof.avatarDataUrl) || ''
                });
              }
            } catch (e) {
              if (RPG.groups) RPG.groups.notificarErroAuthGrupo('Erro ao calcular prova criptográfica.');
            }
          });
        }
        break;

      case 'GROUP_AUTH_RESULT':
        if (!RPG.state.souMestre && !pacote.ok) {
          desconexaoIntencional = true;
          cancelarReconexao();
          if (RPG.groups) RPG.groups.notificarErroAuthGrupo(pacote.motivo || 'Senha incorreta.');
          if (connOrigem) { try { connOrigem.close(); } catch (e) {} }
        }
        break;

      case 'GROUP_SYNC':
        if (!RPG.state.souMestre && RPG.groups && pacote.group) {
          RPG.groups.aplicarSnapshotGrupo(pacote.group);
        }
        break;

      case 'GROUP_CHANNELS_SYNC':
        // Validação real no Host: apenas o Dono altera canais do grupo
        if (RPG.state.souMestre) break;
        if (RPG.groups && Array.isArray(pacote.channels)) {
          RPG.groups.aplicarCanaisRemotos(pacote.channels);
        }
        break;

      case 'GROUP_CHAT':
        if (pacote.msg && RPG.groups) {
          RPG.groups.registrarMensagemCanal(pacote.msg, false);
          if (RPG.state.souMestre) {
            enviarParaTodos({ tipo: 'GROUP_CHAT', msg: pacote.msg }, peerRemetente);
          }
        }
        break;

      case 'SCREEN_START':
        if (pacote.meta && RPG.screenshare && RPG.screenshare.registrarAnuncioRemoto) {
          const origId = pacote.peerId || peerRemetente;
          if (origId) RPG.screenshare.registrarAnuncioRemoto(origId, pacote.meta);
        }
        if (RPG.state.souMestre) enviarParaTodos(pacote, peerRemetente);
        break;

      case 'SCREEN_STOP': {
        const origId = pacote.peerId || peerRemetente;
        if (origId) {
          if (chamadasTelaEntrada.has(origId)) {
            try { chamadasTelaEntrada.get(origId).close(); } catch (e) {}
            chamadasTelaEntrada.delete(origId);
          }
          if (RPG.state.participantes[origId]) {
            RPG.state.participantes[origId].transmitindoTela = false;
            RPG.state.participantes[origId].telaQualidade = '';
          }
          if (RPG.screenshare && RPG.screenshare.limparStreamRemota) {
            RPG.screenshare.limparStreamRemota(origId);
          }
          renderizarParticipantes();
        }
        if (RPG.state.souMestre) enviarParaTodos(pacote, peerRemetente);
        break;
      }

      case 'SCREEN_UNWATCH': {
        const viewerId = pacote.viewerId || peerRemetente;
        const meuId = peer.id || RPG.state.peerId;
        if (pacote.broadcasterId === meuId && viewerId) {
          espectadoresSemTela.add(viewerId);
          if (chamadasTelaSaida.has(viewerId)) {
            try { chamadasTelaSaida.get(viewerId).close(); } catch (e) {}
            chamadasTelaSaida.delete(viewerId);
          }
        } else if (RPG.state.souMestre && pacote.broadcasterId) {
          enviarParaPeer(pacote.broadcasterId, Object.assign({}, pacote, { viewerId }));
        }
        break;
      }

      case 'SCREEN_WATCH_REQ': {
        const viewerId = pacote.viewerId || peerRemetente;
        const meuId = peer.id || RPG.state.peerId;
        if (pacote.broadcasterId === meuId && viewerId) {
          espectadoresSemTela.delete(viewerId);
          if (minhaTelaStream && peerPodeReceberTela(viewerId)) {
            chamarTelaParaPeer(viewerId);
          }
        } else if (RPG.state.souMestre && pacote.broadcasterId) {
          enviarParaPeer(pacote.broadcasterId, Object.assign({}, pacote, { viewerId }));
        }
        break;
      }

      case 'YT_SYNC_REQUEST': {
        if (RPG.watchYt && RPG.watchYt.obterSnapshot) {
          const snap = RPG.watchYt.obterSnapshot();
          const canalPed = String(pacote.voiceChannelId || '');
          const mesmoCanal = RPG.state.appMode !== 'discord' || (snap.voiceChannelId && snap.voiceChannelId === canalPed);
          if (snap.open && snap.videoId && mesmoCanal && peerRemetente) {
            enviarParaPeer(peerRemetente, Object.assign({ tipo: 'YT_LOAD' }, snap));
          }
        }
        break;
      }

      case 'YT_LOAD':
      case 'YT_PLAY':
      case 'YT_PAUSE':
      case 'YT_SEEK':
      case 'YT_QUEUE_SYNC':
      case 'YT_CLOSE': {
        if (RPG.state.souMestre) {
          // Validação real no Host: no Modo RPG só o Mestre controla; no Modo Discord só se allowAllControl estiver ativo
          const stAtual = RPG.watchYt && RPG.watchYt.getState ? RPG.watchYt.getState() : null;
          const permitido = RPG.state.appMode === 'discord' && stAtual && stAtual.allowAllControl;
          if (!permitido) break;
          // Impede membro não-dono de alterar a própria flag allowAllControl
          const seguro = Object.assign({}, pacote);
          delete seguro.allowAllControl;
          if (RPG.watchYt) RPG.watchYt.receberPacoteP2P(seguro);
          enviarParaTodos(seguro, peerRemetente);
        } else if (RPG.watchYt) {
          RPG.watchYt.receberPacoteP2P(pacote);
        }
        break;
      }

      case 'NET_PING':
        if (connOrigem && connOrigem.open) {
          connOrigem.send({ tipo: 'NET_PONG', ts: pacote.ts });
        }
        if (peerRemetente) {
          const m = metricasRede.get(peerRemetente) || { rtt: null, lastPongAt: Date.now(), stale: false };
          m.lastPongAt = Date.now();
          m.stale = false;
          metricasRede.set(peerRemetente, m);
        }
        break;

      case 'NET_PONG':
        if (peerRemetente) {
          const ts = Number(pacote.ts);
          const rtt = Number.isFinite(ts) ? Math.max(1, Date.now() - ts) : null;
          metricasRede.set(peerRemetente, { rtt, lastPongAt: Date.now(), stale: false });
          atualizarBadgesLatencia();
        }
        break;

      case 'JOIN_PENDING':
        if (!RPG.state.souMestre) {
          const el = document.getElementById('status-conexao');
          if (el) el.textContent = '⏳ Aguardando aprovação do Mestre...';
          RPG.logSistema('⏳ Aguardando o Mestre aprovar sua entrada na sala...');
        }
        break;

      case 'KICKED':
        if (!RPG.state.souMestre) {
          desconexaoIntencional = true;
          cancelarReconexao();
          const mot = pacote.motivo || 'Você foi desconectado pelo Mestre.';
          const el = document.getElementById('status-conexao');
          if (el) el.textContent = '🔴 ' + mot;
          RPG.logSistema('🔴 ' + mot);
          if (connOrigem) { try { connOrigem.close(); } catch (e) {} }
        }
        break;

      case 'STATUS':
        if (RPG.state.souMestre && peerRemetente) {
          const nomeLimpo = String(pacote.nome || 'Jogador').slice(0, 60);
          const eraNovoPeer = !RPG.state.participantes[peerRemetente];
          limparParticipanteOrfaoPorNome(nomeLimpo, peerRemetente);
          const chaveNome = normalizarNomePeer(nomeLimpo);
          const ehReconexao = eraNovoPeer && (!!pacote.reconnecting || (chaveNome && historicoNomesSala.has(chaveNome)));
          if (chaveNome) historicoNomesSala.add(chaveNome);
          RPG.state.participantes[peerRemetente] = {
            nome: nomeLimpo,
            naVoz: !!pacote.naVoz,
            mutado: !!pacote.mutado,
            voiceChannelId: String(pacote.voiceChannelId || '').slice(0, 48),
            avatar: String(pacote.avatar || '').slice(0, 60000),
            transmitindoTela: !!pacote.transmitindoTela,
            telaQualidade: String(pacote.telaQualidade || '').slice(0, 30)
          };
          if (ehReconexao && connOrigem && connOrigem.open) {
            enviarEstadoInicialParaConn(connOrigem);
            const msgRec = { tipo: 'chat', autor: '🔄 Sistema', texto: `${nomeLimpo} reconectou à sala! Estado sincronizado.` };
            RPG.mostrarNoChat(msgRec);
            enviarParaTodos(msgRec, peerRemetente);
          }
          propagarSala();
        }
        break;

      case 'SALA':
        if (!RPG.state.souMestre) {
          RPG.state.participantes = pacote.participantes;
          renderizarParticipantes();
          audiosRemotos.forEach((_, pid) => aplicarGanhoPeer(pid));
          sincronizarChamadasVoz();
          sincronizarChamadasTela();
        }
        break;

      case 'chat':
      case 'dado':
      case 'magia':
        RPG.mostrarNoChat(pacote);
        if (pacote.tipo === 'dado' && pacote.rollData && RPG.dice3d && RPG.dice3d.mostrarResultadoRemoto) {
          RPG.dice3d.mostrarResultadoRemoto(pacote.rollData);
        }
        if (RPG.state.souMestre) enviarParaTodos(pacote, peerRemetente);
        break;

      case 'dado_gm':
        if (RPG.state.souMestre) {
          RPG.mostrarNoChat(pacote);
          if (pacote.rollData && RPG.dice3d && RPG.dice3d.mostrarResultadoRemoto) {
            RPG.dice3d.mostrarResultadoRemoto(pacote.rollData);
          }
        }
        break;

      case 'VTT_SYNC':
        if (RPG.state.souMestre) break; // Apenas Host define estado inicial
        RPG.state.tokens = pacote.tokens;
        RPG.state.fogEnabled = pacote.fogEnabled;
        RPG.state.fogRevealed = pacote.fogRevealed || [];
        RPG.state.templates = Array.isArray(pacote.templates) ? pacote.templates : [];
        RPG.state.iniciativa = pacote.iniciativa || [];
        RPG.state.iniciativaRodada = Math.max(1, Number(pacote.iniciativaRodada) || 1);
        RPG.state.battleMode = !!pacote.battleMode;
        document.getElementById('chk-fog').checked = RPG.state.fogEnabled;
        if (RPG.vtt) {
          if (pacote.mapaPresetId) RPG.vtt.carregarMapaPreset(pacote.mapaPresetId);
          else if (!pacote.temMapaCustom) RPG.vtt.limparMapa();
          else RPG.vtt.desenhar();
        }
        if (RPG.initiative) RPG.initiative.aplicarSincronizacao(RPG.state.iniciativa, RPG.state.iniciativaRodada);
        else if (RPG.compendium) RPG.compendium.renderGM();
        if (pacote.audio && RPG.audio) RPG.audio.aplicarEstado(pacote.audio, true);
        if (RPG.permissions) RPG.permissions.aplicarPermissoesUI();
        break;

      case 'BATTLE_MODE':
        if (!RPG.state.souMestre && RPG.permissions) {
          RPG.permissions.definirModoBatalha(!!pacote.enabled, false);
        }
        break;

      case 'ACTION_REQUEST':
        if (RPG.state.souMestre && RPG.permissions) {
          RPG.permissions.receberPedidoNoHost(pacote.request, peerRemetente);
        }
        break;

      case 'ACTION_CANCEL':
        if (RPG.state.souMestre && RPG.permissions) {
          RPG.permissions.cancelarPedidoNoHost(pacote.requestId, peerRemetente);
        }
        break;

      case 'ACTION_DECISION':
        if (!RPG.state.souMestre && RPG.permissions) {
          RPG.permissions.receberDecisao(pacote);
        }
        break;

      case 'MAP_PRESET':
        if (RPG.state.souMestre) break; // Validação real no Host: jogador não troca mapa
        if (RPG.vtt) {
          if (pacote.presetId) {
            RPG.vtt.carregarMapaPreset(pacote.presetId);
            const meta = RPG.presetMaps && RPG.presetMaps.obterPreset(pacote.presetId);
            RPG.logSistema(`🗺️ Terreno sincronizado: ${meta ? meta.nome : pacote.presetId}`);
          } else {
            RPG.vtt.limparMapa();
          }
        }
        break;

      case 'AUDIO_STATE':
        if (!RPG.state.souMestre && RPG.audio) {
          RPG.audio.aplicarEstado(pacote.audio, false);
        }
        break;

      case 'AUDIO_START':
        if (!RPG.state.souMestre) {
          buffersAudio.set(pacote.transferId, {
            localId: pacote.localId,
            nome: pacote.nome,
            mime: pacote.mime || 'audio/mpeg',
            total: pacote.total || 0,
            recebidos: 0,
            chunks: new Array(pacote.total || 0)
          });
          if (RPG.audio) RPG.audio.mostrarProgressoTransferencia(`Recebendo trilha: 0%`);
        }
        break;

      case 'AUDIO_CHUNK':
        if (!RPG.state.souMestre) {
          const ba = buffersAudio.get(pacote.transferId);
          if (ba) {
            ba.chunks[pacote.index] = (
              pacote.data instanceof Blob ||
              pacote.data instanceof Uint8Array ||
              pacote.data instanceof ArrayBuffer
            ) ? pacote.data : new Uint8Array(pacote.data);
            ba.recebidos++;
            if (RPG.audio && ba.total > 0 && (ba.recebidos % 8 === 0 || ba.recebidos === ba.total)) {
              const pct = Math.round((ba.recebidos / ba.total) * 100);
              RPG.audio.mostrarProgressoTransferencia(`Recebendo trilha: ${pct}%`);
            }
          }
        }
        break;

      case 'AUDIO_END':
        if (!RPG.state.souMestre) {
          const ba = buffersAudio.get(pacote.transferId);
          if (ba) {
            buffersAudio.delete(pacote.transferId);
            const validos = ba.chunks.filter(Boolean);
            const blob = new Blob(validos, { type: ba.mime });
            if (RPG.audio) RPG.audio.receberAudioLocal(ba.localId, ba.nome, ba.mime, blob);
          }
        }
        break;

      case 'TOKEN_UPSERT': {
        if (!pacote.token || !pacote.token.id) break;
        if (RPG.state.souMestre) {
          // Validação real no Host: jogador NÃO pode criar tokens, mexer em monstros/NPCs ou alterar dono/tipo/escala
          const existente = RPG.state.tokens[pacote.token.id];
          if (!existente || !RPG.permissions || !RPG.permissions.podeControlarToken(existente, peerRemetente)) {
            break;
          }
          const seguro = Object.assign({}, existente, {
            nome: pacote.token.nome || existente.nome,
            hp: Number(pacote.token.hp) || 0,
            hpMax: Number(pacote.token.hpMax) || 0,
            cor: pacote.token.cor || existente.cor,
            imgHash: pacote.token.imgHash || '',
            avatarUrl: pacote.token.avatarUrl || '',
            conditions: Array.isArray(existente.conditions) ? existente.conditions : []
          });
          // No Modo Batalha, posição só muda após aprovação do Mestre
          if (!RPG.state.battleMode) {
            if (typeof pacote.token.x === 'number') seguro.x = pacote.token.x;
            if (typeof pacote.token.y === 'number') seguro.y = pacote.token.y;
          }
          RPG.state.tokens[existente.id] = seguro;
          if (seguro.imgHash && !(RPG.state.tokenImages && RPG.state.tokenImages[seguro.imgHash])) {
            if (connOrigem && connOrigem.open) connOrigem.send({ tipo: 'TOKEN_IMG_REQ', hash: seguro.imgHash });
          }
          RPG.saveLocal();
          if (RPG.vtt) { RPG.vtt.sincronizarPainelToken(); RPG.vtt.desenhar(); }
          renderizarParticipantes();
          if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
          enviarParaTodos({ tipo: 'TOKEN_UPSERT', token: seguro }, peerRemetente);
          break;
        }

        // Lado do Jogador recebendo atualização autoritativa do Host
        RPG.state.tokens[pacote.token.id] = pacote.token;
        if (pacote.token.imgHash && !(RPG.state.tokenImages && RPG.state.tokenImages[pacote.token.imgHash])) {
          if (connOrigem && connOrigem.open) {
            connOrigem.send({ tipo: 'TOKEN_IMG_REQ', hash: pacote.token.imgHash });
          }
        }
        if (RPG.vtt) {
          RPG.vtt.sincronizarPainelToken();
          RPG.vtt.desenhar();
        }
        renderizarParticipantes();
        if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
        break;
      }

      case 'TOKEN_IMG_REQ':
        if (pacote.hash && RPG.state.tokenImages && RPG.state.tokenImages[pacote.hash]) {
          enviarImagemEmChunks('token_img', RPG.state.tokenImages[pacote.hash], pacote.hash, connOrigem);
        }
        break;

      case 'TOKEN_MOVE': {
        const alvoTok = RPG.state.tokens[pacote.id];
        if (!alvoTok) break;
        if (RPG.state.souMestre) {
          // Validação real no Host: bloqueia movimento de monstros/NPCs, tokens alheios ou qualquer movimento direto no Modo Batalha
          if (RPG.state.battleMode || !RPG.permissions || !RPG.permissions.podeControlarToken(alvoTok, peerRemetente)) {
            break;
          }
          alvoTok.x = pacote.x;
          alvoTok.y = pacote.y;
          RPG.saveLocal();
          if (RPG.vtt) RPG.vtt.desenhar();
          enviarParaTodos(pacote, peerRemetente);
          break;
        }
        alvoTok.x = pacote.x;
        alvoTok.y = pacote.y;
        if (RPG.vtt) RPG.vtt.desenhar();
        break;
      }

      case 'TOKEN_DELETE':
        if (RPG.state.souMestre) break; // Validação real no Host: apenas Mestre exclui tokens
        delete RPG.state.tokens[pacote.id];
        if (RPG.vtt) {
          RPG.vtt.sincronizarPainelToken();
          RPG.vtt.desenhar();
        }
        renderizarParticipantes();
        if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
        break;

      case 'TOKEN_CONDITIONS':
        if (RPG.state.souMestre) {
          if (RPG.conditions) RPG.conditions.receberDoPeerNoHost(pacote, peerRemetente);
        } else if (RPG.conditions) {
          RPG.conditions.receberDoHost(pacote);
        }
        break;

      case 'FOG_UPDATE':
        if (RPG.state.souMestre) break; // Validação real no Host: apenas Mestre controla névoa
        RPG.state.fogEnabled = pacote.fogEnabled;
        RPG.state.fogRevealed = pacote.fogRevealed;
        document.getElementById('chk-fog').checked = RPG.state.fogEnabled;
        if (RPG.vtt) RPG.vtt.desenhar();
        break;

      case 'FOG_ADD':
        if (RPG.state.souMestre || !pacote.circle) break;
        RPG.state.fogEnabled = pacote.fogEnabled !== false;
        RPG.state.fogRevealed.push(pacote.circle);
        document.getElementById('chk-fog').checked = RPG.state.fogEnabled;
        if (RPG.vtt) RPG.vtt.desenhar();
        break;

      case 'TEMPLATE_ADD': {
        const tpl = pacote.template;
        if (!tpl || typeof tpl !== 'object') break;
        const formasValidas = new Set(['cone', 'esfera', 'cubo', 'linha']);
        if (!formasValidas.has(tpl.forma)) break;
        const seguro = {
          id: String(tpl.id || ('tpl_' + Date.now() + '_' + Math.floor(Math.random() * 1000))).slice(0, 64),
          forma: tpl.forma,
          metros: Math.max(1.5, Math.min(60, Number(tpl.metros) || 6)),
          larguraMetros: Math.max(1.5, Math.min(30, Number(tpl.larguraMetros) || 1.5)),
          x: Number(tpl.x) || 0,
          y: Number(tpl.y) || 0,
          angle: Number.isFinite(Number(tpl.angle)) ? Number(tpl.angle) : 0,
          cor: /^#[0-9a-fA-F]{6}$/.test(String(tpl.cor || '')) ? tpl.cor : '#f97316',
          label: String(tpl.label || 'Área').slice(0, 48),
          autor: String(
            (RPG.state.souMestre && peerRemetente && RPG.state.participantes[peerRemetente] && RPG.state.participantes[peerRemetente].nome)
            || tpl.autor || 'Mesa'
          ).slice(0, 48)
        };
        if (RPG.vtt && RPG.vtt.adicionarTemplateRemoto) {
          RPG.vtt.adicionarTemplateRemoto(seguro);
        } else {
          RPG.state.templates = RPG.state.templates || [];
          RPG.state.templates.push(seguro);
        }
        if (RPG.state.souMestre) {
          enviarParaTodos({ tipo: 'TEMPLATE_ADD', template: seguro }, peerRemetente);
        }
        break;
      }

      case 'TEMPLATE_CLEAR':
        if (RPG.vtt && RPG.vtt.limparTemplates) {
          RPG.vtt.limparTemplates(false);
        } else {
          RPG.state.templates = [];
        }
        if (RPG.state.souMestre) {
          enviarParaTodos({ tipo: 'TEMPLATE_CLEAR' }, peerRemetente);
        }
        break;

      case 'MAP_PING': {
        const p = pacote.ping;
        if (!p || !Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) break;
        const pingSeguro = {
          x: Number(p.x),
          y: Number(p.y),
          cor: /^#[0-9a-fA-F]{6}$/.test(String(p.cor || '')) ? p.cor : '#fbbf24',
          autor: String(
            (RPG.state.souMestre && peerRemetente && RPG.state.participantes[peerRemetente] && RPG.state.participantes[peerRemetente].nome)
            || p.autor || 'Jogador'
          ).slice(0, 48)
        };
        if (RPG.vtt && RPG.vtt.receberPing) {
          RPG.vtt.receberPing(pingSeguro);
        }
        if (RPG.state.souMestre) {
          enviarParaTodos({ tipo: 'MAP_PING', ping: pingSeguro }, peerRemetente);
        }
        break;
      }

      case 'INITIATIVE_SYNC':
        if (RPG.state.souMestre) break; // Validação real no Host: apenas Mestre gerencia a iniciativa oficial
        if (RPG.initiative) {
          RPG.initiative.aplicarSincronizacao(pacote.iniciativa || [], pacote.rodada || 1);
        } else {
          RPG.state.iniciativa = pacote.iniciativa || [];
          RPG.state.iniciativaRodada = Math.max(1, Number(pacote.rodada) || 1);
          if (RPG.compendium) RPG.compendium.renderGM();
        }
        break;

      case 'INITIATIVE_ROLL':
        // Permite que o Jogador envie sua rolagem da Ficha para o Host adicionar na ordem oficial
        if (RPG.state.souMestre && Number.isFinite(Number(pacote.valor))) {
          const nomeSeguro = (String(pacote.nome || '').trim())
            || (RPG.state.participantes[peerRemetente] && RPG.state.participantes[peerRemetente].nome)
            || 'Jogador';
          if (RPG.initiative) {
            RPG.initiative.adicionarUm(nomeSeguro, Number(pacote.valor), { ownerPeerId: peerRemetente || '' });
          } else if (RPG.compendium) {
            RPG.compendium.adicionarIniciativa(nomeSeguro, Number(pacote.valor));
          }
        }
        break;

      case 'END_TURN_NOTICE': {
        if (RPG.state.souMestre) {
          // Host valida o remetente real e apenas anuncia/destaca o fim do turno (não avança sozinho)
          const nomeJog = (peerRemetente && RPG.state.participantes[peerRemetente] && RPG.state.participantes[peerRemetente].nome)
            || String(pacote.playerName || 'Jogador').slice(0, 60);
          const nomeChar = String(pacote.tokenName || nomeJog).slice(0, 60);
          if (RPG.initiative && RPG.initiative.marcarFimDeTurno) {
            RPG.initiative.marcarFimDeTurno(nomeChar, nomeJog, peerRemetente || '');
          }
          const chatPkt = {
            tipo: 'chat',
            autor: '🏁 Fim do Turno',
            texto: `${nomeChar} (${nomeJog}) terminou sua vez!`
          };
          RPG.mostrarNoChat(chatPkt);
          enviarParaTodos(chatPkt);
          enviarParaTodos({ tipo: 'END_TURN_NOTICE', tokenName: nomeChar, playerName: nomeJog, peerId: peerRemetente || '' }, peerRemetente);
        } else if (RPG.initiative && RPG.initiative.marcarFimDeTurno) {
          RPG.initiative.marcarFimDeTurno(pacote.tokenName, pacote.playerName, pacote.peerId || '');
        }
        break;
      }

      case 'LEVEL_GRANT':
        // Segurança P2P: Host ignora qualquer tentativa de alteração de nível vinda de jogadores
        if (RPG.state.souMestre) break;
        if (RPG.levelup) RPG.levelup.receberLiberacaoNivel(pacote.targetLevel);
        break;

      case 'LEVEL_REVERT':
        // Segurança P2P: Host ignora qualquer reversão vinda de jogadores
        if (RPG.state.souMestre) break;
        if (RPG.levelup) RPG.levelup.aplicarReducaoNivelLocal();
        break;

      case 'LEVEL_REPORT':
        if (RPG.state.souMestre && peerRemetente && pacote.info) {
          RPG.state.playerLevels = RPG.state.playerLevels || {};
          const anterior = RPG.state.playerLevels[peerRemetente];
          const nivelInformado = Math.max(1, Math.min(20, Number(pacote.info.nivel) || 1));
          let nivelSeguro = nivelInformado;
          let pendingTargetSeguro = anterior ? (anterior.pendingTarget || null) : null;

          // Validação real no Host: impede que um jogador eleve o próprio nível sem liberação ativa do Mestre
          if (anterior) {
            if (nivelInformado > anterior.nivel) {
              if (anterior.pendingTarget && nivelInformado <= anterior.pendingTarget) {
                nivelSeguro = nivelInformado;
                if (nivelSeguro >= anterior.pendingTarget) pendingTargetSeguro = null;
              } else {
                nivelSeguro = anterior.nivel;
              }
            } else if (nivelInformado < anterior.nivel) {
              // Aceita redução apenas quando alinhada com reversão autorizada ou snapshot do próprio jogador
              nivelSeguro = nivelInformado;
            }
          }

          RPG.state.playerLevels[peerRemetente] = {
            nivel: nivelSeguro,
            nomePersonagem: String(pacote.info.nomePersonagem || '').slice(0, 60),
            classeId: String(pacote.info.classeId || ''),
            pendingTarget: pendingTargetSeguro
          };
          if (RPG.levelup) RPG.levelup.renderPainelMestre();
        }
        break;

      case 'IMG_START':
        // Host bloqueia mapas e handouts vindos de jogadores (permite apenas retrato de token)
        if (RPG.state.souMestre && pacote.canal !== 'token_img') break;
        buffersImg.set(pacote.transferId, { canal: pacote.canal, titulo: pacote.titulo, chunks: new Array(pacote.total) });
        if (RPG.state.souMestre) enviarParaTodos(pacote, peerRemetente);
        break;

      case 'IMG_CHUNK': {
        const b = buffersImg.get(pacote.transferId);
        if (!b) break;
        b.chunks[pacote.index] = pacote.data;
        if (RPG.state.souMestre) enviarParaTodos(pacote, peerRemetente);
        break;
      }

      case 'IMG_END': {
        const b = buffersImg.get(pacote.transferId);
        if (!b) break;
        const dataUrl = b.chunks.join('');
        buffersImg.delete(pacote.transferId);
        if (b.canal === 'mapa' && RPG.vtt && !RPG.state.souMestre) {
          RPG.vtt.carregarMapaDataUrl(dataUrl);
          RPG.logSistema('Mapa sincronizado!');
        } else if (b.canal === 'handout' && RPG.vtt && !RPG.state.souMestre) {
          RPG.vtt.abrirHandout(dataUrl, b.titulo);
        } else if (b.canal === 'token_img' && RPG.vtt && RPG.vtt.receberImagemToken) {
          RPG.vtt.receberImagemToken(b.titulo, dataUrl);
        }
        if (RPG.state.souMestre) enviarParaTodos(pacote, peerRemetente);
        break;
      }
    }
  }

  function restaurarModoMestre(motivo = '') {
    if (conectandoTimer) { clearTimeout(conectandoTimer); conectandoTimer = null; }
    cancelarReconexao();
    tentativaConexaoAtiva = false;
    jaConectouAoMestre = false;
    desconexaoIntencional = false;
    mestrePeerId = null;
    conexoes.forEach((c) => { try { c.close(); } catch (e) {} });
    conexoes.clear();
    metricasRede.clear();
    chamadas.forEach((c) => { try { c.close(); } catch (e) {} });
    chamadas.clear();
    Array.from(audiosRemotos.keys()).forEach((pid) => limparChamada(pid));

    RPG.state.souMestre = true;
    RPG.state.role = 'GM';
    RPG.state.battleMode = false;
    RPG.state.myPendingAction = null;
    RPG.state.participantes = {};
    if (peer.id) {
      RPG.state.participantes[peer.id] = { nome: RPG.getNome(), naVoz: !!meuStream, mutado };
    }
    atualizarBadgeRole();
    atualizarStatusConexao();
    renderizarParticipantes();
    if (RPG.initiative && RPG.initiative.renderBarraVTT) RPG.initiative.renderBarraVTT();
    if (RPG.vtt) RPG.vtt.desenhar();
    if (motivo) RPG.logSistema(motivo);
  }

  function sairDaSala() {
    if (RPG.state.souMestre && !tentativaConexaoAtiva && !reconectando) return;
    desconexaoIntencional = true;
    restaurarModoMestre('🚪 Você saiu da sala e voltou ao modo Mestre (Host).');
  }

  function executarTentativaReconexao() {
    if (RPG.state.souMestre || !mestrePeerId || desconexaoIntencional) {
      cancelarReconexao();
      return;
    }
    if (conexoes.has(mestrePeerId) && conexoes.get(mestrePeerId).open) {
      cancelarReconexao();
      return;
    }
    if (peerDisponivel && peer.disconnected && !peer.destroyed && typeof peer.reconnect === 'function') {
      try { peer.reconnect(); } catch (e) {}
    }

    atualizarBannerReconexao(
      true,
      `⚠️ Conexão oscilou — reconectando (${tentativaReconexao}/${RECONNECT_BACKOFFS.length})...`,
      false
    );
    atualizarStatusConexao();

    try {
      const conn = peer.connect(mestrePeerId);
      if (!conn) {
        agendarReconexaoMestre(false);
        return;
      }
      configurarConexao(conn, true);
      if (reconectarTimeout) clearTimeout(reconectarTimeout);
      reconectarTimeout = setTimeout(() => {
        if (reconectando && (!conexoes.has(mestrePeerId) || !conexoes.get(mestrePeerId).open)) {
          try { conn.close(); } catch (e) {}
          agendarReconexaoMestre(false);
        }
      }, 8000);
    } catch (e) {
      agendarReconexaoMestre(false);
    }
  }

  function agendarReconexaoMestre(imediato = false) {
    if (RPG.state.souMestre || !mestrePeerId || desconexaoIntencional) return;
    if (reconectarTimer) { clearTimeout(reconectarTimer); reconectarTimer = null; }
    if (reconectarTimeout) { clearTimeout(reconectarTimeout); reconectarTimeout = null; }

    reconectando = true;
    if (imediato) {
      tentativaReconexao = tentativaReconexao >= RECONNECT_BACKOFFS.length ? 1 : tentativaReconexao + 1;
      executarTentativaReconexao();
      return;
    }

    if (tentativaReconexao >= RECONNECT_BACKOFFS.length) {
      atualizarBannerReconexao(
        true,
        '🔴 Conexão perdida após 5 tentativas. Clique em "Reconectar agora" ou saia da sala.',
        true
      );
      const el = document.getElementById('status-conexao');
      if (el) el.textContent = '🔴 Desconectado do Mestre';
      return;
    }

    const delay = RECONNECT_BACKOFFS[tentativaReconexao];
    tentativaReconexao++;
    const seg = Math.round(delay / 1000);
    atualizarBannerReconexao(
      true,
      `⚠️ Conexão oscilou — reconectando (${tentativaReconexao}/${RECONNECT_BACKOFFS.length} em ${seg}s)...`,
      false
    );
    atualizarStatusConexao();
    reconectarTimer = setTimeout(() => {
      reconectarTimer = null;
      executarTentativaReconexao();
    }, delay);
  }

  function reconectarAgora() {
    if (RPG.state.souMestre || !mestrePeerId) return;
    desconexaoIntencional = false;
    if (tentativaReconexao >= RECONNECT_BACKOFFS.length) tentativaReconexao = 0;
    RPG.logSistema('🔄 Tentando reconectar ao Mestre agora...');
    agendarReconexaoMestre(true);
  }

  function configurarConexao(conn, ehTentativaReconexao = false) {
    if (!conn) return;
    let abriu = false;

    conn.on('open', () => {
      abriu = true;
      if (conectandoTimer) { clearTimeout(conectandoTimer); conectandoTimer = null; }
      const estavaReconectando = reconectando || ehTentativaReconexao;
      cancelarReconexao();
      tentativaConexaoAtiva = false;

      if (!RPG.state.souMestre) {
        jaConectouAoMestre = true;
        conexoes.set(conn.peer, conn);
        metricasRede.set(conn.peer, { rtt: null, lastPongAt: Date.now(), stale: false });
        atualizarStatusConexao();
        RPG.logSistema(estavaReconectando ? '🔄 Reconectado à mesa do Mestre!' : 'Conexão P2P ativa!');
        const prof = RPG.profile ? RPG.profile.getProfile() : null;
        conn.send({
          tipo: 'STATUS',
          peerId: peer.id,
          nome: RPG.getNome(),
          naVoz: !!meuStream,
          mutado,
          voiceChannelId: RPG.state.appMode === 'discord' ? meuVoiceChannelId : '',
          avatar: (prof && prof.avatarDataUrl) || '',
          reconnecting: estavaReconectando
        });
        if (RPG.levelup) RPG.levelup.reportarNivelLocal();
        setTimeout(() => { if (conn.open) conn.send({ tipo: 'NET_PING', ts: Date.now() }); }, 400);
      } else if (RPG.state.appMode === 'discord' && RPG.groups && RPG.groups.getGrupoAtivo() && RPG.groups.getGrupoAtivo().hasPassword && RPG.groups.getGrupoAtivo().passwordRecord) {
        // Grupo protegido por senha: envia desafio criptográfico com salt + nonce (sem senha em texto puro!)
        const grp = RPG.groups.getGrupoAtivo();
        const nonce = RPG.security ? RPG.security.generateNonce() : String(Date.now());
        pendentesAuthGrupo.set(conn.peer, { conn, nonce, groupId: grp.id });
        conn.send({
          tipo: 'GROUP_AUTH_CHALLENGE',
          groupName: grp.name,
          groupIcon: grp.icon,
          salt: grp.passwordRecord.salt,
          iterations: grp.passwordRecord.iterations,
          nonce
        });
      } else if (RPG.state.requireJoinApproval && !peersAprovados.has(conn.peer)) {
        pendentesConexoes.set(conn.peer, { conn, status: { nome: 'Jogador', naVoz: false, mutado: false } });
        conn.send({ tipo: 'JOIN_PENDING' });
      } else {
        conexoes.set(conn.peer, conn);
        peersAprovados.add(conn.peer);
        metricasRede.set(conn.peer, { rtt: null, lastPongAt: Date.now(), stale: false });
        atualizarStatusConexao();
        RPG.logSistema('Conexão P2P ativa!');
        enviarEstadoInicialParaConn(conn);
        setTimeout(() => { if (conn.open) conn.send({ tipo: 'NET_PING', ts: Date.now() }); }, 400);
      }
    });

    conn.on('data', (pacote) => processarPacote(pacote, conn));
    conn.on('error', () => {
      if (!abriu && !RPG.state.souMestre && conn.peer === mestrePeerId) {
        if (jaConectouAoMestre && !desconexaoIntencional) {
          agendarReconexaoMestre(false);
        } else {
          restaurarModoMestre('❌ Falha ao conectar à sala do Mestre. Você voltou ao modo Mestre.');
        }
      }
    });
    conn.on('close', () => {
      pendentesConexoes.delete(conn.peer);
      pendentesAuthGrupo.delete(conn.peer);
      if (RPG.state.pendingJoinRequests) {
        RPG.state.pendingJoinRequests = RPG.state.pendingJoinRequests.filter((p) => p.peerId !== conn.peer);
        if (RPG.permissions) RPG.permissions.renderPedidosEntrada();
      }
      const eraMestre = !RPG.state.souMestre && conn.peer === mestrePeerId;
      if (conexoes.get(conn.peer) === conn) {
        conexoes.delete(conn.peer);
      }
      metricasRede.delete(conn.peer);
      limparChamada(conn.peer);
      if (chamadasTelaSaida.has(conn.peer)) {
        try { chamadasTelaSaida.get(conn.peer).close(); } catch (e) {}
        chamadasTelaSaida.delete(conn.peer);
      }
      if (chamadasTelaEntrada.has(conn.peer)) {
        try { chamadasTelaEntrada.get(conn.peer).close(); } catch (e) {}
        chamadasTelaEntrada.delete(conn.peer);
      }
      if (RPG.screenshare && RPG.screenshare.limparStreamRemota) {
        RPG.screenshare.limparStreamRemota(conn.peer);
      }
      atualizarStatusConexao();
      if (RPG.state.souMestre) {
        delete RPG.state.participantes[conn.peer];
        if (RPG.state.playerLevels) delete RPG.state.playerLevels[conn.peer];
        if (RPG.permissions) RPG.permissions.limparPedidosDePeer(conn.peer);
        propagarSala();
        if (RPG.levelup) RPG.levelup.renderPainelMestre();
        RPG.logSistema('Um participante saiu.');
      } else if (eraMestre && desconexaoIntencional) {
        return;
      } else if (eraMestre && !abriu && tentativaConexaoAtiva && !jaConectouAoMestre) {
        restaurarModoMestre('❌ Não foi possível conectar ao ID informado. Você voltou ao modo Mestre.');
      } else if (eraMestre && jaConectouAoMestre) {
        if (!reconectando) {
          RPG.logSistema('⚠️ Conexão com o Mestre oscilou — tentando reconectar automaticamente...');
        }
        agendarReconexaoMestre(false);
      } else if (eraMestre) {
        RPG.logSistema('Conexão com o Mestre encerrada. Use "🚪 Sair" para voltar ao modo Mestre.');
      }
    });
  }

  function conectarEm(idMestre) {
    if (!idMestre || idMestre === peer.id) return;
    if (!peerDisponivel || !peer.id) {
      RPG.logSistema('Rede P2P indisponível no momento. Verifique sua conexão.');
      return;
    }

    // Fecha conexões antigas antes de tentar conectar ao novo Mestre
    if (conectandoTimer) { clearTimeout(conectandoTimer); conectandoTimer = null; }
    cancelarReconexao();
    desconexaoIntencional = false;
    jaConectouAoMestre = false;
    conexoes.forEach((c) => { try { c.close(); } catch (e) {} });
    conexoes.clear();
    metricasRede.clear();

    RPG.state.souMestre = false;
    RPG.state.role = 'PLAYER';
    mestrePeerId = idMestre;
    tentativaConexaoAtiva = true;
    atualizarBadgeRole();

    const statusEl = document.getElementById('status-conexao');
    if (statusEl) statusEl.textContent = '⏳ Conectando à mesa do Mestre...';
    RPG.logSistema('Conectando à mesa do Mestre...');

    const conn = peer.connect(idMestre);
    configurarConexao(conn, false);

    // Timeout de segurança: restaura modo Mestre se o ID não responder
    conectandoTimer = setTimeout(() => {
      if (tentativaConexaoAtiva && !conexoes.has(idMestre)) {
        try { if (conn) conn.close(); } catch (e) {}
        restaurarModoMestre('❌ Tempo esgotado ao conectar (verifique o ID do Mestre). Você voltou ao modo Mestre.');
      }
    }, 10000);
  }

  // ===== VOZ WEBRTC =====
  async function aplicarSinkEmElemento(el, sinkId) {
    if (!el || typeof el.setSinkId !== 'function') return false;
    try {
      await el.setSinkId(sinkId || '');
      return true;
    } catch (e) {
      return false;
    }
  }

  async function aplicarDispositivoSaida(deviceId) {
    const tarefas = [];
    audiosRemotos.forEach((entry) => {
      if (entry && entry.outAudio) {
        tarefas.push(aplicarSinkEmElemento(entry.outAudio, deviceId || ''));
      }
    });
    await Promise.all(tarefas);
    return true;
  }

  function deveTransmitirMicrofone() {
    if (!meuStream || mutado) return false;
    const modo = RPG.voiceSettings ? RPG.voiceSettings.getMode() : 'open';
    if (modo === 'ptt') {
      return !!(RPG.voiceSettings && RPG.voiceSettings.isPttAtivo());
    }
    return true;
  }

  function aplicarEstadoMicrofone() {
    const transmitir = deveTransmitirMicrofone();
    if (meuStream) {
      meuStream.getAudioTracks().forEach((t) => { t.enabled = transmitir; });
    }
    if (peer.id) {
      const card = document.getElementById('part-' + peer.id);
      const modo = RPG.voiceSettings ? RPG.voiceSettings.getMode() : 'open';
      if (card && modo === 'ptt') {
        card.classList.toggle('falando', transmitir);
      }
    }
    if (RPG.voiceSettings && RPG.voiceSettings.atualizarIndicadorStatusVoz) {
      RPG.voiceSettings.atualizarIndicadorStatusVoz();
    }
    return transmitir;
  }

  async function capturarStreamMicrofone(deviceId = '') {
    const baseAudio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    if (deviceId) {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: Object.assign({}, baseAudio, { deviceId: { exact: deviceId } }),
          video: false
        });
      } catch (e) {
        // Fallback silencioso para o dispositivo padrão se o microfone salvo foi desconectado
      }
    }
    return await navigator.mediaDevices.getUserMedia({ audio: baseAudio, video: false });
  }

  async function trocarDispositivoEntrada(deviceId) {
    if (!meuStream) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;

    try {
      const novoStream = await capturarStreamMicrofone(deviceId || '');
      const novoTrack = novoStream.getAudioTracks()[0];
      if (!novoTrack) {
        novoStream.getTracks().forEach((t) => t.stop());
        return false;
      }

      novoTrack.enabled = deveTransmitirMicrofone();

      // Substitui a faixa de áudio em todas as conexões WebRTC ativas sem desconectar
      const promessas = [];
      chamadas.forEach((call) => {
        const pc = call && call.peerConnection;
        if (!pc || typeof pc.getSenders !== 'function') return;
        const sender = pc.getSenders().find((s) => (s.track && s.track.kind === 'audio') || !s.track);
        if (sender && typeof sender.replaceTrack === 'function') {
          promessas.push(sender.replaceTrack(novoTrack).catch(() => {}));
        }
      });
      await Promise.all(promessas);

      const antigo = meuStream;
      meuStream = novoStream;
      antigo.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });

      monitorarVolume(peer.id, meuStream);
      aplicarEstadoMicrofone();
      RPG.logSistema('🎙️ Dispositivo de entrada (microfone) atualizado na chamada ativa!');
      return true;
    } catch (err) {
      RPG.logSistema('Erro ao trocar microfone: ' + (err && err.message ? err.message : err));
      return false;
    }
  }

  function hospedarGrupo(grupo) {
    if (!grupo) return;
    restaurarModoMestre();
    if (!peerDisponivel || !grupo.hostPeerId) return;
    if (groupHostPeerIdAtivo === grupo.hostPeerId && groupHostPeer && !groupHostPeer.destroyed) {
      return;
    }
    if (groupHostPeer) {
      try { groupHostPeer.destroy(); } catch (e) {}
      groupHostPeer = null;
      groupHostPeerIdAtivo = '';
    }
    try {
      groupHostPeerIdAtivo = grupo.hostPeerId;
      groupHostPeer = new Peer(grupo.hostPeerId, {
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' }
          ]
        }
      });
      groupHostPeer.on('connection', (conn) => configurarConexao(conn, false));
      groupHostPeer.on('call', (call) => {
        tratarChamadaRecebida(call);
      });
      groupHostPeer.on('disconnected', () => {
        if (groupHostPeer && !groupHostPeer.destroyed && typeof groupHostPeer.reconnect === 'function') {
          try { groupHostPeer.reconnect(); } catch (e) {}
        }
      });
      groupHostPeer.on('error', () => { /* fallback silencioso se offline ou ID em uso */ });
    } catch (e) {
      groupHostPeer = null;
      groupHostPeerIdAtivo = '';
    }
  }

  function conectarEmGrupo(hostPeerId) {
    if (!hostPeerId) return;
    conectarEm(hostPeerId);
  }

  // ===== TRANSMISSÃO DE TELA WEBRTC (SEPARADA DO MICROFONE E ISOLADA POR CANAL DE VOZ) =====
  function peerPodeReceberTela(peerId) {
    if (!peerId || espectadoresSemTela.has(peerId)) return false;
    const meuId = peer.id || RPG.state.peerId;
    if (meuId && peerId === meuId) return false;
    if (RPG.state.appMode === 'discord') {
      return peerPodeOuvirNoCanal(peerId);
    }
    return true;
  }

  function aplicarParametrosVideoTela(call, meta) {
    if (!call || !meta) return;
    const tentar = () => {
      const pc = call.peerConnection;
      if (!pc || typeof pc.getSenders !== 'function') return false;
      const vSender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (!vSender || typeof vSender.getParameters !== 'function' || typeof vSender.setParameters !== 'function') return false;
      try {
        const params = vSender.getParameters() || {};
        if (!Array.isArray(params.encodings) || !params.encodings.length) {
          params.encodings = [{}];
        }
        if (meta.maxBitrate) params.encodings[0].maxBitrate = Number(meta.maxBitrate);
        if (meta.fps) params.encodings[0].maxFramerate = Number(meta.fps);
        vSender.setParameters(params).catch(() => {});
        return true;
      } catch (e) {
        return false;
      }
    };
    if (!tentar()) {
      setTimeout(tentar, 600);
    }
  }

  function chamarTelaParaPeer(outroId) {
    if (!minhaTelaStream || !outroId || !peerPodeReceberTela(outroId)) return;
    if (chamadasTelaSaida.has(outroId)) return;
    const peerEmissor = (groupHostPeer && !groupHostPeer.destroyed && groupHostPeer.id && RPG.state.appMode === 'discord' && RPG.state.souMestre)
      ? groupHostPeer
      : peer;
    if (!peerEmissor || typeof peerEmissor.call !== 'function') return;

    try {
      const call = peerEmissor.call(outroId, minhaTelaStream, { metadata: minhaTelaMeta });
      if (!call) return;
      chamadasTelaSaida.set(outroId, call);
      aplicarParametrosVideoTela(call, minhaTelaMeta);
      const limpar = () => {
        if (chamadasTelaSaida.get(outroId) === call) chamadasTelaSaida.delete(outroId);
      };
      call.on('close', limpar);
      call.on('error', limpar);
    } catch (e) {}
  }

  function sincronizarChamadasTela() {
    if (!minhaTelaStream) return;
    // Fecha envios para quem saiu do mesmo canal de voz ou recusou assistir
    Array.from(chamadasTelaSaida.keys()).forEach((pid) => {
      if (!RPG.state.participantes[pid] || !peerPodeReceberTela(pid)) {
        try { chamadasTelaSaida.get(pid).close(); } catch (e) {}
        chamadasTelaSaida.delete(pid);
      }
    });
    // Envia automaticamente para quem entrou no mesmo canal de voz depois da transmissão já ter iniciado
    Object.keys(RPG.state.participantes || {}).forEach((outroId) => {
      if (peerPodeReceberTela(outroId) && !chamadasTelaSaida.has(outroId)) {
        chamarTelaParaPeer(outroId);
      }
    });
  }

  function iniciarTransmissaoTela(stream, meta) {
    pararTransmissaoTela(false);
    minhaTelaStream = stream;
    minhaTelaMeta = meta || { kind: 'screen' };
    espectadoresSemTela.clear();
    const meuId = peer.id || RPG.state.peerId;
    atualizarMeuStatus();
    enviarParaTodos({ tipo: 'SCREEN_START', peerId: meuId, meta: minhaTelaMeta });
    sincronizarChamadasTela();
  }

  function pararTransmissaoTela(notificar = true) {
    const tinha = !!minhaTelaStream;
    chamadasTelaSaida.forEach((c) => { try { c.close(); } catch (e) {} });
    chamadasTelaSaida.clear();
    espectadoresSemTela.clear();
    minhaTelaStream = null;
    minhaTelaMeta = null;
    const meuId = peer.id || RPG.state.peerId;
    if (tinha) {
      atualizarMeuStatus();
      if (notificar) {
        enviarParaTodos({ tipo: 'SCREEN_STOP', peerId: meuId });
      }
    }
  }

  function pararDeAssistirTela(broadcasterId) {
    if (!broadcasterId) return;
    if (chamadasTelaEntrada.has(broadcasterId)) {
      try { chamadasTelaEntrada.get(broadcasterId).close(); } catch (e) {}
      chamadasTelaEntrada.delete(broadcasterId);
    }
    const meuId = peer.id || RPG.state.peerId;
    const pkt = { tipo: 'SCREEN_UNWATCH', broadcasterId, viewerId: meuId };
    if (RPG.state.souMestre) enviarParaPeer(broadcasterId, pkt);
    else enviarParaMestre(pkt);
  }

  function solicitarAssistirTela(broadcasterId) {
    if (!broadcasterId) return;
    const meuId = peer.id || RPG.state.peerId;
    const pkt = { tipo: 'SCREEN_WATCH_REQ', broadcasterId, viewerId: meuId };
    if (RPG.state.souMestre) enviarParaPeer(broadcasterId, pkt);
    else enviarParaMestre(pkt);
  }

  function tratarChamadaRecebida(call) {
    if (!call) return;
    const meta = call.metadata || {};
    if (meta.kind === 'screen') {
      // Isolamento por canal de voz no Modo Discord
      if (RPG.state.appMode === 'discord') {
        const canalMeta = meta.voiceChannelId || (RPG.state.participantes[call.peer] && RPG.state.participantes[call.peer].voiceChannelId) || '';
        if (!meuVoiceChannelId || (canalMeta && canalMeta !== meuVoiceChannelId)) {
          try { call.close(); } catch (e) {}
          return;
        }
      }
      if (chamadasTelaEntrada.has(call.peer)) {
        try { chamadasTelaEntrada.get(call.peer).close(); } catch (e) {}
      }
      chamadasTelaEntrada.set(call.peer, call);
      // Responde sem enviar o microfone (stream unidirecional de tela)
      call.answer();
      call.on('stream', (remoteStream) => {
        if (RPG.screenshare && RPG.screenshare.receberStreamRemota) {
          RPG.screenshare.receberStreamRemota(call.peer, remoteStream, meta);
        }
      });
      const encerrar = () => {
        if (chamadasTelaEntrada.get(call.peer) === call) chamadasTelaEntrada.delete(call.peer);
        if (RPG.screenshare && RPG.screenshare.limparStreamRemota) {
          RPG.screenshare.limparStreamRemota(call.peer);
        }
      };
      call.on('close', encerrar);
      call.on('error', encerrar);
      return;
    }

    // Chamada normal de voz (microfone)
    if (meuStream && peerPodeOuvirNoCanal(call.peer)) {
      call.answer(meuStream);
      configurarChamada(call);
    }
  }

  function sincronizarChamadasVoz() {
    if (!meuStream) return;
    const meuId = peer.id || RPG.state.peerId;
    if (!meuId) return;

    // No Modo Discord, encerra chamadas de peers que mudaram para outro canal de voz
    if (RPG.state.appMode === 'discord') {
      Array.from(chamadas.keys()).forEach((pid) => {
        if (!peerPodeOuvirNoCanal(pid)) {
          limparChamada(pid);
        }
      });
    }

    Object.entries(RPG.state.participantes).forEach(([outroId, info]) => {
      if (outroId === meuId || !info || !info.naVoz || chamadas.has(outroId)) return;
      if (RPG.state.appMode === 'discord' && !peerPodeOuvirNoCanal(outroId)) return;
      if (meuId > outroId && typeof peer.call === 'function') {
        configurarChamada(peer.call(outroId, meuStream));
      }
    });
  }

  function criarSaidaAudioRemota(pid, remoteStream) {
    desconectarAudioRemoto(pid);
    const outId = RPG.voiceSettings ? RPG.voiceSettings.getOutputDeviceId() : '';

    // Pipeline Web Audio API com GainNode (permite amplificar até 200%) + MediaStreamDestination para preservar setSinkId
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      try {
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

        if (typeof audioCtx.createMediaStreamDestination === 'function') {
          // Elemento âncora mudo para garantir decodificação contínua do stream WebRTC no Chromium/Electron
          const anchorAudio = document.createElement('audio');
          anchorAudio.srcObject = remoteStream;
          anchorAudio.muted = true;
          anchorAudio.autoplay = true;
          anchorAudio.play().catch(() => {});

          const sourceNode = audioCtx.createMediaStreamSource(remoteStream);
          const gainNode = audioCtx.createGain();
          const destNode = audioCtx.createMediaStreamDestination();
          sourceNode.connect(gainNode);
          gainNode.connect(destNode);

          const outAudio = document.createElement('audio');
          outAudio.srcObject = destNode.stream;
          outAudio.autoplay = true;
          if (outId) aplicarSinkEmElemento(outAudio, outId);
          outAudio.play().catch(() => {});

          audiosRemotos.set(pid, {
            outAudio,
            anchorAudio,
            sourceNode,
            gainNode,
            destNode,
            usandoGain: true
          });
          aplicarGanhoPeer(pid);
          monitorarVolume(pid, remoteStream);
          return;
        }
      } catch (e) {
        // Cai no fallback direto de <audio>
      }
    }

    // Fallback seguro: elemento <audio> direto (volume limitado a 1.0)
    const audio = document.createElement('audio');
    audio.srcObject = remoteStream;
    audio.autoplay = true;
    if (outId) aplicarSinkEmElemento(audio, outId);
    audio.play().catch(() => {});
    audiosRemotos.set(pid, {
      outAudio: audio,
      anchorAudio: null,
      sourceNode: null,
      gainNode: null,
      destNode: null,
      usandoGain: false
    });
    aplicarGanhoPeer(pid);
    monitorarVolume(pid, remoteStream);
  }

  function desconectarAudioRemoto(pid) {
    const entry = audiosRemotos.get(pid);
    if (!entry) return;
    try { if (entry.sourceNode) entry.sourceNode.disconnect(); } catch (e) {}
    try { if (entry.gainNode) entry.gainNode.disconnect(); } catch (e) {}
    try {
      if (entry.outAudio) {
        entry.outAudio.pause();
        entry.outAudio.srcObject = null;
        entry.outAudio.remove();
      }
    } catch (e) {}
    try {
      if (entry.anchorAudio) {
        entry.anchorAudio.pause();
        entry.anchorAudio.srcObject = null;
        entry.anchorAudio.remove();
      }
    } catch (e) {}
    audiosRemotos.delete(pid);
  }

  function configurarChamada(call) {
    chamadas.set(call.peer, call);
    call.on('stream', (remoteStream) => {
      criarSaidaAudioRemota(call.peer, remoteStream);
    });
    call.on('close', () => limparChamada(call.peer));
    call.on('error', () => limparChamada(call.peer));
  }

  function limparChamada(pid) {
    if (chamadas.has(pid)) { try { chamadas.get(pid).close(); } catch (e) {} chamadas.delete(pid); }
    desconectarAudioRemoto(pid);
    analisadores.delete(pid);
  }

  function monitorarVolume(pid, stream) {
    if (!audioCtx) return;
    try {
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      analisadores.set(pid, { analyser, data: new Uint8Array(analyser.frequencyBinCount) });
    } catch (e) {}
  }

  async function alternarVoz() {
    const btnVoz = document.getElementById('btn-voz');
    const btnMutar = document.getElementById('btn-mutar');
    if (meuStream) {
      meuStream.getTracks().forEach((t) => t.stop());
      meuStream = null;
      mutado = false;
      chamadas.forEach((c) => { try { c.close(); } catch (e) {} }); chamadas.clear();
      Array.from(audiosRemotos.keys()).forEach((pid) => desconectarAudioRemoto(pid));
      analisadores.clear();
      btnVoz.textContent = '🎙️ Entrar'; btnVoz.className = 'btn-green';
      btnMutar.textContent = '🔇'; btnMutar.className = 'btn-sec'; btnMutar.disabled = true;
      if (RPG.voiceSettings) {
        RPG.voiceSettings.soltarPtt();
        RPG.voiceSettings.atualizarIndicadorStatusVoz();
      }
      if (RPG.screenshare && RPG.screenshare.estaTransmitindo && RPG.screenshare.estaTransmitindo()) {
        RPG.screenshare.pararTransmissao(true);
      }
      atualizarMeuStatus();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      RPG.logSistema('Navegador bloqueou o microfone neste endereço. Publique com HTTPS (ex: Netlify Drop) ou abra via localhost.');
      return;
    }

    try {
      const inputId = RPG.voiceSettings ? RPG.voiceSettings.getInputDeviceId() : '';
      meuStream = await capturarStreamMicrofone(inputId);
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      monitorarVolume(peer.id, meuStream);
      aplicarEstadoMicrofone();

      btnVoz.textContent = '📞 Sair'; btnVoz.className = 'btn-red';
      btnMutar.disabled = false;
      RPG.logSistema('Microfone conectado!');
      if (RPG.voiceSettings) {
        RPG.voiceSettings.atualizarDispositivos();
        RPG.voiceSettings.atualizarIndicadorStatusVoz();
      }
      atualizarMeuStatus();
      sincronizarChamadasVoz();
    } catch (err) {
      RPG.logSistema('Erro no microfone: ' + err.message);
    }
  }

  function alternarMute() {
    if (!meuStream) return;
    const btnMutar = document.getElementById('btn-mutar');
    mutado = !mutado;
    aplicarEstadoMicrofone();
    btnMutar.textContent = mutado ? '🔊' : '🔇';
    btnMutar.className = mutado ? 'btn-red' : 'btn-sec';
    atualizarMeuStatus();
  }

  setInterval(() => {
    const modoLocal = RPG.voiceSettings ? RPG.voiceSettings.getMode() : 'open';
    const pttLocal = !!(RPG.voiceSettings && RPG.voiceSettings.isPttAtivo());
    const meuId = peer.id || RPG.state.peerId;
    analisadores.forEach(({ analyser, data }, id) => {
      const card = document.getElementById('part-' + id);
      const info = RPG.state.participantes[id];
      let falandoAgora = false;
      if (info && info.naVoz && !info.mutado) {
        if (id === meuId && modoLocal === 'ptt') {
          falandoAgora = pttLocal && !mutado;
        } else {
          analyser.getByteFrequencyData(data);
          const media = data.reduce((a, b) => a + b, 0) / data.length;
          falandoAgora = media > 15;
        }
      }
      if (card) card.classList.toggle('falando', falandoAgora);
      if (RPG.groups && RPG.state.appMode === 'discord') {
        RPG.groups.atualizarIndicadorFalando(id, falandoAgora);
      }
    });
  }, 100);

  // Heartbeat P2P a cada 5s (NET_PING / NET_PONG) para medir latência em ms e detectar queda silenciosa
  setInterval(() => {
    const agora = Date.now();
    conexoes.forEach((conn, pid) => {
      if (!conn || !conn.open) return;
      const m = metricasRede.get(pid) || { rtt: null, lastPongAt: agora, stale: false };
      if (m.lastPongAt && (agora - m.lastPongAt) > HEARTBEAT_STALE_MS) {
        m.stale = true;
      }
      metricasRede.set(pid, m);
      try {
        conn.send({ tipo: 'NET_PING', ts: agora });
      } catch (e) {}
    });
    if (conexoes.size > 0) atualizarBadgesLatencia();
  }, HEARTBEAT_INTERVAL_MS);

  // ===== EVENTOS PEERJS =====
  peer.on('open', (id) => {
    tentativasSinalizacao = 0;
    if (signalReconnectTimer) { clearTimeout(signalReconnectTimer); signalReconnectTimer = null; }
    RPG.state.peerId = id;
    document.getElementById('meu-id').textContent = id;
    document.getElementById('btn-copiar-link').disabled = false;
    RPG.state.participantes[id] = { nome: RPG.getNome(), naVoz: !!meuStream, mutado };
    renderizarParticipantes();
    atualizarBadgeRole();

    // Auto-conexão via Link de Convite (?sala=ID_DO_MESTRE) somente se o Launcher não estiver aberto
    const salaUrl = new URLSearchParams(window.location.search).get('sala');
    const launcherAberto = !!(RPG.launcher && RPG.launcher.estaAberto && RPG.launcher.estaAberto());
    if (salaUrl && salaUrl !== id && !jaConectouAoMestre && !launcherAberto) {
      document.getElementById('id-destino').value = salaUrl;
      conectarEm(salaUrl);
    } else if (!jaConectouAoMestre) {
      RPG.logSistema('Sala pronta! Use "🔗 Convite" para chamar os jogadores.');
    }
  });

  peer.on('disconnected', () => {
    if (!peerDisponivel || peer.destroyed) return;
    if (tentativasSinalizacao < 5 && typeof peer.reconnect === 'function') {
      const espera = RECONNECT_BACKOFFS[Math.min(tentativasSinalizacao, RECONNECT_BACKOFFS.length - 1)];
      tentativasSinalizacao++;
      if (!signalReconnectTimer) {
        RPG.logSistema('⚠️ Sinalização P2P oscilou — reconectando automaticamente...');
        signalReconnectTimer = setTimeout(() => {
          signalReconnectTimer = null;
          if (peer.disconnected && !peer.destroyed) {
            try { peer.reconnect(); } catch (e) {}
          }
        }, espera);
      }
    }
    if (!RPG.state.souMestre && jaConectouAoMestre && !desconexaoIntencional && (!mestrePeerId || !conexoes.has(mestrePeerId) || !conexoes.get(mestrePeerId).open)) {
      agendarReconexaoMestre(false);
    }
  });

  peer.on('error', (err) => {
    const tipo = err && err.type ? err.type : 'desconhecido';
    if (reconectando && !RPG.state.souMestre && jaConectouAoMestre && !desconexaoIntencional) {
      agendarReconexaoMestre(false);
      return;
    }
    if (tentativaConexaoAtiva && !RPG.state.souMestre && (tipo === 'peer-unavailable' || tipo === 'network' || tipo === 'disconnected')) {
      restaurarModoMestre(`❌ Não foi possível conectar (${tipo}). Você voltou ao modo Mestre.`);
      return;
    }
    RPG.logSistema('Erro P2P: ' + tipo);
  });
  peer.on('connection', (conn) => configurarConexao(conn, false));
  peer.on('call', (call) => {
    tratarChamadaRecebida(call);
  });

  const btnReconectarAgora = document.getElementById('btn-reconectar-agora');
  if (btnReconectarAgora) {
    btnReconectarAgora.onclick = reconectarAgora;
  }

  if (!peerDisponivel) {
    const idEl = document.getElementById('meu-id');
    const stEl = document.getElementById('status-conexao');
    if (idEl) idEl.textContent = 'Offline';
    if (stEl) stEl.textContent = 'Modo local offline (PeerJS indisponível)';
  }

  function copiarFallback(texto) {
    try {
      const ta = document.createElement('textarea');
      ta.value = texto;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function copiarConvite() {
    if (!RPG.state.souMestre || !peer.id) return;
    const btn = document.getElementById('btn-copiar-link');
    const isWeb = location.protocol.startsWith('http');
    const texto = isWeb ? `${location.origin}${location.pathname}?sala=${peer.id}` : peer.id;
    const confirmar = (ok) => {
      if (!btn) return;
      btn.textContent = ok ? (isWeb ? 'Link copiado!' : 'ID copiado!') : 'Erro ao copiar';
      setTimeout(() => (btn.textContent = '🔗 Convite'), 1800);
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(texto)
        .then(() => confirmar(true))
        .catch(() => confirmar(copiarFallback(texto)));
    } else {
      confirmar(copiarFallback(texto));
    }
  }

  return {
    conectarEm, sairDaSala, reconectarAgora, hospedarGrupo, conectarEmGrupo, definirCanalVoz,
    iniciarTransmissaoTela, pararTransmissaoTela, pararDeAssistirTela, solicitarAssistirTela,
    sincronizarChamadasTela, peerPodeReceberTela,
    enviarParaTodos, enviarParaPeer, enviarParaMestre, enviarImagemEmChunks, enviarAudioEmChunks,
    atualizarMeuStatus, alternarVoz, alternarMute, copiarConvite, renderizarParticipantes,
    decidirEntrada, expulsarParticipante, sincronizarEstadoCompletoParaTodos,
    aplicarEstadoMicrofone, trocarDispositivoEntrada, aplicarDispositivoSaida,
    definirVolumePeer, alternarMuteLocalPeer, obterPrefVolumePeer,
    calcularInfoLatencia, atualizarBadgesLatencia, peerPodeOuvirNoCanal,
    _processarPacoteParaTeste: processarPacote,
    _configurarConexaoParaTeste: configurarConexao,
    _criarSaidaAudioParaTeste: criarSaidaAudioRemota,
    _getAudioRemotoInfo: (pid) => audiosRemotos.get(pid) || null,
    _simularMestreParaTeste: (idMestre) => {
      RPG.state.souMestre = false;
      RPG.state.role = 'PLAYER';
      mestrePeerId = idMestre;
      desconexaoIntencional = false;
    },
    _marcarStaleParaTeste: (pid) => {
      const m = metricasRede.get(pid);
      if (m) { m.lastPongAt = Date.now() - 20000; m.stale = true; atualizarBadgesLatencia(); }
    },
    estaNaVoz: () => !!meuStream,
    estaMutadoVoz: () => !!mutado
  };
})();
