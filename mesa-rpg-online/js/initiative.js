window.RPG = window.RPG || {};

window.RPG.initiative = (function () {
  const STORAGE_MUTE_KEY = 'rpg_turn_alert_muted';

  let recolhido = false;
  let alertaMudo = false;
  let combateIniciado = false;
  let ultimoTurnoNotificado = '';
  let ultimaChaveTurnoEconomia = '';
  let turnoEncerradoInfo = null; // { entryId, tokenName, playerName, peerId }
  let ultimoEstadoVisivel = false;
  let ultimoEstadoRecolhido = false;
  let audioCtxAlerta = null;

  try {
    alertaMudo = localStorage.getItem(STORAGE_MUTE_KEY) === '1';
  } catch (e) {
    alertaMudo = false;
  }

  function norm(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }

  function souMestre() {
    return !RPG.permissions || RPG.permissions.isGM();
  }

  function obterLista() {
    if (!Array.isArray(RPG.state.iniciativa)) RPG.state.iniciativa = [];
    return RPG.state.iniciativa;
  }

  function obterRodada() {
    const r = Number(RPG.state.iniciativaRodada);
    if (!Number.isFinite(r) || r < 1) {
      RPG.state.iniciativaRodada = 1;
      return 1;
    }
    return Math.floor(r);
  }

  function obterAtivo() {
    const ini = obterLista();
    return ini.find((c) => c && c.ativo) || null;
  }

  function encontrarTokensDoCombatente(entry) {
    if (!entry || !RPG.state.tokens) return [];
    const tokens = Object.values(RPG.state.tokens);
    const encontrados = [];
    const vistos = new Set();

    const add = (t) => {
      if (t && t.id && !vistos.has(t.id)) {
        vistos.add(t.id);
        encontrados.push(t);
      }
    };

    if (entry.tokenId && RPG.state.tokens[entry.tokenId]) {
      add(RPG.state.tokens[entry.tokenId]);
    }
    if (Array.isArray(entry.tokenIds)) {
      entry.tokenIds.forEach((tid) => {
        if (tid && RPG.state.tokens[tid]) add(RPG.state.tokens[tid]);
      });
    }
    if (encontrados.length) return encontrados;

    const alvo = norm(entry.nome);
    if (alvo) {
      tokens.forEach((t) => {
        if (norm(t.nome) === alvo) add(t);
      });
      if (encontrados.length) return encontrados;

      // Suporte a grupos invocados no Bestiário, ex.: "Goblin (3x)" -> "Goblin 1", "Goblin 2"...
      const matchGrupo = String(entry.nome || '').match(/^(.+?)\s*\(\d+x\)$/i);
      if (matchGrupo) {
        const base = norm(matchGrupo[1]);
        tokens.forEach((t) => {
          const nt = norm(t.nome);
          if (nt === base || nt.startsWith(base + ' ')) add(t);
        });
        if (encontrados.length) return encontrados;
      }
    }

    if (entry.ownerPeerId) {
      const porDono = tokens.find(
        (t) => t.ownerPeerId === entry.ownerPeerId && (!RPG.permissions || !RPG.permissions.ehMonstroOuNpc(t))
      );
      if (porDono) add(porDono);
    }

    return encontrados;
  }

  function encontrarTokenPrincipal(entry) {
    const lista = encontrarTokensDoCombatente(entry);
    return lista.length ? lista[0] : null;
  }

  function obterIdsTokensTurnoAtivo() {
    const ativo = obterAtivo();
    const set = new Set();
    if (!ativo) return set;
    encontrarTokensDoCombatente(ativo).forEach((t) => set.add(t.id));
    return set;
  }

  function ehMeuTurno(entry) {
    if (!entry) return false;
    const gm = souMestre();
    const meuId = RPG.state.peerId;
    const tokens = encontrarTokensDoCombatente(entry);

    if (meuId && entry.ownerPeerId && entry.ownerPeerId === meuId) return true;
    if (meuId && tokens.some((t) => t.ownerPeerId && t.ownerPeerId === meuId)) return true;

    const nomeComb = norm(entry.nome);
    const nomeFicha = norm(RPG.state.sheet && RPG.state.sheet.nome);
    const nomeUsuario = norm(RPG.getNome && RPG.getNome());

    const ehMonstro = tokens.length > 0 && tokens.every((t) => RPG.permissions && RPG.permissions.ehMonstroOuNpc(t));
    const pertenceAOutro = tokens.length > 0 && tokens.some((t) => t.ownerPeerId && meuId && t.ownerPeerId !== meuId);
    if (ehMonstro || pertenceAOutro) return false;

    if (!gm) {
      if (tokens.some((t) => t.sheetLinked && (!t.ownerPeerId || !meuId || t.ownerPeerId === meuId))) return true;
      if (nomeComb && ((nomeFicha && nomeComb === nomeFicha) || (nomeUsuario && nomeComb === nomeUsuario))) {
        return true;
      }
      return false;
    }

    // No modo Mestre (ex.: teste solo), dispara apenas se bater com a ficha própria customizada
    if (nomeFicha && nomeFicha !== 'novo aventureiro' && nomeComb === nomeFicha) {
      return true;
    }
    return false;
  }

  function tocarBipTurno() {
    if (alertaMudo) return false;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      if (!audioCtxAlerta) audioCtxAlerta = new AudioCtx();
      if (audioCtxAlerta.state === 'suspended') {
        audioCtxAlerta.resume().catch(() => {});
      }

      const agora = audioCtxAlerta.currentTime;
      const notas = [
        { freq: 587.33, inicio: 0, dur: 0.11 }, // D5
        { freq: 880.0, inicio: 0.1, dur: 0.18 } // A5
      ];

      notas.forEach((n) => {
        const osc = audioCtxAlerta.createOscillator();
        const gain = audioCtxAlerta.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, agora + n.inicio);

        gain.gain.setValueAtTime(0.0001, agora + n.inicio);
        gain.gain.exponentialRampToValueAtTime(0.11, agora + n.inicio + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, agora + n.inicio + n.dur);

        osc.connect(gain);
        gain.connect(audioCtxAlerta.destination);
        osc.start(agora + n.inicio);
        osc.stop(agora + n.inicio + n.dur + 0.02);
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  function esconderAlertaTurno() {
    const banner = document.getElementById('turn-alert-banner');
    if (banner) banner.classList.add('hidden');
  }

  function mostrarAlertaTurno(entry) {
    const banner = document.getElementById('turn-alert-banner');
    const txt = document.getElementById('turn-alert-text');
    const btnFocar = document.getElementById('btn-turn-alert-focus');
    const btnMute = document.getElementById('btn-turn-alert-mute');
    if (!banner || !txt) return;

    const rodada = obterRodada();
    txt.textContent = `⚔️ É o seu turno! (${entry.nome} • Rodada ${rodada})`;
    if (btnFocar) {
      const tok = encontrarTokenPrincipal(entry);
      btnFocar.classList.toggle('hidden', !tok);
      btnFocar.dataset.tokenId = tok ? tok.id : '';
    }
    if (btnMute) {
      btnMute.textContent = alertaMudo ? '🔕 Som: Mudo' : '🔔 Som: Ativo';
    }
    banner.classList.remove('hidden');
  }

  function verificarAlertaTurno() {
    const ativo = obterAtivo();
    if (!ativo || !ehMeuTurno(ativo)) {
      esconderAlertaTurno();
      if (!ativo) ultimoTurnoNotificado = '';
      return false;
    }

    const rodada = obterRodada();
    const chave = `${ativo.id}|${rodada}`;
    mostrarAlertaTurno(ativo);
    if (chave !== ultimoTurnoNotificado) {
      ultimoTurnoNotificado = chave;
      tocarBipTurno();
      return true;
    }
    return false;
  }

  function garantirOrdemEAtivo(manterId = null, forcarPrimeiro = false) {
    const ini = obterLista();
    if (!ini.length) {
      RPG.state.iniciativaRodada = 1;
      combateIniciado = false;
      return null;
    }

    const ativoAnterior = forcarPrimeiro ? null : (manterId || (obterAtivo() && obterAtivo().id) || null);
    ini.sort((a, b) => Number(b.valor || 0) - Number(a.valor || 0));

    let marcou = false;
    if (ativoAnterior) {
      ini.forEach((c) => {
        c.ativo = c.id === ativoAnterior;
        if (c.ativo) marcou = true;
      });
    }
    if (!marcou) {
      ini.forEach((c, i) => { c.ativo = i === 0; });
    }
    obterRodada();
    return obterAtivo();
  }

  function propagarIniciativa(anunciarChat = false) {
    const ini = obterLista();
    const rodada = obterRodada();
    if (RPG.net) {
      RPG.net.enviarParaTodos({ tipo: 'INITIATIVE_SYNC', iniciativa: ini, rodada });
    }
    if (anunciarChat) {
      const ativo = obterAtivo();
      if (ativo) {
        const pacote = {
          tipo: 'chat',
          autor: '⚔️ Iniciativa',
          texto: `Turno de ${ativo.nome} — Rodada ${rodada}`
        };
        RPG.mostrarNoChat(pacote);
        if (RPG.net) RPG.net.enviarParaTodos(pacote);
      }
    }
  }

  function adicionar(lista) {
    if (!Array.isArray(lista) || !lista.length) return false;
    if (!souMestre()) return false;

    const ini = obterLista();
    const estavaVazia = ini.length === 0;
    const ativoAntes = obterAtivo() ? obterAtivo().id : null;

    lista.forEach((item, idx) => {
      if (!item || !String(item.nome || '').trim()) return;
      const nomeLimpo = String(item.nome).trim();
      const entrada = {
        id: 'ini_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 10000),
        nome: nomeLimpo,
        valor: Number.isFinite(Number(item.valor)) ? Number(item.valor) : 10,
        ativo: false
      };
      if (item.tokenId) entrada.tokenId = item.tokenId;
      if (Array.isArray(item.tokenIds) && item.tokenIds.length) entrada.tokenIds = item.tokenIds.slice();
      if (item.ownerPeerId) entrada.ownerPeerId = item.ownerPeerId;

      if (!entrada.tokenId && (!entrada.tokenIds || !entrada.tokenIds.length)) {
        const tok = encontrarTokenPrincipal(entrada);
        if (tok) entrada.tokenId = tok.id;
      }
      ini.push(entrada);
    });

    if (estavaVazia) {
      RPG.state.iniciativaRodada = 1;
      combateIniciado = false;
    }
    // Enquanto o combate ainda está sendo montado (antes do primeiro avanço de turno),
    // mantém sempre o maior valor de iniciativa no topo como turno inicial.
    garantirOrdemEAtivo(combateIniciado ? ativoAntes : null, !combateIniciado);
    propagarIniciativa(false);
    renderTudo(true);
    return true;
  }

  function adicionarUm(nome, valor, extra = {}) {
    return adicionar([Object.assign({ nome, valor }, extra || {})]);
  }

  function editarValor(idOuIdx, novoValor) {
    if (!souMestre()) return false;
    const ini = obterLista();
    const num = Number(novoValor);
    if (!Number.isFinite(num)) return false;

    const item = typeof idOuIdx === 'number'
      ? ini[idOuIdx]
      : ini.find((c) => c.id === idOuIdx);
    if (!item) return false;

    const ativoAntes = obterAtivo() ? obterAtivo().id : null;
    item.valor = num;
    garantirOrdemEAtivo(ativoAntes);
    propagarIniciativa(false);
    renderTudo(false);
    return true;
  }

  function remover(idOuIdx) {
    if (!souMestre()) return false;
    const ini = obterLista();
    const idx = typeof idOuIdx === 'number'
      ? idOuIdx
      : ini.findIndex((c) => c.id === idOuIdx);
    if (idx < 0 || idx >= ini.length) return false;

    const eraAtivo = !!ini[idx].ativo;
    ini.splice(idx, 1);

    if (!ini.length) {
      RPG.state.iniciativaRodada = 1;
      combateIniciado = false;
      ultimoTurnoNotificado = '';
    } else if (eraAtivo) {
      const novoIdx = idx < ini.length ? idx : 0;
      ini.forEach((c, i) => { c.ativo = i === novoIdx; });
    }

    propagarIniciativa(false);
    renderTudo(true);
    return true;
  }

  function proximoTurno() {
    if (!souMestre()) return false;
    const ini = obterLista();
    if (!ini.length) return false;

    let atual = ini.findIndex((c) => c.ativo);
    if (atual === -1) atual = 0;
    const proximo = (atual + 1) % ini.length;

    if (atual === ini.length - 1 && proximo === 0) {
      RPG.state.iniciativaRodada = obterRodada() + 1;
    }

    combateIniciado = true;
    ini.forEach((c, i) => { c.ativo = i === proximo; });
    propagarIniciativa(true);
    renderTudo(true);
    return true;
  }

  function turnoAnterior() {
    if (!souMestre()) return false;
    const ini = obterLista();
    if (!ini.length) return false;

    let atual = ini.findIndex((c) => c.ativo);
    if (atual === -1) atual = 0;

    let anterior = atual - 1;
    if (anterior < 0) {
      anterior = ini.length - 1;
      if (obterRodada() > 1) {
        RPG.state.iniciativaRodada = obterRodada() - 1;
      }
    }

    combateIniciado = true;
    ini.forEach((c, i) => { c.ativo = i === anterior; });
    propagarIniciativa(true);
    renderTudo(true);
    return true;
  }

  function sincronizarEconomiaPorTurno() {
    const ativo = obterAtivo();
    const rodada = obterRodada();
    const chave = ativo ? `${ativo.id}|${rodada}` : '';
    if (chave !== ultimaChaveTurnoEconomia) {
      ultimaChaveTurnoEconomia = chave;
      turnoEncerradoInfo = null;
      if (RPG.combatBar && RPG.combatBar.resetarEconomia) {
        RPG.combatBar.resetarEconomia();
      }
    }
  }

  function marcarFimDeTurno(tokenName, playerName = '', peerId = '') {
    const ativo = obterAtivo();
    turnoEncerradoInfo = {
      entryId: ativo ? ativo.id : '',
      tokenName: String(tokenName || (ativo && ativo.nome) || 'Jogador'),
      playerName: String(playerName || ''),
      peerId: String(peerId || '')
    };
    renderBarraVTT();
  }

  function zerar() {
    if (!souMestre()) return false;
    RPG.state.iniciativa = [];
    RPG.state.iniciativaRodada = 1;
    combateIniciado = false;
    ultimoTurnoNotificado = '';
    turnoEncerradoInfo = null;
    esconderAlertaTurno();
    propagarIniciativa(false);
    RPG.logSistema('⚔️ Ordem de iniciativa zerada.');
    renderTudo(false);
    return true;
  }

  function aplicarSincronizacao(iniciativa, rodada) {
    RPG.state.iniciativa = Array.isArray(iniciativa) ? iniciativa : [];
    const r = Number(rodada);
    RPG.state.iniciativaRodada = Number.isFinite(r) && r >= 1 ? Math.floor(r) : 1;
    if (!RPG.state.iniciativa.length) {
      RPG.state.iniciativaRodada = 1;
      ultimoTurnoNotificado = '';
    }
    renderTudo(true);
  }

  function focarCombatente(entryId) {
    const ini = obterLista();
    const entry = ini.find((c) => c.id === entryId);
    if (!entry) return false;

    const tok = encontrarTokenPrincipal(entry);
    if (!tok) {
      RPG.logSistema(`🗺️ Nenhum token correspondente a "${entry.nome}" foi encontrado no mapa.`);
      return false;
    }

    // Garante que estamos na aba do Tabuleiro VTT antes de focar
    const tabVtt = document.getElementById('tab-vtt');
    if (tabVtt && !tabVtt.classList.contains('active')) {
      const btnVtt = document.querySelector('.tab-btn[data-tab="vtt"]');
      if (btnVtt) btnVtt.click();
    }

    if (RPG.vtt && RPG.vtt.focarToken) {
      return RPG.vtt.focarToken(tok.id);
    }
    return false;
  }

  function alternarRecolhido() {
    recolhido = !recolhido;
    renderBarraVTT();
  }

  function alternarMudo() {
    alertaMudo = !alertaMudo;
    try {
      localStorage.setItem(STORAGE_MUTE_KEY, alertaMudo ? '1' : '0');
    } catch (e) {}
    renderBarraVTT();
    const btnAlertMute = document.getElementById('btn-turn-alert-mute');
    if (btnAlertMute) {
      btnAlertMute.textContent = alertaMudo ? '🔕 Som: Mudo' : '🔔 Som: Ativo';
    }
    RPG.logSistema(alertaMudo ? '🔕 Alerta sonoro de turno silenciado.' : '🔔 Alerta sonoro de turno ativado.');
  }

  function renderBarraVTT() {
    const bar = document.getElementById('vtt-initiative-bar');
    if (!bar) return;

    const ini = obterLista();
    const mostrar = ini.length > 0 || !!RPG.state.battleMode;
    bar.classList.toggle('hidden', !mostrar);
    bar.classList.toggle('recolhida', recolhido);

    if (!mostrar) {
      if (ultimoEstadoVisivel) {
        ultimoEstadoVisivel = false;
        if (RPG.vtt && RPG.vtt.redimensionar) RPG.vtt.redimensionar();
      }
      return;
    }

    const esc = RPG.esc;
    const gm = souMestre();
    const rodada = obterRodada();
    const ativo = obterAtivo();

    const roundEl = document.getElementById('ini-round-badge');
    if (roundEl) roundEl.textContent = `Rodada ${rodada}`;

    const resumoEl = document.getElementById('ini-active-summary');
    if (resumoEl) {
      if (ativo && turnoEncerradoInfo && (!turnoEncerradoInfo.entryId || turnoEncerradoInfo.entryId === ativo.id)) {
        resumoEl.textContent = `🏁 ${turnoEncerradoInfo.tokenName} terminou o turno!`;
        resumoEl.classList.add('turno-encerrado');
      } else {
        resumoEl.textContent = ativo
          ? `Turno: ${ativo.nome} (${ativo.valor})`
          : 'Aguardando combatentes na ordem';
        resumoEl.classList.remove('turno-encerrado');
      }
    }

    const gmControls = document.getElementById('ini-gm-controls');
    if (gmControls) gmControls.classList.toggle('hidden', !gm);

    const btnPrev = document.getElementById('ini-btn-prev');
    const btnNext = document.getElementById('ini-btn-next');
    const btnClear = document.getElementById('ini-btn-clear');
    if (btnPrev) btnPrev.disabled = !gm || !ini.length;
    if (btnNext) btnNext.disabled = !gm || !ini.length;
    if (btnClear) btnClear.disabled = !gm || !ini.length;

    const btnMute = document.getElementById('ini-btn-mute');
    if (btnMute) {
      btnMute.textContent = alertaMudo ? '🔕' : '🔔';
      btnMute.title = alertaMudo ? 'Alerta de turno silenciado (clique para ativar som)' : 'Silenciar alerta sonoro de turno';
    }

    const btnCollapse = document.getElementById('ini-btn-collapse');
    if (btnCollapse) {
      btnCollapse.textContent = recolhido ? '▼ Expandir' : '▲ Recolher';
      btnCollapse.title = recolhido ? 'Mostrar cards de iniciativa' : 'Recolher barra de iniciativa';
    }

    const track = document.getElementById('ini-cards-track');
    if (track) {
      track.classList.toggle('hidden', recolhido);
      if (!recolhido) {
        if (!ini.length) {
          track.innerHTML = '<div class="meta-line" style="padding:4px 2px;">Modo Batalha ativo — adicione combatentes no Escudo do Mestre ou clique em "⚡ Iniciativa" na Ficha 2024.</div>';
        } else {
          track.innerHTML = ini.map((c) => {
            const tok = encontrarTokenPrincipal(c);
            const imgInfo = tok && RPG.vtt && RPG.vtt.obterSrcImagemToken ? RPG.vtt.obterSrcImagemToken(tok) : null;
            const cor = (tok && tok.cor) || '#5865f2';
            const inicial = (c.nome || '?').trim()[0].toUpperCase();
            const ehMeu = ehMeuTurno(c);
            const encerrou = c.ativo && turnoEncerradoInfo && (!turnoEncerradoInfo.entryId || turnoEncerradoInfo.entryId === c.id);
            const condsVisiveis = (tok && RPG.conditions && RPG.conditions.ehVisivelParaMim(tok))
              ? RPG.conditions.obterDoToken(tok)
              : [];
            const condBadgesHtml = condsVisiveis.length ? `
              <span class="ini-cond-badges" data-ini-cond-tok="${esc(tok.id)}">
                ${condsVisiveis.slice(0, 4).map((cid) => {
                  const cd = RPG.conditions.obter(cid);
                  return cd ? `<span class="ini-cond-dot" style="background:${esc(cd.cor)};" title="${esc(cd.nome + ': ' + cd.resumo)}">${cd.icone}</span>` : '';
                }).join('')}
                ${condsVisiveis.length > 4 ? `<span class="ini-cond-dot ini-cond-extra">+${condsVisiveis.length - 4}</span>` : ''}
              </span>
            ` : '';
            const titleTxt = tok
              ? `${c.nome} (Ini ${c.valor}) — Clique para centralizar no mapa`
              : `${c.nome} (Ini ${c.valor}) — Sem token no mapa`;

            return `
              <button type="button"
                class="ini-card${c.ativo ? ' ativo' : ''}${ehMeu && c.ativo ? ' meu-turno' : ''}${encerrou ? ' encerrou-turno' : ''}${tok ? ' tem-token' : ''}"
                data-ini-focus="${esc(c.id)}"
                title="${esc(titleTxt)}">
                <span class="ini-card-avatar" data-inicial="${esc(inicial)}" style="background:${esc(cor)};border-color:${c.ativo ? 'var(--gold)' : esc(cor)};">
                  ${imgInfo ? `<img src="${esc(imgInfo.src)}" alt="${esc(c.nome)}" />` : `<span>${esc(inicial)}</span>`}
                </span>
                <span class="ini-card-info">
                  <span class="ini-card-name">${encerrou ? '🏁 ' : (c.ativo ? '▶ ' : '')}${esc(c.nome)}</span>
                  <span class="ini-card-meta">${encerrou ? 'Turno encerrado' : (tok && tok.hpMax > 0 ? `❤️ ${tok.hp}/${tok.hpMax}` : (tok ? 'No mapa' : 'Sem token'))}</span>
                  ${condBadgesHtml}
                </span>
                <span class="ini-card-val">${esc(c.valor)}</span>
              </button>
            `;
          }).join('');

          track.querySelectorAll('.ini-card-avatar img').forEach((imgEl) => {
            imgEl.onerror = () => {
              const parent = imgEl.parentElement;
              if (!parent) return;
              const iniTxt = parent.dataset.inicial || '?';
              parent.innerHTML = '';
              const sp = document.createElement('span');
              sp.textContent = iniTxt;
              parent.appendChild(sp);
            };
          });

          track.querySelectorAll('[data-ini-cond-tok]').forEach((wrapEl) => {
            const mostrar = (ev) => {
              if (!RPG.conditions) return;
              const tk = RPG.state.tokens && RPG.state.tokens[wrapEl.dataset.iniCondTok];
              if (tk) RPG.conditions.mostrarTooltip(tk, ev.clientX, ev.clientY);
            };
            wrapEl.addEventListener('mouseenter', mostrar);
            wrapEl.addEventListener('mousemove', mostrar);
            wrapEl.addEventListener('mouseleave', () => {
              if (RPG.conditions) RPG.conditions.esconderTooltip();
            });
            wrapEl.addEventListener('click', (ev) => {
              ev.stopPropagation();
              mostrar(ev);
            });
          });

          track.querySelectorAll('[data-ini-focus]').forEach((btn) => {
            btn.onclick = () => focarCombatente(btn.dataset.iniFocus);
          });

          // Mantém o card ativo visível sem exigir scroll manual
          const cardAtivo = track.querySelector('.ini-card.ativo');
          if (cardAtivo && typeof cardAtivo.scrollIntoView === 'function') {
            try {
              cardAtivo.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
            } catch (e) {}
          }
        }
      }
    }

    if (ultimoEstadoVisivel !== mostrar || ultimoEstadoRecolhido !== recolhido) {
      ultimoEstadoVisivel = mostrar;
      ultimoEstadoRecolhido = recolhido;
      if (RPG.vtt && RPG.vtt.redimensionar) RPG.vtt.redimensionar();
    }
  }

  function renderTudo(checarAlerta = false) {
    sincronizarEconomiaPorTurno();
    renderBarraVTT();
    if (RPG.compendium && RPG.compendium.renderGM) RPG.compendium.renderGM();
    if (RPG.vtt) {
      if (RPG.vtt.desenhar) RPG.vtt.desenhar();
      if (RPG.vtt.atualizarAnimacaoTurno) RPG.vtt.atualizarAnimacaoTurno();
    }
    if (RPG.combatBar && RPG.combatBar.render) RPG.combatBar.render();
    if (checarAlerta) verificarAlertaTurno();
  }

  function init() {
    const btnPrev = document.getElementById('ini-btn-prev');
    const btnNext = document.getElementById('ini-btn-next');
    const btnClear = document.getElementById('ini-btn-clear');
    const btnMute = document.getElementById('ini-btn-mute');
    const btnCollapse = document.getElementById('ini-btn-collapse');

    if (btnPrev) btnPrev.onclick = turnoAnterior;
    if (btnNext) btnNext.onclick = proximoTurno;
    if (btnClear) btnClear.onclick = zerar;
    if (btnMute) btnMute.onclick = alternarMudo;
    if (btnCollapse) btnCollapse.onclick = alternarRecolhido;

    const btnAlertFocus = document.getElementById('btn-turn-alert-focus');
    if (btnAlertFocus) {
      btnAlertFocus.onclick = () => {
        const ativo = obterAtivo();
        if (ativo) focarCombatente(ativo.id);
      };
    }
    const btnAlertMute = document.getElementById('btn-turn-alert-mute');
    if (btnAlertMute) btnAlertMute.onclick = alternarMudo;

    const btnAlertClose = document.getElementById('btn-turn-alert-close');
    if (btnAlertClose) btnAlertClose.onclick = esconderAlertaTurno;

    renderBarraVTT();
    verificarAlertaTurno();
  }

  return {
    init,
    obterLista,
    obterRodada,
    obterAtivo,
    encontrarTokensDoCombatente,
    encontrarTokenPrincipal,
    obterIdsTokensTurnoAtivo,
    ehMeuTurno,
    adicionar,
    adicionarUm,
    editarValor,
    remover,
    proximoTurno,
    turnoAnterior,
    zerar,
    aplicarSincronizacao,
    focarCombatente,
    alternarRecolhido,
    alternarMudo,
    tocarBipTurno,
    verificarAlertaTurno,
    esconderAlertaTurno,
    marcarFimDeTurno,
    renderBarraVTT,
    renderTudo,
    getTurnoEncerradoInfo: () => turnoEncerradoInfo,
    isMudo: () => alertaMudo,
    isRecolhido: () => recolhido
  };
})();
