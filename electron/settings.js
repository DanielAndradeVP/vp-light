/**
 * settings.js — Configuração desta MÁQUINA (saída DMX) e estado do setup.
 * Nada daqui vai no show: o show é portátil, isto não.
 */

const { readJson, writeJson } = require('./jsonFile');

const OUTPUT_TYPES = ['artnet', 'ftdi'];
const SETUP_STATUSES = ['pendente', 'em-andamento', 'concluido'];

const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: 1,
  output: Object.freeze({ type: 'artnet', universe: 0, ftdiSerial: null }),
});

function normalizeSettings(raw) {
  const output = raw?.output || {};
  const type = OUTPUT_TYPES.includes(output.type) ? output.type : DEFAULT_SETTINGS.output.type;
  const universe = Number.isInteger(output.universe) && output.universe >= 0 && output.universe <= 32767
    ? output.universe
    : DEFAULT_SETTINGS.output.universe;
  const ftdiSerial = typeof output.ftdiSerial === 'string' && output.ftdiSerial ? output.ftdiSerial : null;
  return { schemaVersion: 1, output: { type, universe, ftdiSerial } };
}

function loadSettings(file) {
  return normalizeSettings(readJson(file));
}

function saveSettings(file, settings) {
  const next = normalizeSettings(settings);
  writeJson(file, next);
  return next;
}

/**
 * Estado do setup. Sem arquivo: instalação nova = 'pendente' (saída desligada);
 * repositório em modo dev = 'concluido' (o rig desta igreja já está pronto).
 */
function loadSetupState(file, { installedLayout }) {
  const raw = readJson(file);
  const fallback = installedLayout ? 'pendente' : 'concluido';
  const status = SETUP_STATUSES.includes(raw?.status) ? raw.status : fallback;
  return { ...(raw || {}), status, pending: Array.isArray(raw?.pending) ? raw.pending : [] };
}

function saveSetupState(file, state) {
  if (!SETUP_STATUSES.includes(state?.status)) {
    throw new Error(`status de setup inválido: "${state?.status}" (use ${SETUP_STATUSES.join(', ')})`);
  }
  if (state.status === 'concluido' && Array.isArray(state.pending) && state.pending.length > 0) {
    throw new Error(`há ${state.pending.length} pendência(s): o setup não pode ser marcado como concluído`);
  }
  const next = { ...state, updatedAt: new Date().toISOString() };
  writeJson(file, next);
  return next;
}

module.exports = {
  OUTPUT_TYPES, SETUP_STATUSES, DEFAULT_SETTINGS,
  normalizeSettings, loadSettings, saveSettings, loadSetupState, saveSetupState,
};
