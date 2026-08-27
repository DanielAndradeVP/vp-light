/**
 * compositor.js — Composição por camadas + sequenciador de macro (Fase 2)
 *
 * CAMADAS
 *   Cada script ativo é uma CAMADA com buffer próprio (Uint8Array 512) pré-alocado.
 *   A cada frame (chamado pelo engine a 40ms):
 *     1. avança as macros (pode adicionar / fazer fade-out de camadas)
 *     2. para cada camada: tick do envelope (weight) → buffer.fill(0)+touched.fill(0) → OnExecute
 *     3. mescla as camadas pelos seus weights, só nos canais TOCADOS, aplica guards
 *        (fixture desabilitado) e escreve por cima do universo — scripts sobrescrevem
 *        a base da cena (restoreState) nos canais que controlam
 *     4. remove camadas que terminaram o fade-out (weight chegou a 0)
 *
 * WEIGHT / ENVELOPE
 *   Camada sem envelope (F-keys e page-scripts soltos) nasce com weight=1, phase 'hold' →
 *   comportamento idêntico à Fase 1 (paridade). Camadas de macro têm fadeInFrames/fadeOutFrames
 *   contados em FRAMES (40ms cada), nunca via Date.now() — determinístico e preso ao tick.
 *     fade-in : weight sobe 0→1 ao longo de fadeInFrames
 *     fade-out: weight desce do valor atual→0 ao longo de fadeOutFrames; ao zerar, a camada é removida
 *
 * MESCLA (configurável por macro)
 *   - 'htp' (DEFAULT): out[ch] = max_camadas( buffer[ch] * weight ).
 *       Escolhido como padrão para o crossfade porque o canal mais forte domina, evitando o
 *       "dip" de brilho típico da soma linear no ponto 50/50 — e em looks que ocupam canais
 *       diferentes cada canal simplesmente faz fade pelo weight da sua própria camada.
 *   - 'linear' (opção): out[ch] = clamp( Σ buffer[ch] * weight ) = A·(1-t) + B·t no crossfade.
 *   O modo é global por frame (a macro ativa define ao iniciar; volta a 'htp' ao parar). Para o
 *   uso típico (uma macro por vez + F-keys manuais) isso é suficiente nesta fase.
 *
 * CAMADA DE OVERRIDE (layer.override === true)
 *   Camada de MODIFICADOR: manda nos canais que toca, qualquer que seja o valor das outras
 *   camadas — não participa do HTP/linear. Existe porque HTP é "maior vence", e para vários
 *   parâmetros o valor de repouso É o máximo: o strobo do moving em 255 significa "shutter
 *   aberto, sem estrobo", então uma camada de estrobo (40–100) nunca ganharia dos 18 scripts
 *   que seguram 255. O mesmo vale para a roda de cor, onde branco = 0 mas várias cores têm
 *   valor DMX baixo.
 *   Regras:
 *     - só afeta os canais que a própria camada TOCOU no frame; o resto segue normal;
 *     - entre duas camadas de override no mesmo canal, vence o maior (evita "última a entrar
 *       ganha", que dependeria da ordem do Map);
 *     - o valor ainda é escalado pelo weight, como todo o resto. Override foi feito para
 *       camadas SEM envelope (weight 1): com fade, o canal degrau em vez de fazer crossfade,
 *       porque tomar conta de um parâmetro é binário, não interpolável.
 *   Sem a flag, o comportamento é exatamente o de antes.
 *
 * Buffers pré-alocados por camada e reusados (fill por frame) — sem alocação por frame.
 * Roda APENAS no main process.
 */

const universe = require('./universe');
const interpolator = require('./interpolator');
const ribaltaDebug = require('./ribaltaDebug');
const perfStats = require('./perfStats');

// id -> camada
const _layers = new Map();
// id -> macro (definição + runtime)
const _macros = new Map();
const _layerStats = new Map(); // layerId -> tracker; preserva histórico após stop/restart
const _frameStats = perfStats.createStatTracker();

function _getLayerTracker(layerId) {
  let tracker = _layerStats.get(layerId);
  if (!tracker) {
    tracker = perfStats.createStatTracker(60);
    _layerStats.set(layerId, tracker);
  }
  return tracker;
}

const _EMPTY_SET = new Set();
let _getDisabledChannels = () => _EMPTY_SET;  // provider injetado pelo main
let _onMacroStepError = null;
let _mergeMode = 'htp';                        // 'htp' | 'linear'
let _layerSeq = 0;                             // sequência p/ ids únicos de camadas de macro

