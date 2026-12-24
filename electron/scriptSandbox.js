/**
 * scriptSandbox.js — Ambiente em que os scripts de luz rodam.
 *
 * Usado pelo processo principal (palco e Playground 3D) e pela CLI `vpl`
 * (validação), para que um script aprovado na CLI se comporte igual no palco.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fixtureAdapter = require('./adapter');
const rules = require('./fixtureRules');
const { selectFixtures, describeFixture } = require('./fixtureSelect');

// Orçamento de execução por hook de script, em ms. O frame do engine tem 40ms
// (25fps) — 30ms deixa margem pro resto do trabalho do frame (interpolador,
// compositor, Art-Net). Protege contra `while(true)`/recursão infinita num
// script de usuário: `vm` interrompe JS síncrono nos back-edges de loop e em
// chamadas de função (não interrompe uma única chamada nativa bloqueante, mas
// scripts só chamam SetChannel/getChannel/adapter, tudo síncrono e não-bloqueante).
const SCRIPT_HOOK_TIMEOUT_MS = 30;
// Scripts reutilizáveis só pra invocar o hook já definido no contexto — o timeout
// se aplica à chamada em si, não só à definição inicial do script.
const CALL_ON_START = new vm.Script('OnStart();', { filename: 'vp-light:call-onstart.js' });
const CALL_ON_EXECUTE = new vm.Script('OnExecute();', { filename: 'vp-light:call-onexecute.js' });
const CALL_ON_TERMINATE = new vm.Script('OnTerminate();', { filename: 'vp-light:call-onterminate.js' });

/**
 * @param {object} deps
 * @param {() => object|null} deps.getShow        show carregado
 * @param {string} deps.scriptsDir                pasta dos .js (presets mov-/fire-)
 * @param {(ch:number) => boolean} [deps.isLocked] canal preso pela cena ao vivo
 */
