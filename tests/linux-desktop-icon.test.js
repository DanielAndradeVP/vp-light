import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const temporaryDirectories = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// Scripts de atalho do Linux: não se aplicam ao Windows.
describe.skipIf(process.platform === 'win32')('icone do launcher Linux', () => {
  it('instala o icone no tema hicolor e usa o nome estavel no .desktop', () => {
    const {
      buildDesktopEntry,
      installLinuxIcon,
      quoteDesktopExecArgument,
    } = require('../tools/linuxDesktopIcon.js');
    const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vp-light-icon-'));
    temporaryDirectories.push(homeDir);
    const sourceIcon = path.join(homeDir, 'source.png');
    fs.writeFileSync(sourceIcon, 'png-fixture');

    const installedIcon = installLinuxIcon({ homeDir, sourceIcon, size: 256 });
    const desktopEntry = buildDesktopEntry({
      launcherCommand: '/bin/bash /opt/vp-light/run.sh',
      terminal: false,
    });

    expect(installedIcon).toBe(path.join(
      homeDir,
      '.local/share/icons/hicolor/256x256/apps/vp-light.png',
    ));
    expect(fs.readFileSync(installedIcon, 'utf8')).toBe('png-fixture');
    expect(desktopEntry).toContain('Icon=vp-light\n');
    expect(desktopEntry).not.toContain('Icon=/');
    expect(quoteDesktopExecArgument('/opt/VP Light/run.sh'))
      .toBe('"/opt/VP Light/run.sh"');
  });

  it.each([
    'tools/setup-linux-app.js',
    'tools/setup-linux-desktop-icon.js',
  ])('%s instala o icone nomeado usado pelo launcher', script => {
    const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vp-light-setup-'));
    temporaryDirectories.push(homeDir);

    const result = spawnSync(process.execPath, [script], {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: { ...process.env, HOME: homeDir },
    });

    expect(result.status, result.stderr).toBe(0);
    const desktopFile = path.join(
      homeDir,
      '.local/share/applications/vp-light.desktop',
    );
    const desktopEntry = fs.readFileSync(desktopFile, 'utf8');
    expect(desktopEntry).toContain('Icon=vp-light\n');
    expect(desktopEntry).not.toContain('assets/icons/icon.png');

    for (const size of [128, 256, 512]) {
      const installedIcon = path.join(
        homeDir,
        `.local/share/icons/hicolor/${size}x${size}/apps/vp-light.png`,
      );
      expect(fs.statSync(installedIcon).size).toBeGreaterThan(0);
      const png = fs.readFileSync(installedIcon);
      expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
      expect(png.readUInt32BE(16)).toBe(size);
      expect(png.readUInt32BE(20)).toBe(size);
    }
  });
});
