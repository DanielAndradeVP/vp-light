/**
 * agentHost.js — Liga o VP Light aberto ao assistente: saída conforme o estado
 * do setup, Modo Configuração, teste de canais e API local.
 */

const outputs = require('./outputs');
const universe = require('./engine/universe');
const { createAgentActions, toRoutes } = require('./agentActions');
const { startControlApi } = require('./controlApi');
const { loadSettings, loadSetupState } = require('./settings');

// Tempo para o quadro de blackout sair pela USB/rede antes de cortar a saída.
const BLACKOUT_GRACE_MS = 200;

function createAgentHost({ paths, getShow, saveShow, showPath, reload, scriptExists, stopAllScripts, onChange }) {
  let configMode = false;
  let probeUsed = false;
  let probeTimer = null;
  let api = null;

  const setup = () => loadSetupState(paths.setupStateFile, { installedLayout: paths.installedLayout });
  const isReady = () => setup().status === 'concluido';

  function syncOutput() {
    outputs.setEnabled(configMode || isReady());
    onChange?.();
  }

  function darken() {
    if (probeTimer) clearTimeout(probeTimer);
    probeTimer = null;
    universe.blackout();
  }

  function setConfigMode(enabled) {
    if (!!enabled === configMode) return state();
    configMode = !!enabled;
    if (configMode) {
      syncOutput();
    } else {
      if (probeUsed) darken();
      probeUsed = false;
      if (isReady()) syncOutput();
      else {
        // Envia o zero antes de desligar, senão o último teste fica aceso.
        outputs.flush(universe.getUniverse());
        setTimeout(syncOutput, BLACKOUT_GRACE_MS);
        onChange?.();
      }
    }
    return state();
  }

  const live = {
    isConfigMode: () => configMode,
    outputStatus: () => outputs.status(),
    showPath,
    syncOutput,
    configureOutput: (settings) => { outputs.configure(settings); syncOutput(); },
    probe: (entries, holdMs) => {
      stopAllScripts('probe');
      darken();
      for (const [channel, value] of entries) universe.setChannel(channel, value);
      probeUsed = true;
      probeTimer = setTimeout(darken, holdMs);
    },
    blackout: () => { stopAllScripts('blackout'); darken(); },
  };

  const actions = createAgentActions({ paths, getShow, saveShow, reload, scriptExists, live });

  function state() {
    const current = setup();
    return {
      installedLayout: paths.installedLayout,
      status: current.status,
      pending: current.pending,
      configMode,
      output: outputs.status(),
      dataDir: paths.dataDir,
      logDir: paths.logDir,
    };
  }

  return {
    /** Antes de qualquer envio: define o destino e se a saída pode ligar. */
    initOutput: () => {
      outputs.setEnabled(isReady());
      outputs.configure(loadSettings(paths.settingsFile).output);
    },
    isReady,
    setConfigMode,
    state,
    start: async () => {
      api = await startControlApi({ handlers: toRoutes(actions), controlFile: paths.controlFile, dataDir: paths.dataDir });
      return api;
    },
    close: async () => { if (probeTimer) clearTimeout(probeTimer); await api?.close(); api = null; },
  };
}

module.exports = { createAgentHost };
