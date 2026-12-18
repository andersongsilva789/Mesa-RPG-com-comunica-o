#!/usr/bin/env node
/**
 * Coleta real e offline-ready do Compêndio SRD (2024 + 5e) para o Mesa RPG Online P2P.
 * - Baixa todas as magias (Truques / 0º até 9º círculo) da Open5e API v2 (srd-2024)
 *   e complementa campos/magias com a D&D 5e API (dnd5eapi.co).
 * - Baixa todas as habilidades de classe (níveis 1 a 20) das 12 classes padrão via dnd5eapi.co
 *   e mescla com as características das classes Homebrew locais.
 * - Preserva 100% das 17 magias originais em pt-BR (incluindo Tecnomagia).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'mesa-rpg-online', 'data');

const OPEN5E_SPELLS_URL = 'https://api.open5e.com/v2/spells/?document__key__in=srd-2024&limit=100';
const DND5E_BASE = 'https://www.dnd5eapi.co';

const MAP_CLASSES = {
  barbarian: { id: 'barbaro', nome: 'Bárbaro' },
  bard: { id: 'bardo', nome: 'Bardo' },
  cleric: { id: 'clerigo', nome: 'Clérigo' },
  druid: { id: 'druida', nome: 'Druida' },
  fighter: { id: 'guerreiro', nome: 'Guerreiro' },
  monk: { id: 'monge', nome: 'Monge' },
  paladin: { id: 'paladino', nome: 'Paladino' },
  ranger: { id: 'ranger', nome: 'Patrulheiro (Ranger)' },
  rogue: { id: 'ladino', nome: 'Ladino' },
  sorcerer: { id: 'feiticeiro', nome: 'Feiticeiro' },
  warlock: { id: 'bruxo', nome: 'Bruxo' },
  wizard: { id: 'mago', nome: 'Mago' }
};

const MAP_ESCOLAS = {
  abjuration: 'Abjuração',
  conjuration: 'Conjuração',
  divination: 'Adivinhação',
  enchantment: 'Encantamento',
  evocation: 'Evocação',
  illusion: 'Ilusão',
  necromancy: 'Necromancia',
  transmutation: 'Transmutação'
};

function slugify(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function normalizarChaveNome(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function textoDe(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  if (typeof val === 'object') return String(val.name || val.display_name || val.key || '');
  return '';
}

function mapearEscola(raw) {
  const txt = textoDe(raw).trim();
  const chave = txt.toLowerCase();
  return MAP_ESCOLAS[chave] || txt || 'Evocação';
}

function mapearClasseNome(raw) {
  const txt = textoDe(raw).trim();
  const chave = txt.toLowerCase().replace(/^srd[-_0-9]*_/, '');
  if (MAP_CLASSES[chave]) return MAP_CLASSES[chave].nome;
  for (const [k, v] of Object.entries(MAP_CLASSES)) {
    if (chave.includes(k) || chave === v.nome.toLowerCase()) return v.nome;
  }
  return txt;
}

function mapearTempo(raw) {
  const s = String(raw || '').trim();
  if (!s) return '1 ação';
  const low = s.toLowerCase();
  if (low === 'action' || low === '1 action') return '1 ação';
  if (low === 'bonus_action' || low === 'bonus action' || low === '1 bonus action') return '1 ação bônus';
  if (low === 'reaction' || low === '1 reaction') return '1 reação';
  return s
    .replace(/\bbonus action\b/gi, 'ação bônus')
    .replace(/\baction\b/gi, 'ação')
    .replace(/\breaction\b/gi, 'reação')
    .replace(/\bminutes\b/gi, 'minutos')
    .replace(/\bminute\b/gi, 'minuto')
    .replace(/\bhours\b/gi, 'horas')
    .replace(/\bhour\b/gi, 'hora');
}

function mapearAlcance(rawText, rangeNum, rangeUnit) {
  const base = String(rawText || '').trim();
  if (!base && rangeNum) {
    const u = String(rangeUnit || 'feet').toLowerCase();
    if (u.startsWith('f')) {
      const m = Math.round(Number(rangeNum) * 0.3 * 10) / 10;
      return `${m} metros (${rangeNum} ft)`;
    }
    return `${rangeNum} ${rangeUnit || ''}`.trim();
  }
  const low = base.toLowerCase();
  if (low === 'self') return 'Pessoal';
  if (low === 'touch') return 'Toque';
  if (low === 'sight') return 'Visão';
  if (low === 'unlimited') return 'Ilimitado';
  if (low === 'special') return 'Especial';

  const mFt = base.match(/^(\d+)\s*(?:feet|foot|ft\.?)$/i);
  if (mFt) {
    const ft = Number(mFt[1]);
    const metros = Math.round(ft * 0.3 * 10) / 10;
    return `${metros} metros`;
  }
  const mMi = base.match(/^(\d+)\s*miles?$/i);
  if (mMi) {
    const km = Math.round(Number(mMi[1]) * 1.6 * 10) / 10;
    return `${km} km`;
  }
  return base
    .replace(/^Self\b/i, 'Pessoal')
    .replace(/^Touch\b/i, 'Toque')
    .replace(/\bfeet\b/gi, 'pés')
    .replace(/\bfoot\b/gi, 'pé')
    .replace(/\bmiles?\b/gi, 'milha(s)');
}

function mapearDuracao(raw, concentracao) {
  let s = String(raw || '').trim();
  if (!s) return 'Instantânea';
  if (/^instantaneous$/i.test(s)) return 'Instantânea';
  if (/^until dispelled$/i.test(s)) return 'Até ser dissipada';
  s = s
    .replace(/\bConcentration,?\s*/gi, '')
    .replace(/\bup to\b/gi, 'até')
    .replace(/\brounds?\b/gi, (m) => (m.endsWith('s') ? 'rodadas' : 'rodada'))
    .replace(/\bminutes?\b/gi, (m) => (m.endsWith('s') ? 'minutos' : 'minuto'))
    .replace(/\bhours?\b/gi, (m) => (m.endsWith('s') ? 'horas' : 'hora'))
    .replace(/\bdays?\b/gi, (m) => (m.endsWith('s') ? 'dias' : 'dia'))
    .replace(/\bUntil dispelled\b/gi, 'Até ser dissipada')
    .replace(/\bSpecial\b/gi, 'Especial')
    .trim();
  if (concentracao && !/^concentra/i.test(s)) {
    return `Concentração, ${s}`;
  }
  return s;
}