// ─── CONFIG / GUARDS ─────────────────────────────────────────────────────────
let _sceneLockMask = new Uint8Array(512);
let _sceneLockValues = {};

/** Canais da cena ativa que scripts não podem sobrescrever (ex.: cor/prisma do moving). */
function setSceneLock(mask, values) {
  _sceneLockMask = mask instanceof Uint8Array ? mask : new Uint8Array(512);
  _sceneLockValues = values || {};
}

function isSceneLockedChannel(ch) {
  const idx = Number(ch) - 1;
  return idx >= 0 && idx < 512 && _sceneLockMask[idx] === 1;
}

function applySceneLockToUniverse() {
  for (let i = 0; i < 512; i++) {
    if (!_sceneLockMask[i]) continue;
    const ch = i + 1;
    const v = _sceneLockValues[ch] ?? _sceneLockValues[String(ch)];
    if (v === undefined) continue;
    _writeChannelToUniverse(ch, v);
  }
}

function setDisabledChannelsProvider(fn) { if (typeof fn === 'function') _getDisabledChannels = fn; }
function setMacroStepErrorHandler(fn) { _onMacroStepError = typeof fn === 'function' ? fn : null; }
function setMergeMode(mode) { _mergeMode = (mode === 'linear') ? 'linear' : 'htp'; }

// ─── CAMADAS ─────────────────────────────────────────────────────────────────
/**
 * Registra/atualiza uma camada.
 * @param {string} id     identificador único ('F1', 'page:1:A', 'macro:...')
 * @param {Object} layer  { buffer, touched, context, fadeInFrames?, fadeOutFrames?, override?, onError?, onDone? }
 */
function addLayer(id, layer) {
  const fadeInFrames  = Math.max(0, layer.fadeInFrames  | 0);
  const fadeOutFrames = Math.max(0, layer.fadeOutFrames | 0);
  _layers.set(id, {
    weight: fadeInFrames > 0 ? 0 : 1,
    phase:  fadeInFrames > 0 ? 'in' : 'hold', // 'in' | 'hold' | 'out' | 'done'
    _inElapsed: 0,
    _outElapsed: 0,
    _releaseFromWeight: 1,
    ...layer,
    fadeInFrames,
    fadeOutFrames,
    override: !!layer.override,
    _id: id,
  });
}

function removeLayer(id) { return _layers.delete(id); }
function hasLayer(id)    { return _layers.has(id); }
function clearLayers()   { _layers.clear(); }
function layerCount()    { return _layers.size; }
function hasActiveControlLayers(excludeIds) {
  if (!excludeIds || excludeIds.size === 0) return _layers.size > 0;
  for (const id of _layers.keys()) { if (!excludeIds.has(id)) return true; }
  return false;
}

/** Escreve um valor no universo respeitando guards (fixture desabilitado, interpolador). */
function _writeChannelToUniverse(ch, value) {
  const disabled = _getDisabledChannels();
  if (disabled.has(ch)) return;
  const v = Math.max(0, Math.min(255, Math.round(Number(value))));
  if (interpolator.isVirtualChannel(ch)) {
    interpolator.setSpeed(ch, v);
    return;
  }
  if (interpolator.isControlledChannel(ch)) {
    interpolator.setTarget(ch, v);
    ribaltaDebug.logCompositorWrite(ch, v);
    return;
  }
  universe.setChannel(ch, v);
  ribaltaDebug.logCompositorWrite(ch, v);
}

/** Máscara cumulativa de canais que outras camadas ainda controlam (exclui layerId). */
function _getOthersControlledMask(excludeId) {
  const mask = new Uint8Array(512);
  for (const [id, layer] of _layers) {
    if (id === excludeId) continue;
    const cm = layer.controlledMask;
    if (!cm) continue;
    for (let i = 0; i < 512; i++) {
      if (cm[i]) mask[i] = 1;
    }
  }
  return mask;
}

/**
 * Aplica o buffer da camada ao universo (weight=1) nos canais tocados.
 * Usado após OnTerminate para que a limpeza do script chegue ao DMX real.
 * Canais ainda controlados por outra camada ativa são ignorados — evita que
 * parar um script de brut resete pan/tilt de um script de moving ainda ativo.
 */
