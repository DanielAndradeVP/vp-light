const fs = require('fs');
const path = require('path');
const os = require('os');
const {
  buildDesktopEntry,
  installLinuxIcons,
  quoteDesktopExecArgument,
  refreshLinuxIconCaches,
} = require('./linuxDesktopIcon');

if (process.platform !== 'linux') {
  console.log('[VP Light] setup-linux-app ignorado: não é Linux.');
  process.exit(0);
}

const projectRoot = path.resolve(__dirname, '..');
const applicationsDir = path.join(os.homedir(), '.local', 'share', 'applications');
const desktopFilePath = path.join(applicationsDir, 'vp-light.desktop');
const launcherPath = path.join(projectRoot, 'tools', 'run-vp-light-dev.sh');

fs.mkdirSync(applicationsDir, { recursive: true });
fs.chmodSync(launcherPath, 0o755);
fs.chmodSync(path.join(projectRoot, 'tools', 'kill-dev-ports.sh'), 0o755);
const installedIcons = installLinuxIcons({ homeDir: os.homedir(), projectRoot });

const desktopContent = buildDesktopEntry({
  launcherCommand: `/bin/bash ${quoteDesktopExecArgument(launcherPath)}`,
  terminal: false,
});

fs.writeFileSync(desktopFilePath, desktopContent, 'utf8');
fs.chmodSync(desktopFilePath, 0o755);
refreshLinuxIconCaches({ homeDir: os.homedir() });

console.log('[VP Light] launcher configurado:');
console.log(launcherPath);
console.log('[VP Light] arquivo .desktop criado/atualizado:');
console.log(desktopFilePath);
console.log('[VP Light] ícones instalados:');
console.log(installedIcons.join('\n'));
