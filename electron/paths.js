/**
 * paths.js — Único lugar que decide onde ficam programa, dados do usuário e
 * configuração da máquina.
 *
 * Modo dev (repositório): dados continuam em shows/, scripts/ e
 * banco-de-conhecimento/, como sempre.
 * Modo instalado: o programa é somente leitura (app.asar); os dados vão para
 * %USERPROFILE%\VPLight e a configuração da máquina para o userData do Electron.
 *
 * VPLIGHT_DATA_DIR força a pasta de dados (testes e suporte).
 */

const os = require('os');
const path = require('path');

const APP_DIR_NAME = 'VP Light'; // mesmo nome de app.setName()
const DATA_DIR_NAME = 'VPLight';

/** userData do Electron, calculado sem Electron (usado pela CLI). */
function defaultUserDataDir({ platform = process.platform, env = process.env, homedir = os.homedir() } = {}) {
  if (platform === 'win32') {
    return path.join(env.APPDATA || path.join(homedir, 'AppData', 'Roaming'), APP_DIR_NAME);
  }
  if (platform === 'darwin') return path.join(homedir, 'Library', 'Application Support', APP_DIR_NAME);
  return path.join(env.XDG_CONFIG_HOME || path.join(homedir, '.config'), APP_DIR_NAME);
}

function resolvePaths({
  isPackaged,
  programRoot = path.join(__dirname, '..'),
  resourcesPath = process.resourcesPath,
  userDataDir,
  env = process.env,
  platform = process.platform,
  homedir = os.homedir(),
} = {}) {
  const userData = userDataDir || defaultUserDataDir({ platform, env, homedir });
  const override = env.VPLIGHT_DATA_DIR ? path.resolve(env.VPLIGHT_DATA_DIR) : null;
  const installedLayout = !!override || !!isPackaged;
  const dataDir = override || (isPackaged ? path.join(homedir, DATA_DIR_NAME) : programRoot);

  const inData = (...parts) => path.join(dataDir, ...parts);
  const showDir = installedLayout ? inData('show') : inData('shows');
  const knowledgeDir = installedLayout ? inData('conhecimento') : inData('banco-de-conhecimento');
  // Em dev o estado de configuração não mora no repositório: fica no userData.
  const setupDir = installedLayout ? knowledgeDir : userData;

  return {
    installedLayout,
    programRoot,
    dataDir,
    userData,
    showDir,
    showFile: path.join(showDir, 'vp.show.json'),
    scriptsDir: inData('scripts'),
    knowledgeDir,
    backupDir: installedLayout ? inData('backups') : path.join(userData, 'backups'),
    migrationDir: inData('migracao'),
    fixtureTemplate: path.join(showDir, 'fixture_template.json'),
    calibStateFile: installedLayout
      ? path.join(userData, 'ribalta-calib-state.json')
      : path.join(programRoot, 'electron', 'ribalta-calib-state.json'),
    settingsFile: path.join(userData, 'settings.json'),
    controlFile: path.join(userData, 'control.json'),
    logDir: path.join(userData, 'logs'),
    setupStateFile: path.join(setupDir, 'setup-state.json'),
    inventoryFile: path.join(installedLayout ? knowledgeDir : userData, 'inventario.json'),
    defaultsDir: isPackaged ? path.join(resourcesPath, 'defaults') : path.join(programRoot, 'resources', 'defaults'),
    workspaceTemplateDir: isPackaged
      ? path.join(resourcesPath, 'workspace-template')
      : path.join(programRoot, 'resources', 'workspace-template'),
  };
}

module.exports = { resolvePaths, defaultUserDataDir, APP_DIR_NAME, DATA_DIR_NAME };
