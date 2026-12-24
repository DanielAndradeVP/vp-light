#!/usr/bin/env node
/**
 * vpl — Ferramenta de linha de comando do VP Light, usada pelas skills do
 * assistente. Saída sempre em JSON (stdout); mensagens internas em stderr.
 */

const fs = require('fs');
const path = require('path');

const toStderr = (...args) => process.stderr.write(`${args.join(' ')}\n`);
console.log = toStderr;
console.warn = toStderr;

const show = require('../show');
const { resolvePaths } = require('../paths');
const { createAgentActions } = require('../agentActions');
const { backupShow } = require('../backup');
const { listFtdiDevices } = require('../outputs/ftdi');
const artnet = require('../engine/artnet');
const { connectToApp } = require('./client');
const { validateScript } = require('./validateScript');
const { findLumikit, inspectFile } = require('./lumikit');
const { captureArtNet } = require('./capture');

const HELP = `vpl <comando>

  status                         estado do app, do setup e da saída
  doctor                         diagnóstico da instalação
  inventory                      aparelhos, cenas e scripts do show
  show validate | show backup
  apply <ops.json|-> [--dry-run] altera o show (fixture.add/update/disable/enable,
                                 script.register, scene.set)
  script validate <arquivo.js>   roda o script sem saída física
  setup get
  setup set <pendente|em-andamento|concluido> [--pending lista.json]
  output list
  output set --type artnet|ftdi [--universe N] [--serial S]
  probe <canal> <valor> [...] [--hold segundos]   (Modo Configuração)
  blackout                                        (Modo Configuração)
  lumikit find [--root pasta]
  lumikit inspect <arquivo>
  capture [--seconds 20]         escuta o Art-Net de outro programa`;

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { positional.push(arg); continue; }
    const name = arg.slice(2);
    if (name === 'dry-run') flags.dryRun = true;
    else flags[name] = argv[++i];
  }
  return { positional, flags };
}

function readInput(source) {
  const text = source === '-' ? fs.readFileSync(0, 'utf-8') : fs.readFileSync(source, 'utf-8');
  return JSON.parse(text.replace(/^\uFEFF/, ''));
}

/** Mesma interface com o app aberto (API) ou fechado (arquivo). */
async function openSession(paths) {
  const app = await connectToApp(paths);
  if (app) {
    return {
      appOpen: true,
      status: () => app.call('GET', '/status'),
      inventory: () => app.call('GET', '/inventory'),
      ops: (body) => app.call('POST', '/ops', body),
      setSetup: (body) => app.call('POST', '/setup', body),
      setOutput: (body) => app.call('POST', '/output', body),
      probe: (body) => app.call('POST', '/probe', body),
      blackout: () => app.call('POST', '/blackout', {}),
    };
  }
  const load = () => show.getShow() || show.loadShow(paths.showFile);
  const actions = createAgentActions({
    paths,
    getShow: load,
    saveShow: (data) => show.saveShow(data),
    scriptExists: (entry) => fs.existsSync(path.join(paths.scriptsDir, entry)),
  });
  return { appOpen: false, ...actions };
}

async function doctor(paths, session) {
  const checks = [];
  const check = (name, fn) => {
    try { checks.push({ name, ok: true, detail: fn() }); } catch (e) { checks.push({ name, ok: false, detail: e.message }); }
  };
  check('pasta de dados', () => { fs.accessSync(paths.dataDir, fs.constants.W_OK); return paths.dataDir; });
  check('show', () => {
    const data = show.loadShow(paths.showFile);
    show.validateFixtures(data.fixtures);
    return `${data.fixtures.filter((f) => f.enabled !== false).length} aparelho(s) ativo(s)`;
  });
  const status = await session.status();
  const ftdi = await listFtdiDevices();
  return {
    checks,
    appOpen: session.appOpen,
    setup: status.setup,
    output: status.settings.output,
    networkInterfaces: artnet.getActiveInterfaces(),
    ftdi,
  };
}

