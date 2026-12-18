window.RPG = window.RPG || {};

window.RPG.backup = (function () {
  const APP_ID = 'mesa-rpg-online-p2p';
  const SCHEMA_VERSION = 1;
  const KEY_LAST_CAMPAIGN = 'rpg_last_campaign_backup';
  const KEY_LAST_SHEET = 'rpg_last_sheet_backup';

  let incluirMidiaPadrao = true;
  let feedbackMestre = { tipo: '', texto: '' };
  let importacaoPendente = null; // { tipo, payload, resumo }

  function souMestre() {
    return !RPG.permissions || RPG.permissions.isGM();
  }

  function dataArquivo(d = new Date()) {
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }

  function formatarDataHora(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const dia = String(d.getDate()).padStart(2, '0');
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const ano = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${dia}/${mes}/${ano} às ${hh}:${mm}`;
  }

  function obterUltimoBackup(chave = KEY_LAST_CAMPAIGN) {
    try {
      return localStorage.getItem(chave) || '';
    } catch (e) {
      return '';
    }
  }

  function salvarUltimoBackup(chave, iso) {
    try {
      localStorage.setItem(chave, iso);
    } catch (e) {}
  }

  function obterNomeMapaAtual() {
    if (RPG.state.mapaPresetId) {
      const meta = RPG.presetMaps && RPG.presetMaps.obterPreset ? RPG.presetMaps.obterPreset(RPG.state.mapaPresetId) : null;
      return meta ? meta.nome : RPG.state.mapaPresetId;
    }
    if (RPG.state.mapaDataUrl) return 'Mapa personalizado (imagem)';
    return 'Grid escuro padrão (sem mapa)';
  }

  function coletarHistoricoChat(limite = 50) {
    const feed = document.getElementById('chat');
    if (!feed) return [];
    const nos = Array.from(feed.children).slice(-limite);
    return nos.map((el) => ({
      classe: el.className || 'msg',
      texto: (el.textContent || '').trim()
    })).filter((m) => m.texto);
  }

  function clonarSeguro(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  async function gerarPayloadCampanha(incluirMidia = true) {
    const gridCfg = RPG.vtt && RPG.vtt.getGridConfig
      ? RPG.vtt.getGridConfig()
      : { mostrarGrid: true, grudarGrid: true };

    const tokensLimpos = {};
    Object.entries(RPG.state.tokens || {}).forEach(([id, t]) => {
      if (!t || typeof t !== 'object') return;
      const copia = clonarSeguro(t);
      if (!Array.isArray(copia.conditions)) copia.conditions = [];
      if (!incluirMidia) {
        copia.imgHash = '';
      }
      tokensLimpos[id] = copia;
    });

    let meusMapas = [];
    let tokenImages = {};
    if (incluirMidia) {
      if (RPG.vtt && RPG.vtt.listarMeusMapas) {
        try {
          meusMapas = await RPG.vtt.listarMeusMapas();
        } catch (e) {
          meusMapas = [];
        }
      }
      tokenImages = clonarSeguro(RPG.state.tokenImages || {});
    }

    return {
      app: APP_ID,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      tipo: 'campanha',
      incluirMidia: !!incluirMidia,
      data: {
        vtt: {
          mapaPresetId: RPG.state.mapaPresetId || null,
          mapaDataUrl: incluirMidia ? (RPG.state.mapaDataUrl || null) : null,
          mapaNome: obterNomeMapaAtual(),
          mostrarGrid: !!gridCfg.mostrarGrid,
          grudarGrid: !!gridCfg.grudarGrid,
          fogEnabled: !!RPG.state.fogEnabled,
          fogRevealed: clonarSeguro(RPG.state.fogRevealed || []),
          battleMode: !!RPG.state.battleMode,
          tokens: tokensLimpos
        },
        iniciativa: clonarSeguro(RPG.state.iniciativa || []),
        iniciativaRodada: Math.max(1, Number(RPG.state.iniciativaRodada) || 1),
        gmNotes: String(RPG.state.gmNotes || ''),
        savedNpcs: clonarSeguro(RPG.state.savedNpcs || []),
        historicoChat: coletarHistoricoChat(50),
        sheet: clonarSeguro(RPG.state.sheet || RPG.DEFAULT_SHEET),
        customSpells: clonarSeguro(RPG.state.customSpells || []),
        monsterFavorites: clonarSeguro(RPG.state.monsterFavorites || []),
        tokenImages,
        meusMapas
      }
    };
  }

  function gerarPayloadFicha() {
    return {
      app: APP_ID,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      tipo: 'ficha',
      data: {
        sheet: clonarSeguro(RPG.state.sheet || RPG.DEFAULT_SHEET)
      }
    };
  }

  function baixarJson(payload, nomeArquivo) {
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1500);
    return jsonStr.length;
  }

  async function exportarCampanha(incluirMidia = incluirMidiaPadrao) {
    if (!souMestre()) return { ok: false, erro: 'Apenas o Mestre pode exportar o backup da campanha.' };
    const payload = await gerarPayloadCampanha(incluirMidia);
    const nomeArquivo = `backup-campanha-${dataArquivo()}.json`;
    const bytes = baixarJson(payload, nomeArquivo);
    salvarUltimoBackup(KEY_LAST_CAMPAIGN, payload.exportedAt);

    const kb = Math.max(1, Math.round(bytes / 1024));
    feedbackMestre = {
      tipo: 'ok',
      texto: `✅ Backup exportado: ${nomeArquivo} (${kb} KB • ${incluirMidia ? 'completo com mapas e retratos' : 'modo leve sem imagens'}).`
    };
    RPG.logSistema(`💾 Backup da campanha exportado (${nomeArquivo}, ${kb} KB).`);
    renderPainelMestre();
    return { ok: true, nomeArquivo, payload, bytes };
  }

  function exportarFicha() {
    const payload = gerarPayloadFicha();
    const baseNome = String((RPG.state.sheet && RPG.state.sheet.nome) || 'personagem')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase() || 'personagem';
    const nomeArquivo = `ficha-${baseNome}-${dataArquivo()}.json`;
    const bytes = baixarJson(payload, nomeArquivo);
    salvarUltimoBackup(KEY_LAST_SHEET, payload.exportedAt);

    const kb = Math.max(1, Math.round(bytes / 1024));
    RPG.logSistema(`💾 Ficha exportada: ${nomeArquivo} (${kb} KB).`);
    return { ok: true, nomeArquivo, payload, bytes };
  }

  function validarArquivoBackup(textoJson, tipoEsperado = 'campanha') {
    if (typeof textoJson !== 'string' || !textoJson.trim()) {
      return { ok: false, erro: 'O arquivo selecionado está vazio.' };
    }

    let obj;
    try {
      obj = JSON.parse(textoJson);
    } catch (e) {
      return { ok: false, erro: 'Arquivo inválido: o conteúdo não é um JSON válido ou está corrompido.' };
    }

    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { ok: false, erro: 'Formato não reconhecido: o arquivo JSON precisa conter um objeto de backup válido.' };
    }

    if (tipoEsperado === 'campanha') {
      if (obj.app === APP_ID && obj.tipo === 'ficha') {
        return {
          ok: false,
          erro: 'Este arquivo é o backup de uma Ficha individual, não de uma Campanha. Use "Importar Ficha" na aba Ficha 2024.'
        };
      }
      if (obj.app !== APP_ID || obj.tipo !== 'campanha' || !Number.isFinite(Number(obj.schemaVersion)) || !obj.data || typeof obj.data !== 'object') {
        return {
          ok: false,
          erro: 'Arquivo incompatível: este JSON não corresponde a um Backup de Campanha do Mesa RPG Online P2P.'
        };
      }
      if (Number(obj.schemaVersion) > SCHEMA_VERSION) {
        return {
          ok: false,
          erro: `Versão de backup (v${obj.schemaVersion}) mais recente que esta versão do aplicativo (v${SCHEMA_VERSION}).`
        };
      }
      const vtt = obj.data.vtt;
      if (!vtt || typeof vtt !== 'object' || !vtt.tokens || typeof vtt.tokens !== 'object') {
        return {
          ok: false,
          erro: 'Backup de campanha incompleto: dados do tabuleiro (VTT/tokens) ausentes ou corrompidos.'
        };
      }

      const qtdTokens = Object.keys(vtt.tokens).length;
      const qtdMapasSalvos = Array.isArray(obj.data.meusMapas) ? obj.data.meusMapas.length : 0;
      const qtdRetratos = obj.data.tokenImages && typeof obj.data.tokenImages === 'object'
        ? Object.keys(obj.data.tokenImages).length
        : 0;
      const qtdIniciativa = Array.isArray(obj.data.iniciativa) ? obj.data.iniciativa.length : 0;
      const mapaNome = vtt.mapaNome
        || (vtt.mapaPresetId && RPG.presetMaps && RPG.presetMaps.obterPreset(vtt.mapaPresetId)?.nome)
        || (vtt.mapaPresetId || (vtt.mapaDataUrl ? 'Mapa personalizado (imagem)' : 'Grid escuro padrão'));

      return {
        ok: true,
        tipo: 'campanha',
        payload: obj,
        resumo: {
          dataFormatada: formatarDataHora(obj.exportedAt) || 'Data não informada',
          mapaNome,
          qtdTokens,
          qtdMapasSalvos,
          qtdRetratos,
          qtdIniciativa,
          qtdNpcsSalvos: Array.isArray(obj.data.savedNpcs) ? obj.data.savedNpcs.length : 0,
          rodada: Math.max(1, Number(obj.data.iniciativaRodada) || 1),
          temAnotacoes: Boolean(String(obj.data.gmNotes || '').trim()),
          nomeFicha: (obj.data.sheet && obj.data.sheet.nome) || '—',
          nivelFicha: (obj.data.sheet && obj.data.sheet.nivel) || 1,
          incluirMidia: obj.incluirMidia !== false
        }
      };
    }

    // Validação de Ficha individual (aceita novo formato versionado e formato legado)
    if (obj.app === APP_ID && obj.tipo === 'campanha') {
      return {
        ok: false,
        erro: 'Este arquivo é um Backup de Campanha completo. Para restaurá-lo, use "Importar Campanha" no Escudo do Mestre.'
      };
    }

    let sheetData = null;
    let exportedAt = '';
    if (obj.app === APP_ID && obj.tipo === 'ficha') {
      if (Number(obj.schemaVersion) > SCHEMA_VERSION) {
        return { ok: false, erro: `Versão de ficha (v${obj.schemaVersion}) não suportada nesta versão do aplicativo.` };
      }
      if (!obj.data || !obj.data.sheet || typeof obj.data.sheet !== 'object') {
        return { ok: false, erro: 'Backup de ficha corrompido: dados do personagem ausentes.' };
      }
      sheetData = obj.data.sheet;
      exportedAt = obj.exportedAt || '';
    } else if (typeof obj.nome === 'string' && obj.atributos && typeof obj.atributos === 'object') {
      // Compatibilidade retroativa com fichas JSON simples exportadas anteriormente
      sheetData = obj;
    } else {
      return {
        ok: false,
        erro: 'Arquivo inválido: este JSON não parece ser uma Ficha D&D 2024 do Mesa RPG Online P2P.'
      };
    }

    const cls = (RPG.DATA && RPG.DATA.CLASSES || []).find((c) => c.id === sheetData.classeId);
    const esp = (RPG.DATA && RPG.DATA.RACES || []).find((r) => r.id === sheetData.especieId);
    return {
      ok: true,
      tipo: 'ficha',
      payload: {
        app: APP_ID,
        schemaVersion: SCHEMA_VERSION,
        exportedAt,
        tipo: 'ficha',
        data: { sheet: sheetData }
      },
      resumo: {
        dataFormatada: formatarDataHora(exportedAt) || 'Arquivo de ficha',
        nome: sheetData.nome || 'Sem nome',
        nivel: Math.max(1, Math.min(20, Number(sheetData.nivel) || 1)),
        classeNome: (cls && cls.nome) || sheetData.classeId || 'Classe',
        especieNome: (esp && esp.nome) || sheetData.especieId || 'Espécie',
        qtdMagias: Array.isArray(sheetData.magiasConhecidas) ? sheetData.magiasConhecidas.length : 0,
        qtdHistoricoNiveis: Array.isArray(sheetData.levelHistory) ? sheetData.levelHistory.length : 0
      }
    };
  }

  async function aplicarBackupCampanha(payload) {
    if (!souMestre()) return { ok: false, erro: 'Apenas o Mestre pode restaurar um backup de campanha.' };
    const data = payload.data;
    const vtt = data.vtt;

    // 1. Tokens (normaliza conditions e remove órfãos se necessário)
    const tokensRestaurados = {};
    Object.entries(vtt.tokens || {}).forEach(([id, t]) => {
      if (!t || typeof t !== 'object') return;
      const copia = clonarSeguro(t);
      copia.id = copia.id || id;
      if (!Array.isArray(copia.conditions)) copia.conditions = [];
      tokensRestaurados[copia.id] = copia;
    });
    RPG.state.tokens = tokensRestaurados;

    // 2. Retratos e Meus Mapas (se presentes no backup)
    if (payload.incluirMidia !== false) {
      RPG.state.tokenImages = (data.tokenImages && typeof data.tokenImages === 'object')
        ? clonarSeguro(data.tokenImages)
        : {};
      if (Array.isArray(data.meusMapas) && RPG.vtt && RPG.vtt.substituirMeusMapas) {
        await RPG.vtt.substituirMeusMapas(data.meusMapas);
      }
    }

    // 3. Névoa, Modo Batalha e Grid
    RPG.state.fogEnabled = !!vtt.fogEnabled;
    RPG.state.fogRevealed = Array.isArray(vtt.fogRevealed) ? clonarSeguro(vtt.fogRevealed) : [];
    const chkFog = document.getElementById('chk-fog');
    if (chkFog) chkFog.checked = RPG.state.fogEnabled;

    if (RPG.vtt && RPG.vtt.setGridConfig) {
      RPG.vtt.setGridConfig({
        mostrarGrid: vtt.mostrarGrid !== false,
        grudarGrid: vtt.grudarGrid !== false
      });
    }

    RPG.state.battleMode = !!vtt.battleMode;
    RPG.state.pendingActions = [];
    RPG.state.myPendingAction = null;

    // 4. Mapa ativo (preset, imagem custom ou limpo)
    if (RPG.vtt) {
      if (vtt.mapaPresetId && RPG.vtt.carregarMapaPreset(vtt.mapaPresetId)) {
        // carregado
      } else if (vtt.mapaDataUrl) {
        RPG.vtt.carregarMapaDataUrl(vtt.mapaDataUrl);
      } else {
        RPG.vtt.limparMapa();
      }
    }

    // 5. Iniciativa + Rodada
    RPG.state.iniciativa = Array.isArray(data.iniciativa) ? clonarSeguro(data.iniciativa) : [];
    RPG.state.iniciativaRodada = Math.max(1, Number(data.iniciativaRodada) || 1);

    // 6. Caderno, NPCs Salvos, Magias customizadas, Favoritos e Ficha local (+ levelHistory)
    RPG.state.gmNotes = String(data.gmNotes || '');
    if (Array.isArray(data.savedNpcs)) RPG.state.savedNpcs = clonarSeguro(data.savedNpcs);
    if (Array.isArray(data.customSpells)) RPG.state.customSpells = clonarSeguro(data.customSpells);
    if (Array.isArray(data.monsterFavorites)) RPG.state.monsterFavorites = clonarSeguro(data.monsterFavorites);
    if (data.sheet && typeof data.sheet === 'object') {
      RPG.state.sheet = RPG.mergeSheet ? RPG.mergeSheet(data.sheet) : clonarSeguro(data.sheet);
    }

    // 7. Persiste tudo em localStorage
    RPG.saveLocal();

    // 8. Atualiza todas as telas e módulos
    if (RPG.vtt) {
      RPG.vtt.sincronizarPainelToken();
      RPG.vtt.desenhar();
    }
    if (RPG.conditions) RPG.conditions.fecharPopover();
    if (RPG.initiative) RPG.initiative.renderTudo(false);
    if (RPG.permissions) RPG.permissions.aplicarPermissoesUI();
    if (RPG.sheet) RPG.sheet.render();
    if (RPG.compendium) {
      RPG.compendium.renderCompendium();
      RPG.compendium.renderGM();
    }

    // 9. Se houver jogadores conectados via P2P, replica o snapshot completo automaticamente!
    const qtdSync = (RPG.net && RPG.net.sincronizarEstadoCompletoParaTodos)
      ? RPG.net.sincronizarEstadoCompletoParaTodos()
      : 0;

    const msgChat = qtdSync > 0
      ? `📂 Campanha restaurada pelo Mestre! Novo estado sincronizado com ${qtdSync} jogador(es).`
      : '📂 Campanha restaurada com sucesso a partir do backup!';
    const pkt = { tipo: 'chat', autor: '💾 Backup', texto: msgChat };
    RPG.mostrarNoChat(pkt);
    if (qtdSync > 0 && RPG.net) RPG.net.enviarParaTodos(pkt);

    feedbackMestre = { tipo: 'ok', texto: `✅ ${msgChat}` };
    renderPainelMestre();
    return { ok: true, peersSincronizados: qtdSync };
  }

  function aplicarBackupFicha(payload) {
    const sheetData = payload && payload.data && payload.data.sheet;
    if (!sheetData) return { ok: false, erro: 'Dados da ficha ausentes.' };
    RPG.state.sheet = RPG.mergeSheet ? RPG.mergeSheet(sheetData) : clonarSeguro(sheetData);
    RPG.saveLocal();
    if (RPG.sheet) RPG.sheet.render();
    if (RPG.levelup && RPG.levelup.reportarNivelLocal) RPG.levelup.reportarNivelLocal();
    if (RPG.combatBar) RPG.combatBar.render();
    RPG.logSistema(`📂 Ficha restaurada: ${RPG.state.sheet.nome} (Nível ${RPG.state.sheet.nivel}).`);
    return { ok: true };
  }

  function fecharModalConfirmacao() {
    importacaoPendente = null;
    const modal = document.getElementById('backup-confirm-modal');
    if (modal) modal.classList.add('hidden');
  }

  function abrirModalConfirmacao(validacao) {
    const modal = document.getElementById('backup-confirm-modal');
    const titleEl = document.getElementById('bk-modal-title');
    const bodyEl = document.getElementById('bk-modal-summary');
    if (!modal || !bodyEl) return;

    importacaoPendente = validacao;
    const esc = RPG.esc;
    const r = validacao.resumo;

    if (validacao.tipo === 'campanha') {
      if (titleEl) titleEl.textContent = '📂 Confirmar Importação de Campanha';
      bodyEl.innerHTML = `
        <div class="bk-summary-grid">
          <div class="bk-summary-row"><span>📅 Data do backup:</span><strong>${esc(r.dataFormatada)}</strong></div>
          <div class="bk-summary-row"><span>🗺️ Mapa ativo:</span><strong>${esc(r.mapaNome)}</strong></div>
          <div class="bk-summary-row"><span>🎭 Tokens no tabuleiro:</span><strong>${r.qtdTokens}</strong></div>
          <div class="bk-summary-row"><span>⚔️ Iniciativa:</span><strong>${r.qtdIniciativa} combatente(s) • Rodada ${r.rodada}</strong></div>
          <div class="bk-summary-row"><span>📁 Meus Mapas salvos:</span><strong>${r.qtdMapasSalvos} mapa(s)</strong></div>
          <div class="bk-summary-row"><span>🖼️ Retratos de tokens:</span><strong>${r.qtdRetratos} retrato(s)</strong></div>
          <div class="bk-summary-row"><span>📜 Ficha local inclusa:</span><strong>${esc(r.nomeFicha)} (Nv. ${r.nivelFicha})</strong></div>
          <div class="bk-summary-row"><span>🎭 NPCs Salvos do Mestre:</span><strong>${r.qtdNpcsSalvos || 0} NPC(s)</strong></div>
          <div class="bk-summary-row"><span>📓 Caderno do Mestre:</span><strong>${r.temAnotacoes ? 'Contém anotações' : 'Vazio'}</strong></div>
        </div>
        <div class="bk-warning">
          ⚠️ <strong>Substituir os dados atuais?</strong> O tabuleiro, iniciativa, anotações e ficha atuais serão substituídos por este backup${r.incluirMidia ? ' (incluindo mapas e retratos)' : ' (backup leve, mantendo Meus Mapas atuais)'}. Se houver jogadores conectados na sala P2P, a mesa inteira será atualizada automaticamente.
        </div>
      `;
    } else {
      if (titleEl) titleEl.textContent = '📂 Confirmar Importação de Ficha';
      bodyEl.innerHTML = `
        <div class="bk-summary-grid">
          <div class="bk-summary-row"><span>📅 Origem / Data:</span><strong>${esc(r.dataFormatada)}</strong></div>
          <div class="bk-summary-row"><span>🧙 Personagem:</span><strong>${esc(r.nome)}</strong></div>
          <div class="bk-summary-row"><span>⚔️ Espécie e Classe:</span><strong>${esc(r.especieNome)} • ${esc(r.classeNome)} (Nível ${r.nivel})</strong></div>
          <div class="bk-summary-row"><span>✨ Magias na ficha:</span><strong>${r.qtdMagias}</strong></div>
          <div class="bk-summary-row"><span>📚 Snapshots de nível:</span><strong>${r.qtdHistoricoNiveis}</strong></div>
        </div>
        <div class="bk-warning">
          ⚠️ <strong>Substituir os dados atuais da sua Ficha?</strong> O personagem atualmente preenchido na aba Ficha 2024 será substituído por este arquivo.
        </div>
      `;
    }

    modal.classList.remove('hidden');
  }

  function solicitarImportacaoTexto(textoJson, tipoEsperado = 'campanha') {
    const val = validarArquivoBackup(textoJson, tipoEsperado);
    if (!val.ok) {
      if (tipoEsperado === 'campanha') {
        feedbackMestre = { tipo: 'erro', texto: `❌ ${val.erro}` };
        renderPainelMestre();
      }
      RPG.logSistema(`❌ Erro ao importar: ${val.erro}`);
      if (RPG.permissions && RPG.permissions.mostrarToastJogador) {
        RPG.permissions.mostrarToastJogador(`❌ ${val.erro}`, 'recusado');
      }
      return val;
    }
    abrirModalConfirmacao(val);
    return val;
  }

  function lerArquivoEImportar(file, tipoEsperado = 'campanha') {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      solicitarImportacaoTexto(String(reader.result || ''), tipoEsperado);
    };
    reader.onerror = () => {
      const msg = 'Não foi possível ler o arquivo selecionado.';
      if (tipoEsperado === 'campanha') {
        feedbackMestre = { tipo: 'erro', texto: `❌ ${msg}` };
        renderPainelMestre();
      }
      RPG.logSistema(`❌ ${msg}`);
    };
    reader.readAsText(file, 'utf-8');
  }

  async function confirmarImportacaoPendente() {
    if (!importacaoPendente) return { ok: false };
    const atual = importacaoPendente;
    fecharModalConfirmacao();
    if (atual.tipo === 'campanha') {
      return await aplicarBackupCampanha(atual.payload);
    }
    return aplicarBackupFicha(atual.payload);
  }

  function renderPainelMestre() {
    const root = document.getElementById('gm-backup-root');
    if (!root) return;

    if (!souMestre()) {
      root.innerHTML = '';
      return;
    }

    const esc = RPG.esc;
    const ultimoIso = obterUltimoBackup(KEY_LAST_CAMPAIGN);
    const ultimoTxt = ultimoIso
      ? `🕒 Último backup exportado: ${formatarDataHora(ultimoIso)}`
      : '🕒 Nenhum backup exportado ainda nesta máquina';

    const feedbackHtml = feedbackMestre.texto
      ? `<div class="${feedbackMestre.tipo === 'erro' ? 'monster-error' : 'monster-feedback'}">${esc(feedbackMestre.texto)}</div>`
      : '';

    root.innerHTML = `
      <div class="card">
        <div class="row between">
          <div>
            <strong>💾 Backup &amp; Restauração da Campanha (.json)</strong>
            <div id="gm-backup-last" class="meta-line" style="margin-top:2px;">${esc(ultimoTxt)}</div>
          </div>
          <div class="row">
            <button id="gm-btn-export-camp" class="btn-green">💾 Exportar Campanha (.json)</button>
            <button id="gm-btn-import-camp" class="btn-amber">📂 Importar Campanha (.json)</button>
            <input id="gm-input-import-camp" type="file" accept=".json,application/json" hidden />
          </div>
        </div>
        <div class="row between bk-options-bar">
          <label class="chk" title="Marcado: inclui mapas do IndexedDB e retratos de tokens. Desmarcado: gera arquivo leve apenas com dados e IDs de mapas pré-prontos.">
            <input id="gm-backup-media" type="checkbox" ${incluirMidiaPadrao ? 'checked' : ''} />
            Incluir mapas e retratos salvos
          </label>
          <span class="meta-line">Salva tabuleiro, tokens, condições, névoa, iniciativa, caderno, ficha e histórico de níveis.</span>
        </div>
        <div id="gm-backup-feedback">${feedbackHtml}</div>
      </div>
    `;

    const chkMedia = document.getElementById('gm-backup-media');
    if (chkMedia) {
      chkMedia.onchange = (e) => { incluirMidiaPadrao = !!e.target.checked; };
    }

    const btnExp = document.getElementById('gm-btn-export-camp');
    if (btnExp) {
      btnExp.onclick = () => exportarCampanha(incluirMidiaPadrao);
    }

    const btnImp = document.getElementById('gm-btn-import-camp');
    const inpImp = document.getElementById('gm-input-import-camp');
    if (btnImp && inpImp) {
      btnImp.onclick = () => inpImp.click();
      inpImp.onchange = (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) lerArquivoEImportar(f, 'campanha');
        e.target.value = '';
      };
    }
  }

  function init() {
    const btnCancel = document.getElementById('bk-modal-cancel');
    const btnClose = document.getElementById('bk-modal-close');
    const btnConfirm = document.getElementById('bk-modal-confirm');
    const modal = document.getElementById('backup-confirm-modal');

    if (btnCancel) btnCancel.onclick = fecharModalConfirmacao;
    if (btnClose) btnClose.onclick = fecharModalConfirmacao;
    if (btnConfirm) btnConfirm.onclick = () => confirmarImportacaoPendente();
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'backup-confirm-modal') fecharModalConfirmacao();
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') fecharModalConfirmacao();
    });
  }

  return {
    APP_ID,
    SCHEMA_VERSION,
    init,
    renderPainelMestre,
    gerarPayloadCampanha,
    gerarPayloadFicha,
    exportarCampanha,
    exportarFicha,
    validarArquivoBackup,
    solicitarImportacaoTexto,
    lerArquivoEImportar,
    confirmarImportacaoPendente,
    aplicarBackupCampanha,
    aplicarBackupFicha,
    fecharModalConfirmacao,
    obterUltimoBackup,
    formatarDataHora
  };
})();
