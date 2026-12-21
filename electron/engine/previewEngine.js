/**
 * previewEngine.js — Playground 3D: roda UM script só para o visualizador 3D.
 *
 * Mini-motor paralelo e isolado do palco:
 *   - universo próprio (createUniverse) — mesmo mapa de offsets, nunca vai ao Art-Net;
 *   - interpolador próprio (createInterpolator) — pan/tilt suave igual ao real, sem
 *     tocar nos alvos do interpolador do palco;
 *   - uma única camada { buffer, touched, context }, fora do compositor — não entra no
 *     merge HTP, não aparece em getActiveControlledChannels, não mexe no restoreState.
 *
 * renderFrame() é chamado pelo main só quando a janela 3D vai receber o frame, DEPOIS do
 * sendArtDMX do engine — o frame real já saiu quando o preview roda.
 *
 * Base do preview: preto (playground puro). A cada frame o universo do preview é zerado
 * (blackout + baselines de offset) e recebe só o que o script escreveu.
 *
 * Roda APENAS no main process.
 */

const universeModule = require('./universe');
const { createInterpolator } = require('./interpolator');

// Watchdog: preview acima deste custo por N frames seguidos se desliga sozinho, para
// não atrasar o frame real seguinte (mesmo thread do engine).
const SLOW_FRAME_MS = 15;
const SLOW_FRAMES_LIMIT = 3;

const _EMPTY_SET = new Set();

/**
 * @param {Object} [options]
 * @param {() => Set<number>} [options.getDisabledChannels] canais de fixtures desabilitados
 * @param {(event: { type: 'error'|'slow', scriptId: string, label: string, message: string }) => void} [options.onAutoStop]
 * @param {() => number} [options.now] relógio (injetável em teste)
 */
function createPreviewEngine(options = {}) {
  const getDisabledChannels = typeof options.getDisabledChannels === 'function'
    ? options.getDisabledChannels
    : () => _EMPTY_SET;
  const onAutoStop = typeof options.onAutoStop === 'function' ? options.onAutoStop : null;
  const now = typeof options.now === 'function' ? options.now : () => performance.now();

  const universe = universeModule.createUniverse();
  const interp = createInterpolator({
    writeChannel: (channel, value) => universe.setChannel(channel, value),
    quiet: true,
  });

  let armed = false;
  let layer = null;          // { scriptId, label, buffer, touched, context }
  let slowStreak = 0;
  let interpConfigs = [];

  function configureInterpolator(configs) {
    interpConfigs = Array.isArray(configs) ? configs : [];
    interp.configure(interpConfigs);
  }

  function isArmed() { return armed; }

  function arm() {
    if (armed) return;
    armed = true;
    interp.configure(interpConfigs); // começa com pan/tilt do preview "zerados"
  }

  function disarm() {
    clearScript();
    armed = false;
  }

  function clearScript() {
    if (!layer) return;
    const old = layer;
    layer = null;
    slowStreak = 0;
    // OnTerminate escreve no buffer descartável da própria camada — nada chega a lugar nenhum.
    if (old.context && typeof old.context.OnTerminate === 'function') {
      try { old.context.OnTerminate(); } catch (_) {}
    }
  }

  /** Troca o script em preview. O chamador já compilou e rodou o OnStart. */
  function setScript({ scriptId, label, buffer, touched, context }) {
    clearScript();
    layer = { scriptId, label: label || scriptId, buffer, touched, context };
    slowStreak = 0;
  }

  function _autoStop(type, message) {
    const old = layer;
    clearScript();
    if (onAutoStop && old) {
      try { onAutoStop({ type, scriptId: old.scriptId, label: old.label, message }); } catch (_) {}
    }
  }

  function _applyLayer(current) {
    const disabled = getDisabledChannels();
    const { buffer, touched } = current;
    for (let i = 0; i < 512; i++) {
      if (!touched[i]) continue;
      const ch = i + 1;
      if (disabled.has(ch)) continue;
      const v = buffer[i];
      if (interp.isVirtualChannel(ch)) { interp.setSpeed(ch, v); continue; }
      if (interp.isControlledChannel(ch)) { interp.setTarget(ch, v); continue; }
      universe.setChannel(ch, v);
    }
  }

  /** Monta o frame do preview e devolve o buffer bruto (mesmo formato do universo real). */
  function renderFrame() {
    universe.blackout();
    interp.tick();
    const current = layer;
    if (current) {
      current.buffer.fill(0);
      current.touched.fill(0);
      const fn = current.context && current.context.OnExecute;
      if (typeof fn === 'function') {
        const t0 = now();
        let failed = null;
        try { fn(); } catch (e) { failed = e; }
        const elapsed = now() - t0;
        if (failed) {
          _autoStop('error', failed.message || String(failed));
        } else {
          _applyLayer(current);
          slowStreak = elapsed > SLOW_FRAME_MS ? slowStreak + 1 : 0;
          if (slowStreak >= SLOW_FRAMES_LIMIT) {
            _autoStop('slow', `script levou ${elapsed.toFixed(1)}ms por frame no preview (limite ${SLOW_FRAME_MS}ms)`);
          }
        }
      }
    }
    return universe.getRawBuffer();
  }

  function getStatus() {
    return {
      armed,
      scriptId: layer ? layer.scriptId : null,
      label: layer ? layer.label : null,
    };
  }

  function isPreviewing(scriptId) {
    return !!layer && layer.scriptId === scriptId;
  }

  return {
    configureInterpolator,
    isArmed, arm, disarm,
    setScript, clearScript, isPreviewing,
    renderFrame, getStatus,
  };
}

module.exports = { createPreviewEngine, SLOW_FRAME_MS, SLOW_FRAMES_LIMIT };
