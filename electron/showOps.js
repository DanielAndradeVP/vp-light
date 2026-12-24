/**
 * showOps.js — Alterações de show feitas por ferramentas (CLI e API local).
 *
 * Função pura sobre o objeto do show: tudo ou nada. Não existe operação de
 * exclusão — aparelho sem uso é DESATIVADO, para o usuário nunca perder cadastro.
 */

const crypto = require('crypto');
const show = require('./show');
const library = require('./scriptLibrary');
const fixtureAdapter = require('./adapter');
const rules = require('./fixtureRules');
const { selectFixtures } = require('./fixtureSelect');
const { GENERIC_PROFILE_ID } = require('./fixtureProfiles');

const SCENE_KEYS = 'ASDFGHJKLZXCV'.split('');
const PAGE_IDS = Array.from({ length: 10 }, (_, i) => String(i + 1));

const FIXTURE_FIELDS = [
  'name', 'manufacturer', 'model', 'note', 'fixtureType', 'startChannel', 'channels', 'group', 'tags',
  'posX', 'posY', 'adapters', 'enabled', 'panOffset', 'tiltOffset', 'virtualPanTiltSpeed',
  'tiltCalibration', 'manualFunctionValue', 'source',
];
const FIXTURE_OPS = new Set(['fixture.add', 'fixture.update', 'fixture.disable', 'fixture.enable']);

function pickFields(input) {
  const unknown = Object.keys(input).filter(k => !FIXTURE_FIELDS.includes(k));
  if (unknown.length) throw new Error(`campo(s) de aparelho desconhecido(s): ${unknown.join(', ')}`);
  const out = { ...input };
  if (out.channels) {
    if (!Array.isArray(out.channels) || !out.channels.length) throw new Error('"channels" deve ser uma lista não vazia');
    out.channels = out.channels.map(rules.normalizeAlias);
  }
  return out;
}

function requireFixture(data, idOrName) {
  const fixture = rules.findFixture(data.fixtures, idOrName);
  if (!fixture) throw new Error(`aparelho não encontrado: "${idOrName}"`);
  return fixture;
}

function assertUniqueName(data, name, selfId) {
  const clash = data.fixtures.find(f => f.id !== selfId && rules.normalizeAlias(f.name) === rules.normalizeAlias(name));
  if (clash) throw new Error(`já existe um aparelho chamado "${clash.name}"`);
}

function addFixture(data, { fixture }) {
  const fields = pickFields(fixture || {});
  for (const required of ['name', 'fixtureType', 'startChannel', 'channels']) {
    if (fields[required] === undefined || fields[required] === '') throw new Error(`aparelho sem "${required}"`);
  }
  assertUniqueName(data, fields.name);
  const created = {
    enabled: true,
    group: '',
    tags: [],
    posX: 0,
    posY: 0,
    ...fields,
    id: `fixture_${crypto.randomUUID()}`,
    channelCount: fields.channels.length,
    profileId: GENERIC_PROFILE_ID,
  };
  data.fixtures.push(created);
  return { id: created.id, name: created.name };
}

function updateFixture(data, { id, patch }) {
  const fixture = requireFixture(data, id);
  const fields = pickFields(patch || {});
  if (fields.name) assertUniqueName(data, fields.name, fixture.id);
  Object.assign(fixture, fields);
  if (fields.channels) fixture.channelCount = fields.channels.length;
  return { id: fixture.id, name: fixture.name };
}

function setEnabled(data, { id }, enabled) {
  const fixture = requireFixture(data, id);
  fixture.enabled = enabled;
  return { id: fixture.id, name: fixture.name, enabled };
}

function registerScript(data, op, context) {
  const { entry, label, color, page = 1, key, replace = false } = op;
  if (!show.isSafeRelativeEntry(entry) || !entry.endsWith('.js')) throw new Error(`nome de script inválido: "${entry}"`);
  if (context.scriptExists && !context.scriptExists(entry)) throw new Error(`script não encontrado: ${entry}`);

  const id = show.slugifyScriptId(entry.replace(/\.js$/, ''));
  let scriptLibrary = data.scriptLibrary || {};
  const patch = { label: label || id, color };
  scriptLibrary = scriptLibrary[id]
    ? library.updateEntry(scriptLibrary, id, { entry, label, color })
    : library.registerEntry(scriptLibrary, id, entry, patch);
  data.scriptLibrary = scriptLibrary;
  data.scriptSchemaVersion = show.SCRIPT_SCHEMA_VERSION;
  if (!key) return { id };

  const pages = show.normalizeScriptPages(data.scriptPages);
  const pageId = `page-${page}`;
  const occupant = library.resolveScriptSlot(scriptLibrary, pages, pageId, key);
  if (occupant && occupant.scriptId !== id && !replace) {
    throw new Error(`${key} da página ${page} já tem "${occupant.entry.label}" (use replace para trocar)`);
  }
  data.scriptPages = library.forceAssociateEntry(scriptLibrary, pages, id, pageId, key);
  return { id, page: Number(page), key };
}