function createScriptRuntime({ getShow, scriptsDir, isLocked: defaultIsLocked = () => false }) {
  const MOV_PADRAO_PRESET = path.join(scriptsDir, 'mov-preset.js');
  const FIRE_BASE_PRESET = path.join(scriptsDir, 'fire-base.js');

  const fixtureList = () => getShow()?.fixtures || [];
  const getShowFixture = (idOrName) => rules.findFixture(fixtureList(), idOrName);

  // Resolve o canal DMX real (1-based) de um alias dentro de um fixture do show
  // carregado em memória. Ex.: getFixtureChannel("fixture_123", "strobo") → 2.
  // Retorna null se o fixture não existir ou o alias não estiver mapeado.
  function getFixtureChannel(fixtureId, alias) {
    const fixture = getShowFixture(fixtureId);
    if (!fixture || !rules.isFixtureEnabled(fixture)) return null;
    return rules.getFixtureChannelByAlias(fixture, alias);
  }

  function resolveAdapterValue(fixtureId, alias, adapterKey, logicalValue) {
    return fixtureAdapter.resolve(
      getShowFixture,
      rules.getFixtureChannelByAlias,
      rules.isFixtureEnabled,
      fixtureId,
      alias,
      adapterKey,
      logicalValue,
    );
  }

  // API exposta na sandbox de scripts ao lado de SetChannel e getChannel.
  // `isLocked`: padrão = scene-lock da cena ao vivo. O Playground 3D passa () => false,
  // porque o preview é puro (não mistura com a cena do palco).
  function buildScriptSandbox(buffer, touched, controlledMask, { isLocked = defaultIsLocked } = {}) {
    const SetChannel = (ch, val) => {
      if (isLocked(ch)) return;
      if (ch < 1 || ch > 512) return;
      const idx = ch - 1;
      buffer[idx] = Math.max(0, Math.min(255, Math.round(Number(val))));
      touched[idx] = 1;
      if (controlledMask) controlledMask[idx] = 1;
    };
    const getChannel = (fixtureId, alias) => getFixtureChannel(fixtureId, alias);
    // Dependencias injetadas na API semantica do adapter (Checkpoint 2/3 do
    // adapter semantico) — reusa exatamente a mesma resolucao de fixture/canal
    // e a mesma SetChannel desta camada, sem duplicar offset/calibracao/
    // interpolador (tudo isso ja acontece depois, no compositor/universe).
    const semanticDeps = {
      getFixture: getShowFixture,
      getChannelByAlias: rules.getFixtureChannelByAlias,
      isEnabled: rules.isFixtureEnabled,
      writeChannel: SetChannel,
    };
    const adapter = {
      resolve: (fixtureId, alias, adapterKey, logicalValue) =>
        resolveAdapterValue(fixtureId, alias, adapterKey, logicalValue),
      setColor: (fixtureId, colorName) =>
        fixtureAdapter.setColor(semanticDeps, fixtureId, colorName),
      setDimmer: (fixtureId, intensity) =>
        fixtureAdapter.setDimmer(semanticDeps, fixtureId, intensity),
      setMovementSpeed: (fixtureId, speed) =>
        fixtureAdapter.setMovementSpeed(semanticDeps, fixtureId, speed),
      setPanTilt: (fixtureId, panTilt) =>
        fixtureAdapter.setPanTilt(semanticDeps, fixtureId, panTilt),
      setStrobe: (fixtureId, intent) =>
        fixtureAdapter.setStrobe(semanticDeps, fixtureId, intent),
      setPrism: (fixtureId, intent) =>
        fixtureAdapter.setPrism(semanticDeps, fixtureId, intent),
      setGobo: (fixtureId, value) =>
        fixtureAdapter.setGobo(semanticDeps, fixtureId, value),
      setFocus: (fixtureId, intent) =>
        fixtureAdapter.setFocus(semanticDeps, fixtureId, intent),
      setFrost: (fixtureId, intent) =>
        fixtureAdapter.setFrost(semanticDeps, fixtureId, intent),
      setPrismRotation: (fixtureId, intent) =>
        fixtureAdapter.setPrismRotation(semanticDeps, fixtureId, intent),
      getCapabilities: (fixtureId) =>
        fixtureAdapter.getCapabilities(semanticDeps, fixtureId),
    };
    // Descoberta do rig em tempo de execução: scripts portáteis usam isto em vez de IDs.
    const fixtures = {
      select: (query) => selectFixtures(fixtureList(), query).map(f => f.id),
      info: (idOrName) => describeFixture(getShowFixture(idOrName)),
    };
    return { SetChannel, getChannel, adapter, fixtures };
  }

  /** Scripts mov-* (exceto mov-preset.js) concatenam o preset antes de compilar. */
  function scriptPrependsMovPreset(filePath) {
    const base = path.basename(filePath);
    if (base === 'mov-preset.js') return false;
    return base.startsWith('mov-') && base.endsWith('.js');
  }

  /** Scripts fire-* (exceto fire-base.js) concatenam a biblioteca fire-base antes de compilar. */
  function scriptPrependsFireBase(filePath) {
    const base = path.basename(filePath);
    if (base === 'fire-base.js') return false;
    return base.startsWith('fire-') && base.endsWith('.js');
  }

  function readScriptCode(filePath) {
    let code = fs.readFileSync(filePath, 'utf-8');
    if (scriptPrependsMovPreset(filePath)) {
      if (fs.existsSync(MOV_PADRAO_PRESET)) {
        code = fs.readFileSync(MOV_PADRAO_PRESET, 'utf-8') + '\n\n' + code;
      }
    } else if (scriptPrependsFireBase(filePath)) {
      if (fs.existsSync(FIRE_BASE_PRESET)) {
        code = fs.readFileSync(FIRE_BASE_PRESET, 'utf-8') + '\n\n' + code;
      }
    }
    return code;
  }

  function compileScriptContext(code, buffer, touched, controlledMask, sandboxOptions) {
    const sandbox = buildScriptSandbox(buffer, touched, controlledMask, sandboxOptions);
    sandboxOptions?.instrument?.(sandbox); // validação: observa chamadas do script
    const context = vm.createContext(sandbox);
    const definitionScript = new vm.Script(code, { filename: 'vp-light:script.js' });
    definitionScript.runInContext(context, { timeout: SCRIPT_HOOK_TIMEOUT_MS });

    const ctx = {};
    ctx.OnStart = typeof context.OnStart === 'function'
      ? () => CALL_ON_START.runInContext(context, { timeout: SCRIPT_HOOK_TIMEOUT_MS })
      : null;
    ctx.OnExecute = typeof context.OnExecute === 'function'
      ? () => CALL_ON_EXECUTE.runInContext(context, { timeout: SCRIPT_HOOK_TIMEOUT_MS })
      : null;
    ctx.OnTerminate = typeof context.OnTerminate === 'function'
      ? () => CALL_ON_TERMINATE.runInContext(context, { timeout: SCRIPT_HOOK_TIMEOUT_MS })
      : null;
    return ctx;
  }

  function checkScriptCompileError(file) {
    try {
      const code = readScriptCode(file);
      // Construído, mas nunca invocado: detecta apenas erros de sintaxe.
      new Function('SetChannel', 'getChannel', 'adapter', 'ctx', `
    ${code}
    ctx.OnStart = typeof OnStart === 'function' ? OnStart : null;
    ctx.OnExecute = typeof OnExecute === 'function' ? OnExecute : null;
    ctx.OnTerminate = typeof OnTerminate === 'function' ? OnTerminate : null;
  `);
      return null;
    } catch (e) {
      return e.message;
    }
  }

  // Compila um arquivo de script numa CAMADA { buffer, touched, context } pronta para o compositor.
  // SetChannel escreve no buffer da camada (guards aplicados na composição). Lança se o arquivo
  // não existir ou não compilar. Reutilizado pelas macros (factory por passo).
  function compileLayer(filePath) {
    const code = readScriptCode(filePath);
    const buffer = new Uint8Array(512);
    const touched = new Uint8Array(512);
    const controlledMask = new Uint8Array(512);
    const ctx = compileScriptContext(code, buffer, touched, controlledMask);
    if (typeof ctx.OnStart === 'function') { try { ctx.OnStart(); } catch (e) {} }
    return { buffer, touched, controlledMask, context: ctx };
  }

  return {
    getShowFixture,
    getFixtureChannel,
    buildScriptSandbox,
    readScriptCode,
    compileScriptContext,
    checkScriptCompileError,
    compileLayer,
  };
}

module.exports = { createScriptRuntime, SCRIPT_HOOK_TIMEOUT_MS };
