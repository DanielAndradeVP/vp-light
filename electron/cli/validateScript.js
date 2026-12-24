/**
 * validateScript.js — Roda um script sem saída física e diz o que ele faria.
 */

const path = require('path');
const { createScriptRuntime } = require('../scriptSandbox');
const rules = require('../fixtureRules');

const LITERAL_ID = /['"`]fixture_[0-9A-Za-z_-]{6,}['"`]/;
const LITERAL_CHANNEL = /\bSetChannel\s*\(\s*\d+\s*,/;
const DEFAULT_FRAMES = 1000;

function validateScript(file, { show, scriptsDir, frames = DEFAULT_FRAMES }) {
  const errors = [];
  const warnings = [];
  const failures = new Map();
  const runtime = createScriptRuntime({ getShow: () => show, scriptsDir });
  const buffer = new Uint8Array(512);
  const touched = new Uint8Array(512);
  const everTouched = new Uint8Array(512);

  const instrument = (sandbox) => {
    for (const [name, fn] of Object.entries(sandbox.adapter)) {
      if (name === 'getCapabilities') continue;
      sandbox.adapter[name] = (...args) => {
        const result = fn(...args);
        if (result && result.ok === false) {
          const key = `${name}: ${result.message || result.code}`;
          failures.set(key, (failures.get(key) || 0) + 1);
        }
        return result;
      };
    }
  };

  let slowest = 0;
  const run = (stage, hook) => {
    const started = process.hrtime.bigint();
    try {
      hook();
    } catch (e) {
      errors.push(`${stage}: ${e.message}`);
      return false;
    } finally {
      slowest = Math.max(slowest, Number(process.hrtime.bigint() - started) / 1e6);
      for (let i = 0; i < 512; i += 1) if (touched[i]) everTouched[i] = 1;
    }
    return true;
  };

  let source = '';
  let ctx = null;
  try {
    source = require('fs').readFileSync(file, 'utf-8');
    ctx = runtime.compileScriptContext(runtime.readScriptCode(file), buffer, touched, null, { instrument });
  } catch (e) {
    errors.push(`compilação: ${e.message}`);
  }

  if (ctx) {
    if (!ctx.OnStart && !ctx.OnExecute && !ctx.OnTerminate) errors.push('nenhum hook OnStart/OnExecute/OnTerminate');
    let alive = !ctx.OnStart || run('OnStart', ctx.OnStart);
    for (let i = 0; alive && ctx.OnExecute && i < frames; i += 1) alive = run(`OnExecute (quadro ${i + 1})`, ctx.OnExecute);
    if (alive && ctx.OnTerminate) run('OnTerminate', ctx.OnTerminate);
  }

  if (LITERAL_ID.test(source)) errors.push('ID de aparelho fixo no código: use fixtures.select() para funcionar em qualquer rig');
  if (LITERAL_CHANNEL.test(source)) warnings.push('número de canal fixo em SetChannel: use getChannel(id, alias) ou adapter.*');

  const used = new Set();
  const orphans = [];
  for (let ch = 1; ch <= 512; ch += 1) {
    if (!everTouched[ch - 1]) continue;
    const owner = (show.fixtures || []).find((f) => rules.isFixtureEnabled(f)
      && ch >= Number(f.startChannel) && ch < Number(f.startChannel) + Number(f.channelCount));
    if (owner) used.add(owner.name);
    else orphans.push(ch);
  }
  if (orphans.length) warnings.push(`escreve em canais sem aparelho ativo: ${orphans.join(', ')}`);
  if (ctx && !errors.length && !used.size) warnings.push('o script não acendeu nenhum aparelho deste rig');
  for (const [message, count] of failures) warnings.push(`${message} (${count}x)`);
  if (slowest > 10) warnings.push(`quadro mais lento levou ${slowest.toFixed(1)} ms (orçamento de 40 ms é dividido entre todos)`);

  return {
    valid: errors.length === 0,
    file: path.basename(file),
    errors,
    warnings,
    fixtures: [...used],
    channelsWritten: everTouched.reduce((sum, v) => sum + v, 0),
  };
}

module.exports = { validateScript };