function montarComponentes(raw) {
  if (typeof raw.components === 'string' && raw.components.trim()) {
    let comp = raw.components.trim();
    if (raw.material && !comp.includes('(')) comp += ` (${raw.material})`;
    return comp;
  }
  const parts = [];
  if (raw.verbal) parts.push('V');
  if (raw.somatic) parts.push('S');
  if (raw.material || raw.material_specified) {
    const mat = raw.material_specified || (typeof raw.material === 'string' ? raw.material : '');
    parts.push(mat ? `M (${mat})` : 'M');
  }
  if (Array.isArray(raw.components)) {
    const arr = raw.components.map((c) => String(c).toUpperCase());
    if (raw.material && arr.includes('M')) {
      const idx = arr.indexOf('M');
      arr[idx] = `M (${raw.material})`;
    }
    return arr.join(', ');
  }
  return parts.join(', ') || 'V, S';
}

async function fetchJson(url, retries = 3) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const resp = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!resp.ok) throw new Error(`HTTP ${resp.status} em ${url}`);
      return await resp.json();
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw lastErr;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function carregarModuloBrowser(filePath) {
  const code = await fs.readFile(filePath, 'utf8');
  const sandbox = { window: { RPG: { DATA: {} } } };
  vm.runInNewContext(code, sandbox);
  return sandbox.window.RPG.DATA;
}

async function coletarOpen5eSpells() {
  const todos = [];
  let url = OPEN5E_SPELLS_URL;
  let paginas = 0;
  while (url && paginas < 20) {
    paginas++;
    console.log(`[Open5e v2] Baixando página ${paginas}: ${url}`);
    const data = await fetchJson(url);
    if (Array.isArray(data.results)) todos.push(...data.results);
    url = data.next || null;
  }
  console.log(`[Open5e v2] Total recebido (srd-2024): ${todos.length} magias`);
  return todos;
}