/**
 * Converte "looks" (quais aparelhos + o que fazer) em canais DMX.
 * Ex.: { select: { type: 'par' }, color: 'blue', dimmer: 0.6 }
 */
function looksToChannels(data, looks) {
  const channels = {};
  const warnings = [];
  const deps = {
    getFixture: (idOrName) => rules.findFixture(data.fixtures, idOrName),
    getChannelByAlias: rules.getFixtureChannelByAlias,
    isEnabled: rules.isFixtureEnabled,
    writeChannel: (ch, value) => { channels[String(ch)] = value; },
  };
  for (const look of looks) {
    const targets = look.id
      ? [requireFixture(data, look.id)]
      : selectFixtures(data.fixtures, look.select || {});
    if (!targets.length) {
      warnings.push(`nenhum aparelho para ${JSON.stringify(look.select || {})}`);
      continue;
    }
    for (const fixture of targets) {
      const results = [];
      if (look.dimmer !== undefined) results.push(fixtureAdapter.setDimmer(deps, fixture.id, look.dimmer));
      if (look.color !== undefined) results.push(fixtureAdapter.setColor(deps, fixture.id, look.color));
      if (look.panTilt !== undefined) results.push(fixtureAdapter.setPanTilt(deps, fixture.id, look.panTilt));
      for (const [alias, value] of Object.entries(look.raw || {})) {
        const channel = rules.getFixtureChannelByAlias(fixture, alias);
        if (channel) deps.writeChannel(channel, Math.max(0, Math.min(255, Math.round(Number(value) || 0))));
        else results.push({ ok: false, message: `canal "${alias}" não existe` });
      }
      for (const result of results.filter(r => r && !r.ok)) {
        warnings.push(`${fixture.name}: ${result.message || result.reason || result.code}`);
      }
    }
  }
  return { channels, warnings };
}

function setScene(data, op) {
  const page = String(op.page ?? 1);
  const key = String(op.key || '').toUpperCase();
  if (!PAGE_IDS.includes(page)) throw new Error(`página de cena inválida: ${page} (1 a 10)`);
  if (!SCENE_KEYS.includes(key)) throw new Error(`tecla de cena inválida: "${op.key}" (${SCENE_KEYS.join('')})`);
  data.pages = data.pages || {};
  const pageData = data.pages[page] || { name: `Página ${page}`, scenes: {} };
  if (pageData.scenes?.[key] && !op.replace) {
    throw new Error(`tecla ${key} da página ${page} já tem a cena "${pageData.scenes[key].name}" (use replace para trocar)`);
  }
  const built = op.looks ? looksToChannels(data, op.looks) : { channels: { ...(op.channels || {}) }, warnings: [] };
  if (!Object.keys(built.channels).length) {
    throw new Error(`a cena ficaria vazia${built.warnings.length ? `: ${built.warnings.join('; ')}` : ''}`);
  }
  pageData.scenes = { ...(pageData.scenes || {}), [key]: {
    name: op.name || `Cena ${key}`,
    color: op.color || '#2255ff',
    channels: built.channels,
  } };
  data.pages[page] = pageData;
  return { page: Number(page), key, channels: Object.keys(built.channels).length, warnings: built.warnings };
}

const HANDLERS = {
  'fixture.add': addFixture,
  'fixture.update': updateFixture,
  'fixture.disable': (data, op) => setEnabled(data, op, false),
  'fixture.enable': (data, op) => setEnabled(data, op, true),
  'script.register': registerScript,
  'scene.set': setScene,
};

/**
 * @param {object} current show carregado (não é modificado)
 * @param {Array} ops
 * @param {{scriptExists?: (entry:string)=>boolean}} [context]
 * @returns {{show: object, results: Array}} lança se qualquer operação falhar
 */
function applyOps(current, ops, context = {}) {
  if (!Array.isArray(ops) || !ops.length) throw new Error('nenhuma operação informada');
  const data = structuredClone(current);
  data.fixtures = data.fixtures || [];
  const results = ops.map((op, index) => {
    const handler = HANDLERS[op?.op];
    if (!handler) throw new Error(`operação ${index + 1}: desconhecida "${op?.op}" (${Object.keys(HANDLERS).join(', ')})`);
    try {
      return { op: op.op, ...handler(data, op, context) };
    } catch (error) {
      throw new Error(`operação ${index + 1} (${op.op}): ${error.message}`);
    }
  });
  show.validateFixtures(data.fixtures);
  return { show: data, results };
}

const changesFixtures = (ops) => (ops || []).some(op => FIXTURE_OPS.has(op?.op));

module.exports = { applyOps, changesFixtures, SCENE_KEYS };
