const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ICON_NAME = 'vp-light';
const ICON_SIZES = Object.freeze([128, 256, 512]);

function buildDesktopEntry({ launcherCommand, terminal }) {
  return `[Desktop Entry]
Name=VP Light
Comment=VP Light - Lighting Control Software
Exec=${launcherCommand}
Icon=${ICON_NAME}
Terminal=${terminal ? 'true' : 'false'}
Type=Application
Categories=Development;Utility;
StartupNotify=true
StartupWMClass=vp-light
`;
}

function quoteDesktopExecArgument(argument) {
  const escaped = String(argument).replace(/[\\"`$]/g, '\\$&');
  return `"${escaped}"`;
}

function installLinuxIcon({ homeDir, sourceIcon, size }) {
  if (!Number.isInteger(size) || size <= 0) {
    throw new Error(`Tamanho de icone invalido: ${size}`);
  }
  if (!fs.existsSync(sourceIcon)) {
    throw new Error(`Icone de origem nao encontrado: ${sourceIcon}`);
  }

  const targetDirectory = path.join(
    homeDir,
    '.local', 'share', 'icons', 'hicolor', `${size}x${size}`, 'apps',
  );
  const targetIcon = path.join(targetDirectory, `${ICON_NAME}.png`);
  fs.mkdirSync(targetDirectory, { recursive: true });
  fs.copyFileSync(sourceIcon, targetIcon);
  fs.chmodSync(targetIcon, 0o644);
  return targetIcon;
}

function installLinuxIcons({ homeDir, projectRoot }) {
  return ICON_SIZES.map(size => installLinuxIcon({
    homeDir,
    size,
    sourceIcon: path.join(projectRoot, 'assets', 'icons', `icon-${size}.png`),
  }));
}

function refreshLinuxIconCaches({ homeDir }) {
  const environment = { ...process.env, HOME: homeDir };
  const applicationsDirectory = path.join(homeDir, '.local', 'share', 'applications');
  const iconThemeDirectory = path.join(homeDir, '.local', 'share', 'icons', 'hicolor');
  const commands = [
    ['xdg-icon-resource', ['forceupdate', '--theme', 'hicolor']],
    ['update-desktop-database', [applicationsDirectory]],
    ['gtk-update-icon-cache', ['-f', '-t', iconThemeDirectory]],
  ];

  return commands.map(([command, args]) => {
    const result = spawnSync(command, args, { env: environment, encoding: 'utf8' });
    return Object.freeze({
      command,
      available: result.error?.code !== 'ENOENT',
      status: result.status,
    });
  });
}

module.exports = {
  ICON_NAME,
  ICON_SIZES,
  buildDesktopEntry,
  installLinuxIcon,
  installLinuxIcons,
  quoteDesktopExecArgument,
  refreshLinuxIconCaches,
};
