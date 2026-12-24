import { createRequire } from 'node:module';
import { afterAll, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const artnet = require('../electron/engine/artnet.js');
const outputs = require('../electron/outputs/index.js');
const { createFtdiOutput, BAUD_RATE } = require('../electron/outputs/ftdi.js');

function fakeDriver() {
  const writes = [];
  const calls = { open: 0, close: 0, baud: null };
  const device = {
    resetDevice() {}, setBaudRate(b) { calls.baud = b; }, setDataCharacteristics() {}, setFlowControl() {},
    setTimeouts() {}, purge() {}, setBreakOn() {}, setBreakOff() {},
    async write(frame) { writes.push(Uint8Array.from(frame)); },
    async close() { calls.close += 1; },
  };
  return {
    writes, calls,
    FT_BITS_8: 8, FT_STOP_BITS_2: 2, FT_PARITY_NONE: 0, FT_FLOW_NONE: 0, FT_PURGE_TX: 2,
    async getDeviceInfoList() { return [{ serial_number: 'ABC', description: 'teste' }]; },
    async openDevice() { calls.open += 1; return device; },
  };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('saída FTDI', () => {
  it('envia quadro DMX de 513 bytes a 250 kbaud e fecha ao parar', async () => {
    const driver = fakeDriver();
    const output = createFtdiOutput({ driver, sleep: tick });
    const universe = new Uint8Array(512);
    universe[0] = 200;
    output.send(universe);
    output.start();
    while (driver.writes.length < 2) await tick();
    await output.stop();
    expect(driver.calls.baud).toBe(BAUD_RATE);
    expect(driver.writes[0]).toHaveLength(513);
    expect([driver.writes[0][0], driver.writes[0][1]]).toEqual([0, 200]);
    expect(driver.calls.close).toBe(1);
  });

  it('parar e ligar em seguida não abre o conversor duas vezes ao mesmo tempo', async () => {
    const driver = fakeDriver();
    const output = createFtdiOutput({ driver, sleep: tick });
    output.start();
    output.stop();
    output.start();
    while (driver.writes.length < 2) await tick();
    await output.stop();
    expect(driver.calls.open - driver.calls.close).toBe(0);
  });
});

describe('seleção de saída', () => {
  afterAll(() => {
    outputs._setFtdiFactoryForTests(null);
    outputs.configure({ type: 'artnet', universe: 0 });
    outputs.setEnabled(true);
  });

  it('desligada não envia nada', () => {
    const send = vi.spyOn(artnet, 'sendArtDMX').mockImplementation(() => {});
    const flush = vi.spyOn(artnet, 'flushArtDMX').mockImplementation(() => {});
    outputs.configure({ type: 'artnet', universe: 3 });
    outputs.setEnabled(false);
    outputs.send(new Uint8Array(512));
    outputs.flush(new Uint8Array(512));
    expect(send).not.toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
    outputs.setEnabled(true);
    outputs.send(new Uint8Array(512));
    expect(send).toHaveBeenCalledOnce();
    expect(artnet.getUniverseNumber()).toBe(3);
    send.mockRestore();
    flush.mockRestore();
  });

  it('só liga a FTDI quando a saída está habilitada', () => {
    const ftdi = { start: vi.fn(), stop: vi.fn(), send: vi.fn(), status: () => ({ type: 'ftdi' }) };
    outputs._setFtdiFactoryForTests(() => ftdi);
    outputs.setEnabled(false);
    outputs.configure({ type: 'ftdi' });
    expect(ftdi.start).not.toHaveBeenCalled();
    outputs.setEnabled(true);
    expect(ftdi.start).toHaveBeenCalledOnce();
  });
});