function _flushLayerToUniverse(layer) {
  if (!layer?.buffer || !layer?.touched) return;
  const skip = _getOthersControlledMask(layer._id);
  for (let i = 0; i < 512; i++) {
    if (!layer.touched[i] || skip[i]) continue;
    _writeChannelToUniverse(i + 1, layer.buffer[i]);
  }
}

/**
 * União dos canais controlados por todas as camadas ativas (índice 0 = DMX ch 1).
 * Usado pelo restoreState para não sobrescrever canais que scripts ainda dominam.
 */
function getActiveControlledChannels() {
  const mask = new Uint8Array(512);
  for (const layer of _layers.values()) {
    const cm = layer.controlledMask;
    if (!cm) continue;
    for (let i = 0; i < 512; i++) {
      if (cm[i]) mask[i] = 1;
    }
  }
  return mask;
}

/**
 * Para uma camada: OnTerminate → flush no universo → remove do mapa.
 */
function stopLayer(id) {
  const layer = _layers.get(id);
  if (!layer) return false;
  _removeLayerInternal(layer, 'stop');
  return true;
}

/**
 * Inicia o fade-out de uma camada. Ao zerar o weight, a camada é removida no renderFrame.
 */
function releaseLayer(id, fadeOutFrames) {
  const layer = _layers.get(id);
  if (!layer) return false;
  layer.phase = 'out';
  layer._outElapsed = 0;
  layer._releaseFromWeight = layer.weight;
  if (typeof fadeOutFrames === 'number') layer.fadeOutFrames = Math.max(0, fadeOutFrames | 0);
  return true;
}

function _removeLayerInternal(layer, reason) {
  if (!_layers.has(layer._id)) return;
  // Limpa ANTES de chamar OnTerminate: sem isso, buffer/touched ainda carregam
  // o último OnExecute renderizado (o "look" no momento em que a remoção foi
  // pedida), e _flushLayerToUniverse reaplicaria esse efeito em 100% assim que
  // o template padrão de script gera um OnTerminate vazio (caso comum, não é
  // extremo). Zerando primeiro: OnTerminate vazio → nada é reaplicado (canal
  // volta pro que outra camada/cena definir); OnTerminate que escreve valores
  // de limpeza via SetChannel → exatamente esses valores chegam ao universo.
  if (layer.buffer) layer.buffer.fill(0);
  if (layer.touched) layer.touched.fill(0);
  if (layer.context && typeof layer.context.OnTerminate === 'function') {
    try { layer.context.OnTerminate(); } catch (e) {}
  }
  _flushLayerToUniverse(layer);
  _layers.delete(layer._id);
  if (typeof layer.onDone === 'function') { try { layer.onDone(reason); } catch (_) {} }
}

function _tickEnvelope(layer) {
  if (layer.phase === 'in') {
    if (layer.fadeInFrames <= 0) { layer.weight = 1; layer.phase = 'hold'; return; }
    layer._inElapsed++;
    layer.weight = Math.min(1, layer._inElapsed / layer.fadeInFrames);
    if (layer._inElapsed >= layer.fadeInFrames) { layer.weight = 1; layer.phase = 'hold'; }
  } else if (layer.phase === 'out') {
    if (layer.fadeOutFrames <= 0) { layer.weight = 0; layer.phase = 'done'; return; }
    layer._outElapsed++;
    layer.weight = Math.max(0, layer._releaseFromWeight * (1 - layer._outElapsed / layer.fadeOutFrames));
    if (layer._outElapsed >= layer.fadeOutFrames) { layer.weight = 0; layer.phase = 'done'; }
  }
  // 'hold' → weight permanece 1 ; 'done' → weight 0 (aguardando remoção)
}

