window.RPG = window.RPG || {};

window.RPG.profile = (function () {
  const STORAGE_KEY = 'rpg_v2_profile_enc';
  const DEFAULT_PROFILE = {
    id: '',
    displayName: 'Aventureiro',
    username: 'aventureiro',
    avatarDataUrl: '',
    pinRecord: null, // { alg, iterations, salt, hash } — nunca PIN em texto puro
    skipLauncher: false,
    lastMode: 'rpg_gm', // 'rpg_gm' | 'rpg_player' | 'discord'
    configured: false,
    updatedAt: 0
  };

  let profile = JSON.parse(JSON.stringify(DEFAULT_PROFILE));
  let desbloqueado = true;
  let draftAvatar = '';
  let dicebearSeq = 0;

  function gerarIdLocal() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'usr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  }

  function normalizarUsername(raw) {
    const limpo = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9._-]/g, '');
    return limpo.slice(0, 24) || 'aventureiro';
  }

  function sanitizarNome(raw) {
    return String(raw || '').trim().slice(0, 36) || 'Aventureiro';
  }

  function comprimirAvatarArquivo(file, cb) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const lado = 160;
        const c = document.createElement('canvas');
        c.width = lado;
        c.height = lado;
        const ctx = c.getContext('2d');
        const minLado = Math.min(img.width, img.height);
        const sx = (img.width - minLado) / 2;
        const sy = (img.height - minLado) / 2;
        ctx.drawImage(img, sx, sy, minLado, minLado, 0, 0, lado, lado);
        let dataUrl = '';
        try {
          dataUrl = c.toDataURL('image/webp', 0.82);
        } catch (e) {}
        if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
          dataUrl = c.toDataURL('image/jpeg', 0.82);
        }
        cb(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  async function carregar() {
    let salvo = null;
    if (RPG.security && RPG.security.loadEncryptedStorage) {
      salvo = await RPG.security.loadEncryptedStorage(STORAGE_KEY);
    }
    if (salvo && typeof salvo === 'object') {
      profile = Object.assign(JSON.parse(JSON.stringify(DEFAULT_PROFILE)), salvo);
      if (!profile.id) profile.id = gerarIdLocal();
      profile.displayName = sanitizarNome(profile.displayName);
      profile.username = normalizarUsername(profile.username);
    } else {
      const nomeExistente = document.getElementById('nome') ? document.getElementById('nome').value.trim() : '';
      profile = Object.assign(JSON.parse(JSON.stringify(DEFAULT_PROFILE)), {
        id: gerarIdLocal(),
        displayName: sanitizarNome(nomeExistente || 'Aventureiro'),
        username: normalizarUsername(nomeExistente || 'aventureiro'),
        configured: false
      });
    }

    desbloqueado = !(profile.pinRecord && profile.pinRecord.hash);
    sincronizarComInterface();
    return profile;
  }

  async function salvar() {
    profile.updatedAt = Date.now();
    if (RPG.security && RPG.security.saveEncryptedStorage) {
      await RPG.security.saveEncryptedStorage(STORAGE_KEY, profile);
    }
    sincronizarComInterface();
    if (RPG.launcher && RPG.launcher.renderPerfilCard) RPG.launcher.renderPerfilCard();
    if (RPG.groups && RPG.groups.renderFooterPerfil) RPG.groups.renderFooterPerfil();
  }

  function renderAvatarEmElemento(el, nome, avatarUrl) {
    if (!el) return;
    el.innerHTML = '';
    const inicial = (sanitizarNome(nome)[0] || 'A').toUpperCase();
    if (avatarUrl) {
      const img = document.createElement('img');
      img.src = avatarUrl;
      img.alt = nome || 'Avatar';
      img.onerror = () => {
        el.innerHTML = '';
        el.textContent = inicial;
      };
      el.appendChild(img);
    } else {
      el.textContent = inicial;
    }
  }

  function sincronizarComInterface() {
    const inpNome = document.getElementById('nome');
    if (inpNome && profile.displayName) {
      inpNome.value = profile.displayName;
    }
    RPG.state.profile = {
      id: profile.id,
      displayName: profile.displayName,
      username: profile.username,
      avatarDataUrl: profile.avatarDataUrl || '',
      hasPin: !!(profile.pinRecord && profile.pinRecord.hash)
    };
    if (RPG.net && RPG.net.atualizarMeuStatus) {
      RPG.net.atualizarMeuStatus();
    }
  }

  function atualizarPreviewModal() {
    const prev = document.getElementById('prof-avatar-preview');
    const inpNome = document.getElementById('prof-display-name');
    const btnClear = document.getElementById('prof-btn-avatar-clear');
    renderAvatarEmElemento(prev, (inpNome && inpNome.value) || profile.displayName, draftAvatar);
    if (btnClear) btnClear.disabled = !draftAvatar;
  }

  function abrirModal(primeiroUso = false) {
    const modal = document.getElementById('profile-modal');
    if (!modal) return;
    const titulo = document.getElementById('prof-modal-title');
    const inpNome = document.getElementById('prof-display-name');
    const inpUser = document.getElementById('prof-username');
    const inpPin = document.getElementById('prof-pin');
    const chkRemPin = document.getElementById('prof-remove-pin');
    const wrapRemPin = document.getElementById('prof-remove-pin-wrap');
    const errEl = document.getElementById('prof-error');

    if (titulo) titulo.textContent = primeiroUso ? '👤 Criar Perfil Local' : '👤 Editar / Trocar Perfil Local';
    if (inpNome) inpNome.value = profile.displayName || 'Aventureiro';
    if (inpUser) inpUser.value = profile.username || 'aventureiro';
    if (inpPin) inpPin.value = '';
    if (chkRemPin) chkRemPin.checked = false;
    if (wrapRemPin) wrapRemPin.classList.toggle('hidden', !(profile.pinRecord && profile.pinRecord.hash));
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }

    draftAvatar = profile.avatarDataUrl || '';
    atualizarPreviewModal();
    modal.classList.remove('hidden');
  }

  function fecharModal() {
    const modal = document.getElementById('profile-modal');
    if (modal) modal.classList.add('hidden');
  }

  async function salvarDoModal() {
    const inpNome = document.getElementById('prof-display-name');
    const inpUser = document.getElementById('prof-username');
    const inpPin = document.getElementById('prof-pin');
    const chkRemPin = document.getElementById('prof-remove-pin');
    const errEl = document.getElementById('prof-error');

    const nome = sanitizarNome(inpNome ? inpNome.value : '');
    const user = normalizarUsername((inpUser && inpUser.value) || nome);
    const pinNovo = inpPin ? inpPin.value.trim() : '';
    const removerPin = !!(chkRemPin && chkRemPin.checked);

    if (pinNovo && pinNovo.length < 4) {
      if (errEl) {
        errEl.textContent = '⚠️ Se definir um PIN/senha, use pelo menos 4 caracteres.';
        errEl.classList.remove('hidden');
      }
      return;
    }

    profile.displayName = nome;
    profile.username = user;
    profile.avatarDataUrl = draftAvatar || '';
    profile.configured = true;

    if (removerPin) {
      profile.pinRecord = null;
    } else if (pinNovo) {
      if (RPG.security && RPG.security.hashSecret) {
        profile.pinRecord = await RPG.security.hashSecret(pinNovo);
      }
    }

    desbloqueado = true;
    await salvar();
    fecharModal();
    RPG.logSistema(`👤 Perfil atualizado: ${profile.displayName} (@${profile.username}).`);
  }

  async function resetarParaNovoPerfil() {
    profile = Object.assign(JSON.parse(JSON.stringify(DEFAULT_PROFILE)), {
      id: gerarIdLocal(),
      configured: false
    });
    desbloqueado = true;
    await salvar();
    fecharModalUnlock();
    abrirModal(true);
  }

  function abrirModalUnlock() {
    const modal = document.getElementById('profile-unlock-modal');
    if (!modal) return;
    const av = document.getElementById('unlock-avatar');
    const nm = document.getElementById('unlock-name');
    const inp = document.getElementById('unlock-pin-input');
    const err = document.getElementById('unlock-pin-error');

    renderAvatarEmElemento(av, profile.displayName, profile.avatarDataUrl);
    if (nm) nm.textContent = `${profile.displayName} (@${profile.username})`;
    if (inp) inp.value = '';
    if (err) { err.textContent = ''; err.classList.add('hidden'); }
    modal.classList.remove('hidden');
    setTimeout(() => { if (inp) inp.focus(); }, 60);
  }

  function fecharModalUnlock() {
    const modal = document.getElementById('profile-unlock-modal');
    if (modal) modal.classList.add('hidden');
  }

  async function verificarPinUnlock() {
    const inp = document.getElementById('unlock-pin-input');
    const err = document.getElementById('unlock-pin-error');
    const segredo = inp ? inp.value.trim() : '';
    if (!segredo) {
      if (err) { err.textContent = 'Digite seu PIN/senha para desbloquear.'; err.classList.remove('hidden'); }
      return false;
    }
    const ok = await RPG.security.verifySecret(segredo, profile.pinRecord);
    if (!ok) {
      if (err) { err.textContent = '❌ PIN/senha incorreto. Tente novamente.'; err.classList.remove('hidden'); }
      return false;
    }
    desbloqueado = true;
    fecharModalUnlock();
    if (RPG.launcher && RPG.launcher.aoDesbloquearPerfil) {
      RPG.launcher.aoDesbloquearPerfil();
    }
    return true;
  }

  async function definirPreferenciasLauncher(opts = {}) {
    if (typeof opts.skipLauncher === 'boolean') profile.skipLauncher = opts.skipLauncher;
    if (typeof opts.lastMode === 'string' && opts.lastMode) profile.lastMode = opts.lastMode;
    await salvar();
  }

  function init() {
    const btnClose = document.getElementById('prof-modal-close');
    const btnCancel = document.getElementById('prof-btn-cancel');
    const btnSave = document.getElementById('prof-btn-save');
    const btnUpload = document.getElementById('prof-btn-avatar-upload');
    const inpFile = document.getElementById('prof-avatar-file');
    const btnDice = document.getElementById('prof-btn-avatar-dicebear');
    const btnClear = document.getElementById('prof-btn-avatar-clear');
    const inpNome = document.getElementById('prof-display-name');

    if (btnClose) btnClose.onclick = fecharModal;
    if (btnCancel) btnCancel.onclick = fecharModal;
    if (btnSave) btnSave.onclick = () => { salvarDoModal(); };
    if (inpNome) inpNome.addEventListener('input', atualizarPreviewModal);

    if (btnUpload && inpFile) {
      btnUpload.onclick = () => inpFile.click();
      inpFile.onchange = (e) => {
        const f = e.target.files[0];
        if (f) {
          comprimirAvatarArquivo(f, (dataUrl) => {
            draftAvatar = dataUrl;
            atualizarPreviewModal();
          });
        }
        e.target.value = '';
      };
    }

    if (btnDice) {
      btnDice.onclick = () => {
        dicebearSeq++;
        const base = sanitizarNome(inpNome ? inpNome.value : profile.displayName);
        const seed = encodeURIComponent(dicebearSeq === 1 ? base : `${base}_${dicebearSeq}`);
        draftAvatar = `https://api.dicebear.com/9.x/adventurer/svg?seed=${seed}`;
        atualizarPreviewModal();
      };
    }

    if (btnClear) {
      btnClear.onclick = () => {
        draftAvatar = '';
        atualizarPreviewModal();
      };
    }

    const btnUnlockOk = document.getElementById('unlock-btn-confirm');
    const inpUnlock = document.getElementById('unlock-pin-input');
    const btnUnlockReset = document.getElementById('unlock-btn-new');
    if (btnUnlockOk) btnUnlockOk.onclick = () => { verificarPinUnlock(); };
    if (inpUnlock) inpUnlock.addEventListener('keydown', (e) => { if (e.key === 'Enter') verificarPinUnlock(); });
    if (btnUnlockReset) btnUnlockReset.onclick = () => { resetarParaNovoPerfil(); };
  }

  return {
    init,
    carregar,
    salvar,
    abrirModal,
    fecharModal,
    abrirModalUnlock,
    fecharModalUnlock,
    verificarPinUnlock,
    renderAvatarEmElemento,
    definirPreferenciasLauncher,
    getProfile: () => Object.assign({}, profile),
    estaDesbloqueado: () => desbloqueado,
    temPin: () => !!(profile.pinRecord && profile.pinRecord.hash)
  };
})();