async function coletarDnd5eSpells() {
  console.log('[D&D 5e API] Listando magias SRD 5e...');
  const idx = await fetchJson(`${DND5E_BASE}/api/spells`);
  const lista = Array.isArray(idx.results) ? idx.results : [];
  console.log(`[D&D 5e API] Baixando detalhes de ${lista.length} magias (concorrência 10)...`);
  const detalhes = await mapLimit(lista, 10, (item) => fetchJson(`${DND5E_BASE}${item.url}`));
  return detalhes;
}

function normalizarMagiaOpen5e(raw, complemento5e = null) {
  const nomeEn = String(raw.name || '').trim();
  const nivel = Math.max(0, Math.min(9, Number(raw.level ?? 0)));
  const escola = mapearEscola(raw.school || (complemento5e && complemento5e.school));
  const concentracao = Boolean(raw.concentration || (complemento5e && complemento5e.concentration));
  const ritual = Boolean(raw.ritual || (complemento5e && complemento5e.ritual));

  let classesRaw = Array.isArray(raw.classes) ? raw.classes : [];
  if (!classesRaw.length && complemento5e && Array.isArray(complemento5e.classes)) {
    classesRaw = complemento5e.classes;
  }
  const classes = [...new Set(classesRaw.map(mapearClasseNome).filter(Boolean))].sort();

  const descPartes = [];
  if (raw.desc) descPartes.push(String(raw.desc).trim());
  if (raw.higher_level) descPartes.push(`Em Níveis Superiores: ${String(raw.higher_level).trim()}`);
  if (!descPartes.length && complemento5e && Array.isArray(complemento5e.desc)) {
    descPartes.push(complemento5e.desc.join('\n'));
  }

  return {
    id: slugify(nomeEn),
    nome: nomeEn,
    nomeEn,
    nivel,
    escola,
    classes,
    tempo: mapearTempo(raw.casting_time || (complemento5e && complemento5e.casting_time)),
    alcance: mapearAlcance(raw.range_text || raw.range || (complemento5e && complemento5e.range), raw.range, raw.range_unit),
    componentes: montarComponentes(raw),
    duracao: mapearDuracao(raw.duration || (complemento5e && complemento5e.duration), concentracao),
    concentracao,
    ritual,
    fonte: 'SRD 2024 (Open5e v2)',
    desc: descPartes.join('\n\n')
  };
}

function normalizarMagiaDnd5e(raw) {
  const nomeEn = String(raw.name || '').trim();
  const nivel = Math.max(0, Math.min(9, Number(raw.level ?? 0)));
  const concentracao = Boolean(raw.concentration);
  const ritual = Boolean(raw.ritual);
  const classes = [...new Set((raw.classes || []).map(mapearClasseNome).filter(Boolean))].sort();

  const descPartes = [];
  if (Array.isArray(raw.desc) && raw.desc.length) descPartes.push(raw.desc.join('\n'));
  if (Array.isArray(raw.higher_level) && raw.higher_level.length) {
    descPartes.push(`Em Níveis Superiores: ${raw.higher_level.join('\n')}`);
  }

  return {
    id: slugify(nomeEn),
    nome: nomeEn,
    nomeEn,
    nivel,
    escola: mapearEscola(raw.school),
    classes,
    tempo: mapearTempo(raw.casting_time),
    alcance: mapearAlcance(raw.range),
    componentes: montarComponentes(raw),
    duracao: mapearDuracao(raw.duration, concentracao),
    concentracao,
    ritual,
    fonte: 'SRD 5.1 (D&D 5e API)',
    desc: descPartes.join('\n\n')
  };
}

