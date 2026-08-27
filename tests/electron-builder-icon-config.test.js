import { describe, expect, it } from 'vitest';
import packageJson from '../package.json';

describe('electron-builder icon config', () => {
  it('packages the runtime icon assets used by electron/main.js', () => {
    expect(packageJson.build.files).toContain('assets/icons/**/*');
  });

  it('declares platform icons for packaged app launchers', () => {
    expect(packageJson.build.win).toMatchObject({
      icon: 'assets/icons/icon.ico',
    });
    expect(packageJson.build.linux).toMatchObject({
      icon: 'assets/icons/icon.png',
    });
  });
});