async function run(argv, env = process.env) {
  const { positional, flags } = parseArgs(argv);
  const [command, sub, ...rest] = positional;
  // Instalado = rodando de dentro do app.asar; no repositório, usa shows/ e scripts/.
  const paths = resolvePaths({ isPackaged: __dirname.includes('app.asar'), env });

  if (!command || command === 'help') return { help: HELP };

  if (command === 'lumikit') {
    if (sub === 'find') return findLumikit(flags.root ? { roots: [path.resolve(flags.root)] } : {});
    if (sub === 'inspect' && rest[0]) return inspectFile(rest[0], { migrationDir: paths.migrationDir });
    throw new Error('use: lumikit find | lumikit inspect <arquivo>');
  }

  const session = await openSession(paths);

  if (command === 'status') return session.status();
  if (command === 'doctor') return doctor(paths, session);
  if (command === 'inventory') {
    const inventory = await session.inventory();
    fs.mkdirSync(path.dirname(paths.inventoryFile), { recursive: true });
    fs.writeFileSync(paths.inventoryFile, JSON.stringify(inventory, null, 2), 'utf-8');
    return inventory;
  }
  if (command === 'show' && sub === 'validate') {
    const data = show.loadShow(paths.showFile);
    show.validateFixtures(data.fixtures);
    return { valid: true, fixtures: data.fixtures.length };
  }
  if (command === 'show' && sub === 'backup') return { backup: backupShow(paths.showFile, paths.backupDir) };
  if (command === 'apply' && sub) {
    const input = readInput(sub);
    return session.ops({ ops: Array.isArray(input) ? input : input.ops, dryRun: !!flags.dryRun });
  }
  if (command === 'script' && sub === 'validate' && rest[0]) {
    const data = show.loadShow(paths.showFile);
    const file = fs.existsSync(rest[0]) ? rest[0] : path.join(paths.scriptsDir, rest[0]);
    return validateScript(path.resolve(file), { show: data, scriptsDir: paths.scriptsDir });
  }
  if (command === 'setup' && sub === 'get') return { setup: (await session.status()).setup };
  if (command === 'setup' && sub === 'set' && rest[0]) {
    const pending = flags.pending ? readInput(flags.pending) : undefined;
    return session.setSetup({ status: rest[0], pending });
  }
  if (command === 'output' && sub === 'list') {
    return { networkInterfaces: artnet.getActiveInterfaces(), ftdi: await listFtdiDevices() };
  }
  if (command === 'output' && sub === 'set') {
    return session.setOutput({
      type: flags.type,
      universe: flags.universe === undefined ? undefined : Number(flags.universe),
      ftdiSerial: flags.serial,
    });
  }
  if (command === 'probe') {
    const values = [sub, ...rest].filter(Boolean).map(Number);
    if (!values.length || values.length % 2) throw new Error('use: probe <canal> <valor> [<canal> <valor> ...]');
    const channels = {};
    for (let i = 0; i < values.length; i += 2) channels[values[i]] = values[i + 1];
    if (!session.appOpen) throw new Error('abra o VP Light e ligue o Modo Configuração');
    return session.probe({ channels, holdMs: flags.hold ? Number(flags.hold) * 1000 : undefined });
  }
  if (command === 'blackout') {
    if (!session.appOpen) throw new Error('abra o VP Light e ligue o Modo Configuração');
    return session.blackout();
  }
  if (command === 'capture') {
    const status = await session.status();
    if (status.output?.enabled) {
      throw new Error('o VP Light está enviando DMX: a captura leria o próprio VP Light. Feche-o antes.');
    }
    return captureArtNet({ seconds: Math.max(1, Math.min(600, Number(flags.seconds) || 20)) });
  }
  throw new Error(`comando desconhecido. ${HELP}`);
}

if (require.main === module) {
  run(process.argv.slice(2)).then(
    (result) => {
      if (result.help) process.stdout.write(`${result.help}\n`);
      else process.stdout.write(`${JSON.stringify({ ok: result.valid !== false, ...result }, null, 2)}\n`);
      process.exitCode = result.valid === false ? 1 : 0;
    },
    (error) => {
      process.stdout.write(`${JSON.stringify({ ok: false, error: error.message }, null, 2)}\n`);
      process.exitCode = 1;
    },
  );
}

module.exports = { run, parseArgs };