async function coletarHabilidadesClasse(classesLocais) {
  const todas = [];
  const chavesApi = Object.keys(MAP_CLASSES);

  for (const keyApi of chavesApi) {
    const info = MAP_CLASSES[keyApi];
    console.log(`[D&D 5e API] Buscando habilidades de ${info.nome} (${keyApi})...`);
    const listRes = await fetchJson(`${DND5E_BASE}/api/classes/${keyApi}/features`);
    const items = Array.isArray(listRes.results) ? listRes.results : [];
    const detalhes = await mapLimit(items, 8, (it) => fetchJson(`${DND5E_BASE}${it.url}`));

    for (const det of detalhes) {
      const desc = Array.isArray(det.desc) ? det.desc.join('\n') : String(det.desc || '');
      const sub = det.subclass ? textoDe(det.subclass) : '';
      const lowDesc = desc.toLowerCase();
      let tipoAcao = 'Passiva / Característica';
      if (lowDesc.includes('bonus action')) tipoAcao = 'Ação Bônus';
      else if (lowDesc.includes('reaction')) tipoAcao = 'Reação';
      else if (lowDesc.includes('as an action') || lowDesc.includes('use your action')) tipoAcao = 'Ação';

      todas.push({
        id: `feat_${info.id}_${det.index || slugify(det.name)}`,
        classeId: info.id,
        classeNome: info.nome,
        nivel: Number(det.level || 1),
        nome: det.name,
        nomeEn: det.name,
        subclasse: sub,
        tipoAcao,
        fonte: 'SRD 5e (D&D 5e API)',
        desc
      });
    }
  }

  // Mescla características das classes Homebrew e arquétipos locais já existentes em data/classes.js
  for (const cls of classesLocais) {
    const ehHomebrew = !Object.values(MAP_CLASSES).some((m) => m.id === cls.id);
    if (!ehHomebrew) continue;

    for (const feat of cls.caracteristicas || []) {
      todas.push({
        id: `feat_${cls.id}_${slugify(feat.nome)}`,
        classeId: cls.id,
        classeNome: cls.nome,
        nivel: Number(feat.nivel || 1),
        nome: feat.nome,
        nomeEn: feat.nome,
        subclasse: '',
        tipoAcao: 'Característica de Classe',
        fonte: cls.fonte || 'Homebrew Local',
        desc: feat.desc || ''
      });
    }
    for (const sc of cls.subclasses || []) {
      todas.push({
        id: `feat_${cls.id}_sub_${slugify(sc.nome)}`,
        classeId: cls.id,
        classeNome: cls.nome,
        nivel: 3,
        nome: `Arquétipo: ${sc.nome}`,
        nomeEn: sc.nome,
        subclasse: sc.nome,
        tipoAcao: 'Subclasse / Arquétipo',
        fonte: cls.fonte || 'Homebrew Local',
        desc: sc.desc || ''
      });
    }
  }

  // Ordena por classe, nível e nome
  todas.sort((a, b) => a.classeNome.localeCompare(b.classeNome, 'pt-BR') || a.nivel - b.nivel || a.nome.localeCompare(b.nome, 'pt-BR'));
  return todas;
}

