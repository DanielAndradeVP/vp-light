/**
 * Cenário de um computador novo, do primeiro boot ao setup concluído.
 * Uso: node boot-scenario.js <main.js> <resources> <home>  → imprime JSON.
 */

const fs = require('fs');
const path = require('path');
const { bootMain } = require('./fake-electron');

const [mainFile, resourcesPath, home] = process.argv.slice(2);
process.env.HOME = home;
process.env.USERPROFILE = home;
delete process.env.VPLIGHT_DATA_DIR;

const out = process.stdout.write.bind(process.stdout);
process.stdout.write = () => true; // logs do app não se misturam com o resultado
console.log = console.warn = console.error = () => {};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const appDir = path.dirname(path.resolve(mainFile));

async function main() {
  const userData = path.join(home, 'userData');
  const dataDir = path.join(home, 'VPLight');
  const app = bootMain({ mainFile, isPackaged: true, userData, resourcesPath });
  const { resolvePaths } = require(path.join(appDir, 'paths.js'));
  const { connectToApp } = require(path.join(appDir, 'cli', 'client.js'));
  const paths = resolvePaths({ isPackaged: true, userDataDir: userData });
  for (let i = 0; i < 100 && !fs.existsSync(paths.controlFile); i += 1) await sleep(50);
  const api = await connectToApp(paths);

  const report = {};
  const lastFrame = () => app.packets.at(-1)?.subarray(18);
  const sentDuring = async (ms) => { const before = app.packets.length; await sleep(ms); return app.packets.length - before; };
  const refused = async (promise) => { try { await promise; return null; } catch (e) { return e.message; } };

  report.first = {
    status: (await app.invoke('setup:get')).status,
    packets: await sentDuring(300),
    workspace: ['.claude/skills/vplight-configurar/SKILL.md', 'CLAUDE.md', 'show/vp.show.json', 'scripts/chase-cores.js']
      .filter((rel) => !fs.existsSync(path.join(dataDir, rel))),
  };

  const par = (name, startChannel) => ({ op: 'fixture.add', fixture: { name, fixtureType: 'par_led', startChannel, channels: ['dimmer', 'red', 'green', 'blue'] } });
  await api.call('POST', '/ops', { ops: [par('PAR 1', 1), par('PAR 2', 5)] });
  report.uiReloaded = app.sent.includes('show:changed');
  report.probeRefused = await refused(api.call('POST', '/probe', { channels: { 1: 255 } }));

  await app.invoke('setup:setConfigMode', true);
  await api.call('POST', '/probe', { channels: { 1: 255, 4: 200 } });
  await sleep(200);
  report.probe = Array.from(lastFrame().subarray(0, 4));
  await app.invoke('setup:setConfigMode', false);
  await sleep(400);
  report.afterConfigMode = { frame: Array.from(lastFrame().subarray(0, 4)), packets: await sentDuring(300) };

  await api.call('POST', '/setup', { status: 'concluido', pending: [] });
  report.readyPackets = await sentDuring(300);
  report.liveChangeRefused = await refused(api.call('POST', '/ops', { ops: [{ op: 'fixture.disable', id: 'PAR 2' }] }));

  const { show } = await app.invoke('show:get');
  const saved = await app.invoke('show:save', show);
  report.saved = { ok: saved.ok, fixtures: JSON.parse(fs.readFileSync(paths.showFile, 'utf-8')).fixtures.length };

  report.script = (await app.invoke('script:toggleById', 'chase-cores'))?.ok;
  await sleep(200);
  report.scriptLit = Array.from(lastFrame().subarray(0, 8)).some((v) => v > 0);

  app.app.emit('window-all-closed');
  await sleep(200);
  report.controlRemoved = !fs.existsSync(paths.controlFile);
  out(JSON.stringify(report));
}

main().then(
  () => process.exit(0),
  (error) => { out(JSON.stringify({ crash: error.stack })); process.exit(1); },
);