// ─── FRAME ───────────────────────────────────────────────────────────────────
function renderFrame() {
  const _frameStart = performance.now();

  // 1. avança macros (pode adicionar/release camadas para este frame)
  if (_macros.size) { for (const macro of _macros.values()) _advanceMacro(macro); }

  if (_layers.size === 0) { _frameStats.record(performance.now() - _frameStart); return; }

  const arr = [..._layers.values()];

  // 2. envelope + render isolado de cada camada
  for (const layer of arr) {
    _tickEnvelope(layer);
    layer.buffer.fill(0);
    layer.touched.fill(0);
    const fn = layer.context && layer.context.OnExecute;
    if (typeof fn !== 'function') continue;
    const _execStart = performance.now();
    try {
      fn();
    } catch (e) {
      _removeLayerInternal(layer, 'error');
      if (typeof layer.onError === 'function') { try { layer.onError(e); } catch (_) {} }
      console.error(`[compositor] OnExecute error (${layer._id}) — camada removida:`, e.message);
    }
    const _execDuration = performance.now() - _execStart;
    const _tracker = _getLayerTracker(layer._id);
    const _result = _tracker.record(_execDuration);
    if (_execDuration >= perfStats.THRESHOLDS.warn && _tracker.shouldWarn(performance.now())) {
      console.warn(`[perf] camada "${layer._id}" lenta: ${_execDuration.toFixed(1)}ms (média ${_result.avg.toFixed(1)}ms, ${_result.overruns} estouro(s) registrado(s))`);
    }
  }

  if (_layers.size === 0) { _frameStats.record(performance.now() - _frameStart); return; }

  // 3. mescla (weight + modo) só nos canais tocados + guards + escreve no universe
  const disabled = _getDisabledChannels();
  const linear = _mergeMode === 'linear';
  for (let i = 0; i < 512; i++) {
    let any = false, htp = 0, sum = 0;
    let overridden = false, overrideValue = 0;
    for (const layer of arr) {
      if (!layer.touched[i]) continue;
      any = true;
      const v = layer.buffer[i] * layer.weight;
      if (layer.override) {
        // Fora do HTP/linear: manda no canal. Entre overrides, vence o maior.
        if (!overridden || v > overrideValue) { overridden = true; overrideValue = v; }
        continue;
      }
      if (linear) sum += v; else if (v > htp) htp = v;
    }
    if (!any) continue;
    const ch = i + 1;
    if (disabled.has(ch)) continue;
    let out = overridden ? overrideValue : (linear ? sum : htp);
    if (out > 255) out = 255;
    _writeChannelToUniverse(ch, Math.round(out));
  }

  applySceneLockToUniverse();

  // 4. remove camadas que terminaram o fade-out neste frame
  for (const layer of arr) {
    if (layer.phase === 'done') _removeLayerInternal(layer, 'fade-out');
  }

  _frameStats.record(performance.now() - _frameStart);
}

function getPerformanceSnapshot() {
  const layers = {};
  for (const [layerId, tracker] of _layerStats.entries()) layers[layerId] = tracker.snapshot();
  return { frame: _frameStats.snapshot(), layers };
}

// ─── MACRO (sequenciador) ─────────────────────────────────────────────────────
/**
 * Estrutura de uma macro:
 *   id, mergeMode, loop, steps: [ {
 *     makeLayer: () => ({ buffer, touched, context }),  // factory (compila o script no momento)
 *     durationFrames: number | Infinity,                // hold; Infinity = só avança via triggerNextStep
 *     fadeInFrames, fadeOutFrames, overlapFrames
 *   } ]
 * Runtime: active, index, frameInStep, _triggered, _activeLayerIds(Set)
 */
function createMacro(id, steps, options = {}) {
  _macros.set(id, {
    id,
    steps: (steps || []).map(s => ({
      makeLayer: s.makeLayer,
      durationFrames: (s.durationFrames === Infinity || s.durationFrames == null)
        ? Infinity : Math.max(1, s.durationFrames | 0),
      fadeInFrames:  Math.max(0, s.fadeInFrames  | 0),
      fadeOutFrames: Math.max(0, s.fadeOutFrames | 0),
      overlapFrames: Math.max(0, s.overlapFrames | 0),
      _layerId: null,
    })),
    mergeMode: options.mergeMode === 'linear' ? 'linear' : 'htp',
    loop: !!options.loop,
    active: false,
    index: 0,
    frameInStep: 0,
    _triggered: false,
    _activeLayerIds: new Set(),
  });
  return true;
}

function removeMacro(id) { stopMacro(id); return _macros.delete(id); }

function startMacro(id) {
  const macro = _macros.get(id);
  if (!macro || !macro.steps.length) return { ok: false, error: 'macro inexistente ou sem passos' };
  if (macro.mergeMode === 'linear' && hasActiveControlLayers(macro._activeLayerIds)) {
    return { ok: false, error: 'Macro linear bloqueada: já existem camadas ativas (scripts ou outra macro); mergeMode linear é global e contaminaria essas camadas.' };
  }
  _stopMacroLayers(macro);
  macro.active = true;
  setMergeMode(macro.mergeMode);
  _enterStep(macro, 0);
  return { ok: true };
}

