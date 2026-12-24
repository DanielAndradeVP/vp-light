/**
 * agentActions.js — O que um assistente (via `vpl`) pode fazer no VP Light.
 *
 * Mesmas regras com o app aberto (API local) ou fechado (CLI direto no arquivo).
 * Tudo que mexe na saída física exige o Modo Configuração, que só o usuário
 * liga, pelo botão na tela.
 */

const { applyOps, changesFixtures } = require('./showOps');
const { backupShow } = require('./backup');
const { loadSettings, saveSettings, loadSetupState, saveSetupState } = require('./settings');

const NEEDS_CONFIG_MODE = 'ative o Modo Configuração na tela do VP Light (aviso no topo) e tente de novo';

/**
 * @param {object} deps
 * @param {object} deps.paths
 * @param {() => object} deps.getShow
 * @param {(show:object) => void} deps.saveShow     grava e passa a ser o show atual
 * @param {(change:{fixtures:boolean}) => void} [deps.reload]  atualiza o runtime e avisa a tela
 * @param {(entry:string) => boolean} deps.scriptExists
 * @param {object} [deps.live]                      presente só com o app aberto
 */
function createAgentActions({ paths, getShow, saveShow, reload = () => {}, scriptExists, live = null }) {
  const setup = () => loadSetupState(paths.setupStateFile, { installedLayout: paths.installedLayout });
  const settings = () => loadSettings(paths.settingsFile);
  const requireConfigMode = () => {
    if (!live) throw new Error('abra o VP Light para usar este comando');
    if (!live.isConfigMode()) throw new Error(NEEDS_CONFIG_MODE);
  };

  return {
    status: () => ({
      appOpen: !!live,
      configMode: live ? live.isConfigMode() : false,
      setup: setup(),
      settings: settings(),
      output: live ? live.outputStatus() : null,
      dataDir: paths.dataDir,
      showFile: paths.showFile,
    }),

    inventory: () => {
      const current = getShow();
      if (!current) throw new Error('nenhum show carregado');
      return {
        fixtures: current.fixtures || [],
        pages: current.pages || {},
        scriptLibrary: current.scriptLibrary || {},
        scriptPages: current.scriptPages || { pages: [] },
      };
    },

    ops: ({ ops, dryRun = false }) => {
      const current = getShow();
      if (!current) throw new Error('nenhum show carregado');
      // Com o rig já em uso, mudar aparelhos ao vivo exige consentimento na tela.
      if (!dryRun && live && changesFixtures(ops) && setup().status === 'concluido' && !live.isConfigMode()) {
        throw new Error(NEEDS_CONFIG_MODE);
      }
      const { show: next, results } = applyOps(current, ops, { scriptExists });
      if (dryRun) return { dryRun: true, results };
      const backup = backupShow(live ? live.showPath() : paths.showFile, paths.backupDir);
      saveShow(next);
      // Só mudança de aparelho reconfigura a saída; cena ou script novo não toca no palco.
      reload({ fixtures: changesFixtures(ops) });
      return { results, backup };
    },

    setSetup: ({ status, pending }) => {
      const state = saveSetupState(paths.setupStateFile, {
        ...setup(),
        status,
        ...(pending === undefined ? {} : { pending }),
      });
      live?.syncOutput();
      return { setup: state };
    },

    setOutput: ({ type, universe, ftdiSerial }) => {
      if (live) requireConfigMode();
      const current = settings().output;
      const next = saveSettings(paths.settingsFile, { output: {
        type: type ?? current.type,
        universe: universe ?? current.universe,
        ftdiSerial: ftdiSerial === undefined ? current.ftdiSerial : ftdiSerial,
      } });
      live?.configureOutput(next.output);
      return { settings: next };
    },

    /** Acende canais isolados para o usuário dizer o que viu no palco. */
    probe: ({ channels, holdMs }) => {
      requireConfigMode();
      const entries = Object.entries(channels || {}).map(([ch, value]) => [Number(ch), Number(value)]);
      if (!entries.length) throw new Error('informe "channels": { "12": 255 }');
      for (const [ch, value] of entries) {
        if (!Number.isInteger(ch) || ch < 1 || ch > 512) throw new Error(`canal inválido: ${ch}`);
        if (!Number.isFinite(value) || value < 0 || value > 255) throw new Error(`valor inválido no canal ${ch}`);
      }
      const hold = Math.max(500, Math.min(60000, Number(holdMs) || 10000));
      live.probe(entries, hold);
      return { channels: Object.fromEntries(entries), holdMs: hold };
    },

    blackout: () => {
      requireConfigMode();
      live.blackout();
      return {};
    },
  };
}

/** Rotas da API local ↔ ações. */
function toRoutes(actions) {
  return {
    'GET /status': () => actions.status(),
    'GET /inventory': () => actions.inventory(),
    'POST /ops': (body) => actions.ops(body),
    'POST /setup': (body) => actions.setSetup(body),
    'POST /output': (body) => actions.setOutput(body),
    'POST /probe': (body) => actions.probe(body),
    'POST /blackout': () => actions.blackout(),
  };
}

module.exports = { createAgentActions, toRoutes };