async function main() {
  const spellsPath = path.join(DATA_DIR, 'spells.js');
  const classesPath = path.join(DATA_DIR, 'classes.js');
  const featuresPath = path.join(DATA_DIR, 'class-features.js');

  // 1. Lê dados locais existentes para preservar tudo que já está em pt-BR
  const dadosSpellsLocais = await carregarModuloBrowser(spellsPath);
  const dadosClassesLocais = await carregarModuloBrowser(classesPath);
  const magiasOriginais = (dadosSpellsLocais.SPELLS || []).filter(
    (s) => !String(s.fonte || '').includes('Open5e v2') && !String(s.fonte || '').includes('D&D 5e API')
  );
  const classesLocais = dadosClassesLocais.CLASSES || [];
  console.log(`[Local] Preservando ${magiasOriginais.length} magias originais em pt-BR e ${classesLocais.length} classes.`);

  // 2. Coleta real das APIs públicas
  const [open5eSpells, dnd5eSpells] = await Promise.all([
    coletarOpen5eSpells(),
    coletarDnd5eSpells()
  ]);

  const mapa5ePorNome = new Map();
  for (const sp of dnd5eSpells) {
    mapa5ePorNome.set(normalizarChaveNome(sp.name), sp);
  }

  // 3. Merge inteligente: originais pt-BR têm prioridade total (enriquecendo flags/classes se útil)
  const resultadoPorNomeEn = new Map();

  for (const orig of magiasOriginais) {
    const chave = normalizarChaveNome(orig.nomeEn || orig.nome);
    const ref5e = mapa5ePorNome.get(chave);
    const durLow = String(orig.duracao || '').toLowerCase();
    const enriquecida = Object.assign({}, orig, {
      concentracao: orig.concentracao !== undefined ? Boolean(orig.concentracao) : (durLow.includes('concentra') || Boolean(ref5e && ref5e.concentration)),
      ritual: orig.ritual !== undefined ? Boolean(orig.ritual) : Boolean(ref5e && ref5e.ritual)
    });
    resultadoPorNomeEn.set(chave, enriquecida);
  }

  // Adiciona todas as magias SRD 2024 da Open5e v2 (complementando com dnd5eapi quando faltar classe/desc)
  for (const raw of open5eSpells) {
    const chave = normalizarChaveNome(raw.name);
    if (!chave || resultadoPorNomeEn.has(chave)) continue;
    const comp5e = mapa5ePorNome.get(chave) || null;
    resultadoPorNomeEn.set(chave, normalizarMagiaOpen5e(raw, comp5e));
  }

  // Adiciona eventuais magias do SRD 5.1 que não vieram no Open5e SRD 2024
  for (const raw5e of dnd5eSpells) {
    const chave = normalizarChaveNome(raw5e.name);
    if (!chave || resultadoPorNomeEn.has(chave)) continue;
    resultadoPorNomeEn.set(chave, normalizarMagiaDnd5e(raw5e));
  }

  const magiasFinais = Array.from(resultadoPorNomeEn.values());
  // Garante IDs únicos
  const idsUsados = new Set();
  for (const m of magiasFinais) {
    let base = m.id || slugify(m.nomeEn || m.nome);
    let candidato = base;
    let n = 2;
    while (idsUsados.has(candidato)) {
      candidato = `${base}_${n++}`;
    }
    m.id = candidato;
    idsUsados.add(candidato);
  }

  magiasFinais.sort((a, b) => a.nivel - b.nivel || a.nome.localeCompare(b.nome, 'pt-BR'));

  // 4. Coleta todas as habilidades de classe (12 classes SRD + Homebrews locais)
  const habilidadesFinais = await coletarHabilidadesClasse(classesLocais);

  // 5. Grava data/spells.js e data/class-features.js (offline-ready)
  const headerSpells = [
    '// Gerado por scripts/sync-compendium.mjs — Magias pt-BR locais + SRD 2024 (Open5e v2) + SRD 5.1 (D&D 5e API)',
    'window.RPG = window.RPG || {};',
    'window.RPG.DATA = window.RPG.DATA || {};',
    '',
    'window.RPG.DATA.SPELLS = ' + JSON.stringify(magiasFinais, null, 2) + ';',
    ''
  ].join('\n');

  const headerFeatures = [
    '// Gerado por scripts/sync-compendium.mjs — Habilidades de Classe (Níveis 1 a 20) SRD 5e + Homebrews',
    'window.RPG = window.RPG || {};',
    'window.RPG.DATA = window.RPG.DATA || {};',
    '',
    'window.RPG.DATA.CLASS_FEATURES = ' + JSON.stringify(habilidadesFinais, null, 2) + ';',
    ''
  ].join('\n');

  await fs.writeFile(spellsPath, headerSpells, 'utf8');
  await fs.writeFile(featuresPath, headerFeatures, 'utf8');

  // 6. Estatísticas finais
  const porCirculo = {};
  for (let i = 0; i <= 9; i++) porCirculo[i] = 0;
  for (const m of magiasFinais) porCirculo[m.nivel] = (porCirculo[m.nivel] || 0) + 1;

  const porClasseFeat = {};
  for (const h of habilidadesFinais) porClasseFeat[h.classeNome] = (porClasseFeat[h.classeNome] || 0) + 1;

  console.log('\n=== SINCRONIZAÇÃO CONCLUÍDA ===');
  console.log(`Total de magias em data/spells.js: ${magiasFinais.length}`);
  console.log('Magias por círculo:', JSON.stringify(porCirculo));
  console.log(`Total de habilidades em data/class-features.js: ${habilidadesFinais.length}`);
  console.log('Habilidades por classe:', JSON.stringify(porClasseFeat));
}

main().catch((err) => {
  console.error('ERRO na sincronização do compêndio:', err);
  process.exit(1);
});