function stopMacro(id) {
  const macro = _macros.get(id);
  if (!macro) return false;
  macro.active = false;
  _stopMacroLayers(macro);
  setMergeMode('htp');
  return true;
}

function triggerNextStep(id) {
  const macro = _macros.get(id);
  if (!macro || !macro.active) return false;
  _gotoNextStep(macro);
  return true;
}

function stopAllMacros() {
  for (const macro of _macros.values()) {
    macro.active = false;
    _stopMacroLayers(macro);
  }
  setMergeMode('htp');
}

function clearMacros() {
  stopAllMacros();
  _macros.clear();
}

function _stopMacroLayers(macro) {
  for (const lid of [...macro._activeLayerIds]) {
    const layer = _layers.get(lid);
    if (layer) _removeLayerInternal(layer, 'macro-stop');
  }
  macro._activeLayerIds.clear();
  for (const s of macro.steps) s._layerId = null;
}

// A compilação dos passos é lazy: um passo ainda não iniciado pega a versão nova
// automaticamente. Um passo ativo não é recarregado a quente nesta fase, para
// evitar quebrar o estado do sequenciador; a versão nova entra quando a macro
// reentra nesse passo.
function _enterStep(macro, index) {
  macro.index = index;
  macro.frameInStep = 0;
  macro._triggered = false;
  const step = macro.steps[index];
  if (!step) { macro.active = false; return; }
  let layerObj;
  try {
    layerObj = step.makeLayer();
  } catch (e) {
    console.error(`[compositor] macro "${macro.id}" passo ${index}: falha ao compilar:`, e.message);
    macro.active = false;
    return;
  }
  const lid = `macro:${macro.id}:${index}:${++_layerSeq}`;
  step._layerId = lid;
  macro._activeLayerIds.add(lid);
  addLayer(lid, {
    ...layerObj,
    fadeInFrames: step.fadeInFrames,
    fadeOutFrames: step.fadeOutFrames,
    onDone: () => { macro._activeLayerIds.delete(lid); },
    onError: (err) => {
      macro._activeLayerIds.delete(lid);
      if (step._layerId === lid) step._layerId = null;
      if (typeof _onMacroStepError === 'function') { try { _onMacroStepError(macro.id, index, err); } catch (_) {} }
      _gotoNextStep(macro);
    },
  });
}

function _gotoNextStep(macro) {
  const cur = macro.steps[macro.index];
  if (cur && cur._layerId) {
    releaseLayer(cur._layerId, cur.fadeOutFrames); // fade-out da camada que sai (segue rodando no overlap)
    cur._layerId = null;
  }
  let next = macro.index + 1;
  if (next >= macro.steps.length) {
    if (macro.loop) next = 0;
    else { macro.active = false; return; } // último passo faz fade-out e a macro encerra
  }
  _enterStep(macro, next);
}

function _advanceMacro(macro) {
  if (!macro.active) return;
  const step = macro.steps[macro.index];
  if (!step) { macro.active = false; return; }
  macro.frameInStep++;
  if (step.durationFrames === Infinity) return; // avança só via triggerNextStep (manual)
  const triggerAt = Math.max(0, step.durationFrames - step.overlapFrames);
  if (!macro._triggered && macro.frameInStep >= triggerAt) {
    macro._triggered = true;
    _gotoNextStep(macro); // inicia o próximo (fade-in) e libera o atual (fade-out) → overlap/crossfade
  }
}

// Status da macro ativa para polling da UI: { id, stepIndex, loop } ou null.
function getActiveMacroStatus() {
  for (const macro of _macros.values()) {
    if (macro.active) return { id: macro.id, stepIndex: macro.index, loop: macro.loop };
  }
  return null;
}

module.exports = {
  // config
  setSceneLock, isSceneLockedChannel, setDisabledChannelsProvider, setMacroStepErrorHandler, setMergeMode,
  // camadas (Fase 1 — usado por F-keys e page-scripts)
  addLayer, removeLayer, stopLayer, hasLayer, clearLayers, layerCount, hasActiveControlLayers, releaseLayer,
  getActiveControlledChannels,
  // frame
  renderFrame, getPerformanceSnapshot,
  // macro (Fase 2)
  createMacro, removeMacro, startMacro, stopMacro, triggerNextStep, stopAllMacros, clearMacros,
  getActiveMacroStatus,
};
