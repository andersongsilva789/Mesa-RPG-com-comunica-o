window.RPG = window.RPG || {};

window.RPG.security = (function () {
  const PBKDF2_ITERATIONS = 120000;
  const KEY_DB_NAME = 'mesa_rpg_crypto_keys_v2';
  const KEY_STORE = 'keys';
  const MASTER_KEY_ID = 'local_aes_gcm_key';

  let cachedAesKey = null;
  let safeStorageAvailableCache = null;

  function hasSubtle() {
    return !!(window.crypto && window.crypto.subtle && typeof window.crypto.getRandomValues === 'function');
  }

  function bytesToBase64(bytes) {
    let bin = '';
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) {
      bin += String.fromCharCode(arr[i]);
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(String(b64 || ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  function randomBytes(len = 16) {
    const buf = new Uint8Array(len);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      window.crypto.getRandomValues(buf);
    } else {
      for (let i = 0; i < len; i++) buf[i] = Math.floor(Math.random() * 256);
    }
    return buf;
  }

  function constantTimeEqual(a, b) {
    const sa = String(a || '');
    const sb = String(b || '');
    if (sa.length !== sb.length) return false;
    let diff = 0;
    for (let i = 0; i < sa.length; i++) {
      diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
    }
    return diff === 0;
  }

  function generateNonce(byteLen = 16) {
    return bytesToBase64(randomBytes(byteLen));
  }

  async function sha256Base64(texto) {
    if (!hasSubtle()) {
      throw new Error('Web Crypto API indisponível neste ambiente.');
    }
    const enc = new TextEncoder().encode(String(texto ?? ''));
    const digest = await window.crypto.subtle.digest('SHA-256', enc);
    return bytesToBase64(new Uint8Array(digest));
  }

  // Hash de mão única PBKDF2-SHA256 com salt aleatório (>= 120.000 iterações)
  async function hashSecret(secret, saltBase64 = '', iterations = PBKDF2_ITERATIONS) {
    if (!hasSubtle()) {
      throw new Error('Web Crypto API indisponível para hash PBKDF2.');
    }
    const iters = Math.max(100000, Number(iterations) || PBKDF2_ITERATIONS);
    const saltBytes = saltBase64 ? base64ToBytes(saltBase64) : randomBytes(16);
    const enc = new TextEncoder().encode(String(secret ?? ''));
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc,
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const derivedBits = await window.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: iters,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );
    return {
      alg: 'PBKDF2-SHA256',
      iterations: iters,
      salt: bytesToBase64(saltBytes),
      hash: bytesToBase64(new Uint8Array(derivedBits))
    };
  }

  async function verifySecret(secret, record) {
    if (!record || !record.salt || !record.hash) return false;
    try {
      const check = await hashSecret(secret, record.salt, record.iterations || PBKDF2_ITERATIONS);
      return constantTimeEqual(check.hash, record.hash);
    } catch (e) {
      return false;
    }
  }

  // Prova criptográfica de senha de grupo com nonce anti-replay (nunca envia senha em texto puro no P2P)
  async function computeAuthProof(secret, saltBase64, iterations, nonce) {
    const derived = await hashSecret(secret, saltBase64, iterations || PBKDF2_ITERATIONS);
    return await sha256Base64(`${derived.hash}:${String(nonce || '')}`);
  }

  async function verifyAuthProof(storedHash, nonce, receivedProof) {
    if (!storedHash || !nonce || !receivedProof) return false;
    try {
      const expected = await sha256Base64(`${storedHash}:${String(nonce || '')}`);
      return constantTimeEqual(expected, receivedProof);
    } catch (e) {
      return false;
    }
  }

  // ===== CRIPTOGRAFIA LOCAL REVERSÍVEL (Electron safeStorage DPAPI ou Web Crypto AES-GCM) =====
  function abrirKeyDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB indisponível'));
        return;
      }
      const req = indexedDB.open(KEY_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(KEY_STORE)) {
          db.createObjectStore(KEY_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Erro ao abrir IndexedDB de chaves'));
    });
  }

  async function obterOuCriarChaveAesLocal() {
    if (cachedAesKey) return cachedAesKey;
    if (!hasSubtle()) return null;

    try {
      const db = await abrirKeyDb();
      const existente = await new Promise((resolve, reject) => {
        const tx = db.transaction(KEY_STORE, 'readonly');
        const req = tx.objectStore(KEY_STORE).get(MASTER_KEY_ID);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      if (existente) {
        cachedAesKey = existente;
        db.close();
        return cachedAesKey;
      }

      // Chave AES-GCM 256 bits não-exportável armazenada no IndexedDB local
      const novaChave = await window.crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
      await new Promise((resolve, reject) => {
        const tx = db.transaction(KEY_STORE, 'readwrite');
        tx.objectStore(KEY_STORE).put(novaChave, MASTER_KEY_ID);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      cachedAesKey = novaChave;
      return cachedAesKey;
    } catch (e) {
      return null;
    }
  }

  async function electronSafeStorageDisponivel() {
    if (safeStorageAvailableCache !== null) return safeStorageAvailableCache;
    try {
      if (window.mesaDesktop && typeof window.mesaDesktop.isSafeStorageAvailable === 'function') {
        safeStorageAvailableCache = !!(await window.mesaDesktop.isSafeStorageAvailable());
        return safeStorageAvailableCache;
      }
    } catch (e) {}
    safeStorageAvailableCache = false;
    return false;
  }

  async function encryptLocalJson(data) {
    const json = JSON.stringify(data);

    // 1) Preferência no Electron: safeStorage (Windows DPAPI)
    if (await electronSafeStorageDisponivel()) {
      const cipher = await window.mesaDesktop.safeEncrypt(json);
      if (cipher) {
        return { v: 1, mode: 'electron-safeStorage', data: cipher };
      }
    }

    // 2) Padrão Web / Fallback Electron: AES-GCM 256-bit via Web Crypto API
    const aesKey = await obterOuCriarChaveAesLocal();
    if (aesKey && hasSubtle()) {
      const iv = randomBytes(12);
      const plainBytes = new TextEncoder().encode(json);
      const cipherBuf = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        aesKey,
        plainBytes
      );
      return {
        v: 1,
        mode: 'webcrypto-aes-gcm',
        iv: bytesToBase64(iv),
        data: bytesToBase64(new Uint8Array(cipherBuf))
      };
    }

    // Fallback extremo apenas se ambiente não tiver Web Crypto nem Electron
    return { v: 1, mode: 'plain-fallback', data: json };
  }

  async function decryptLocalJson(envelope) {
    if (!envelope || typeof envelope !== 'object') return null;

    if (envelope.mode === 'electron-safeStorage' && envelope.data) {
      if (await electronSafeStorageDisponivel()) {
        const plain = await window.mesaDesktop.safeDecrypt(envelope.data);
        if (plain !== null && plain !== undefined) {
          return JSON.parse(plain);
        }
      }
      return null;
    }

    if (envelope.mode === 'webcrypto-aes-gcm' && envelope.iv && envelope.data) {
      const aesKey = await obterOuCriarChaveAesLocal();
      if (!aesKey || !hasSubtle()) return null;
      const iv = base64ToBytes(envelope.iv);
      const cipherBytes = base64ToBytes(envelope.data);
      const plainBuf = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        aesKey,
        cipherBytes
      );
      const json = new TextDecoder().decode(plainBuf);
      return JSON.parse(json);
    }

    if (envelope.mode === 'plain-fallback' && typeof envelope.data === 'string') {
      return JSON.parse(envelope.data);
    }

    return null;
  }

  async function saveEncryptedStorage(storageKey, obj) {
    try {
      const env = await encryptLocalJson(obj);
      localStorage.setItem(storageKey, JSON.stringify(env));
      return env.mode;
    } catch (e) {
      return null;
    }
  }

  async function loadEncryptedStorage(storageKey) {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return await decryptLocalJson(parsed);
    } catch (e) {
      return null;
    }
  }

  return {
    PBKDF2_ITERATIONS,
    hasSubtle,
    generateNonce,
    hashSecret,
    verifySecret,
    computeAuthProof,
    verifyAuthProof,
    encryptLocalJson,
    decryptLocalJson,
    saveEncryptedStorage,
    loadEncryptedStorage
  };
})();
