window.RPG = window.RPG || {};

window.RPG.launcher = (function () {
  let aberto = true;

  function renderPerfilCard() {
    if (!RPG.profile) return;
    const p = RPG.profile.getProfile();
    const av = document.getElementById('ln-profile-avatar');
    const nm = document.getElementById('ln-profile-name');
    const us = document.getElementById('ln-profile-user');
    const pinBadge = document.getElementById('ln-profile-pin-badge');
    const chkSkip = document.getElementById('ln-skip-next');

    RPG.profile.renderAvatarEmElemento(av, p.displayName, p.avatarDataUrl);
    if (nm) nm.textContent = p.displayName || 'Aventureiro';
    if (us) us.textContent = '@' + (p.username || 'aventureiro');
    if (pinBadge) pinBadge.classList.toggle('hidden', !RPG.profile.temPin());
    if (chkSkip) chkSkip.checked = !!p.skipLauncher;
  }

  function renderListaGruposLauncher() {
    const lista = document.getElementById('ln-groups-list');
    if (!lista || !RPG.groups) return;
    const grupos = RPG.groups.getGrupos();
    lista.innerHTML = '';

    if (!grupos.length) {
      lista.innerHTML = '<div class="ln-groups-empty">Nenhum grupo salvo ainda. Crie um grupo ou entre com um código!</div>';
      return;
    }

    grupos.forEach((g) => {
      const row = document.createElement('div');
      row.className = 'ln-group-row';

      const btnOpen = document.createElement('button');
      btnOpen.type = 'button';
      btnOpen.className = 'ln-group-open-btn';
      btnOpen.innerHTML = `
        <span class="ln-group-ico">${RPG.esc(g.icon || '🐉')}</span>
        <span class="ln-group-info">
          <strong>${RPG.esc(g.name)}${g.hasPassword ? ' 🔒' : ''}</strong>
          <small>${RPG.esc(g.code)} • ${g.isOwner ? 'Dono' : 'Membro'}</small>
        </span>
      `;
      btnOpen.onclick = async () => {
        await salvarUltimoModo('discord');
        fecharLauncher();
        await RPG.groups.abrirGrupo(g.id);
      };

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn-sec btn-xs';
      btnDel.title = 'Remover grupo da lista local';
      btnDel.textContent = '🗑️';
      btnDel.onclick = async (e) => {
        e.stopPropagation();
        await RPG.groups.removerGrupoLocal(g.id);
      };

      row.appendChild(btnOpen);
      row.appendChild(btnDel);
      lista.appendChild(row);
    });
  }

  async function salvarUltimoModo(modo) {
    if (!RPG.profile) return;
    const chk = document.getElementById('ln-skip-next');
    await RPG.profile.definirPreferenciasLauncher({
      skipLauncher: chk ? !!chk.checked : undefined,
      lastMode: modo
    });
  }

  function abrirLauncher() {
    aberto = true;
    const ov = document.getElementById('launcher-overlay');
    if (ov) ov.classList.remove('hidden');
    if (RPG.tutorial) RPG.tutorial.fecharSemMarcar && RPG.tutorial.fecharSemMarcar();
    renderPerfilCard();
    renderListaGruposLauncher();
  }

  function fecharLauncher() {
    aberto = false;
    const ov = document.getElementById('launcher-overlay');
    if (ov) ov.classList.add('hidden');
  }

  async function entrarModoRpgMestre() {
    await salvarUltimoModo('rpg_gm');
    fecharLauncher();
    if (RPG.groups) RPG.groups.ativarLayoutDiscord(false);
    if (RPG.net && !RPG.state.souMestre) {
      RPG.net.sairDaSala();
    }
    if (RPG.vtt) RPG.vtt.redimensionar();
    if (RPG.tutorial && RPG.tutorial.abrirSePrimeiraVezNoRpg) {
      RPG.tutorial.abrirSePrimeiraVezNoRpg();
    }
  }

  async function entrarModoRpgJogador(codigoRaw) {
    const codigo = String(codigoRaw || '').trim();
    const err = document.getElementById('ln-rpg-join-error');
    if (!codigo) {
      if (err) {
        err.textContent = 'Cole o ID ou link de convite do Mestre.';
        err.classList.remove('hidden');
      }
      return;
    }
    if (err) { err.textContent = ''; err.classList.add('hidden'); }

    let idLimpo = codigo;
    try {
      if (codigo.includes('?')) {
        const u = new URL(codigo.startsWith('http') ? codigo : 'https://mesa.local/' + codigo);
        const s = u.searchParams.get('sala');
        if (s) idLimpo = s.trim();
      }
    } catch (e) {}

    await salvarUltimoModo('rpg_player');
    fecharLauncher();
    if (RPG.groups) RPG.groups.ativarLayoutDiscord(false);
    const inpDest = document.getElementById('id-destino');
    if (inpDest) inpDest.value = idLimpo;
    if (RPG.net) RPG.net.conectarEm(idLimpo);
    if (RPG.vtt) RPG.vtt.redimensionar();
    if (RPG.tutorial && RPG.tutorial.abrirSePrimeiraVezNoRpg) {
      RPG.tutorial.abrirSePrimeiraVezNoRpg();
    }
  }

  async function entrarModoDiscord() {
    await salvarUltimoModo('discord');
    fecharLauncher();
    if (RPG.groups) {
      const lista = RPG.groups.getGrupos();
      if (lista.length) {
        await RPG.groups.abrirGrupo(lista[0].id);
      } else {
        const padrao = await RPG.groups.criarGrupo({ name: 'Taverna dos Amigos', icon: '🐉' });
        await RPG.groups.abrirGrupo(padrao.id);
      }
    }
  }

  function aoDesbloquearPerfil() {
    renderPerfilCard();
    renderListaGruposLauncher();
    decidirFluxoInicial();
  }

  async function decidirFluxoInicial() {
    const params = new URLSearchParams(window.location.search);
    const salaParam = (params.get('sala') || '').trim();
    const grupoParam = (params.get('grupo') || '').trim();

    if (salaParam) {
      const inpRpg = document.getElementById('ln-rpg-code');
      if (inpRpg) inpRpg.value = salaParam;
      const inpDest = document.getElementById('id-destino');
      if (inpDest) inpDest.value = salaParam;
    }
    if (grupoParam) {
      const inpGrp = document.getElementById('ln-discord-code');
      if (inpGrp) inpGrp.value = grupoParam;
    }

    const prof = RPG.profile ? RPG.profile.getProfile() : null;
    if (prof && prof.skipLauncher && !salaParam && !grupoParam) {
      if (prof.lastMode === 'discord') {
        await entrarModoDiscord();
        return;
      }
      await entrarModoRpgMestre();
      return;
    }

    abrirLauncher();
  }

  async function init() {
    const btnEditProf = document.getElementById('ln-btn-edit-profile');
    if (btnEditProf) btnEditProf.onclick = () => { if (RPG.profile) RPG.profile.abrirModal(false); };

    const chkSkip = document.getElementById('ln-skip-next');
    if (chkSkip) {
      chkSkip.onchange = () => {
        if (RPG.profile) RPG.profile.definirPreferenciasLauncher({ skipLauncher: !!chkSkip.checked });
      };
    }

    const btnMestre = document.getElementById('ln-btn-rpg-gm');
    if (btnMestre) btnMestre.onclick = () => entrarModoRpgMestre();

    const btnJog = document.getElementById('ln-btn-rpg-join');
    const inpRpg = document.getElementById('ln-rpg-code');
    if (btnJog) btnJog.onclick = () => entrarModoRpgJogador(inpRpg ? inpRpg.value : '');
    if (inpRpg) inpRpg.addEventListener('keydown', (e) => { if (e.key === 'Enter') entrarModoRpgJogador(inpRpg.value); });

    const btnDiscord = document.getElementById('ln-btn-discord-open');
    const btnCreateGrp = document.getElementById('ln-btn-group-create');
    const btnJoinGrp = document.getElementById('ln-btn-group-join');
    const inpGrpCode = document.getElementById('ln-discord-code');
    const inpGrpPass = document.getElementById('ln-discord-pass');

    if (btnDiscord) btnDiscord.onclick = () => entrarModoDiscord();
    if (btnCreateGrp) btnCreateGrp.onclick = () => { if (RPG.groups) RPG.groups.abrirModalGrupo('criar'); };
    if (btnJoinGrp) {
      btnJoinGrp.onclick = async () => {
        const cod = inpGrpCode ? inpGrpCode.value.trim() : '';
        const pass = inpGrpPass ? inpGrpPass.value.trim() : '';
        if (!cod) {
          if (RPG.groups) RPG.groups.abrirModalGrupo('entrar');
          return;
        }
        await salvarUltimoModo('discord');
        fecharLauncher();
        await RPG.groups.entrarEmGrupoPorCodigo(cod, pass);
      };
    }
    if (inpGrpCode) {
      inpGrpCode.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && btnJoinGrp) btnJoinGrp.click();
      });
    }

    const btnSwitchRpg = document.getElementById('btn-trocar-modo-rpg');
    const btnSwitchDc = document.getElementById('btn-trocar-modo-discord');
    if (btnSwitchRpg) btnSwitchRpg.onclick = abrirLauncher;
    if (btnSwitchDc) btnSwitchDc.onclick = abrirLauncher;

    // Carrega perfil e grupos criptografados do armazenamento local
    if (RPG.profile) await RPG.profile.carregar();
    if (RPG.groups) await RPG.groups.carregar();

    renderPerfilCard();
    renderListaGruposLauncher();

    if (RPG.profile && !RPG.profile.estaDesbloqueado()) {
      abrirLauncher();
      RPG.profile.abrirModalUnlock();
    } else {
      await decidirFluxoInicial();
    }
  }

  return {
    init,
    abrirLauncher,
    fecharLauncher,
    renderPerfilCard,
    renderListaGruposLauncher,
    entrarModoRpgMestre,
    entrarModoRpgJogador,
    entrarModoDiscord,
    aoDesbloquearPerfil,
    estaAberto: () => aberto
  };
})();
