/**
 * ftdi.js — Saída DMX direta por conversor FTDI "Open DMX" (FT232R, ex. SL3000).
 *
 * O conversor é passivo: o computador gera o quadro DMX inteiro (break +
 * start code + 512 canais) e precisa repeti-lo continuamente. Por isso há um
 * laço próprio que reenvia o último quadro, independente da engine. Congelar o
 * palco é simplesmente parar de atualizar o quadro.
 *
 * A biblioteca nativa (ftdi-d2xx) é carregada só quando esta saída é usada.
 */

const BAUD_RATE = 250000;
const FRAME_INTERVAL_MS = 30;
const RETRY_MS = 2000;

function loadDriver() {
  return require('ftdi-d2xx');
}

function createFtdiOutput({ serial = null, driver = null, sleep = defaultSleep } = {}) {
  const frame = new Uint8Array(513); // byte 0 = start code
  let running = false;
  let generation = 0;
  let device = null;
  let loopPromise = Promise.resolve();
  let lastError = null;
  let framesSent = 0;

  async function open() {
    const lib = driver || loadDriver();
    let target = serial;
    if (!target) {
      const list = await lib.getDeviceInfoList();
      if (!list.length) throw new Error('nenhum conversor USB-DMX (FTDI) encontrado');
      if (list.length > 1) {
        throw new Error(`há ${list.length} conversores FTDI; escolha o número de série na configuração`);
      }
      target = list[0].serial_number;
    }
    const dev = await lib.openDevice(target);
    dev.resetDevice();
    dev.setBaudRate(BAUD_RATE);
    dev.setDataCharacteristics(lib.FT_BITS_8, lib.FT_STOP_BITS_2, lib.FT_PARITY_NONE);
    dev.setFlowControl(lib.FT_FLOW_NONE, 0, 0);
    dev.setTimeouts(200, 200);
    dev.purge(lib.FT_PURGE_TX);
    return dev;
  }

  async function closeDevice() {
    const dev = device;
    device = null;
    if (dev) await dev.close().catch(() => {});
  }

  async function loop(gen) {
    const alive = () => running && gen === generation;
    while (alive()) {
      try {
        if (!device) device = await open();
        device.setBreakOn();
        device.setBreakOff();
        await device.write(frame);
        framesSent += 1;
        lastError = null;
        await sleep(FRAME_INTERVAL_MS);
      } catch (e) {
        // Cabo puxado, driver ausente etc.: registra uma vez e tenta de novo.
        if (lastError !== e.message) console.error('[ftdi]', e.message);
        lastError = e.message;
        await closeDevice();
        if (alive()) await sleep(RETRY_MS);
      }
    }
    await closeDevice();
  }

  return {
    type: 'ftdi',
    start() {
      if (running) return;
      running = true;
      const gen = ++generation;
      // Encadeia no laço anterior: nunca dois laços abrindo o mesmo conversor.
      loopPromise = loopPromise.then(() => loop(gen));
    },
    send(universe) {
      frame.set(universe.subarray(0, 512), 1);
    },
    stop() {
      running = false;
      generation += 1;
      return loopPromise;
    },
    status() {
      return { type: 'ftdi', connected: !!device && !lastError, lastError, framesSent };
    },
  };
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function listFtdiDevices(driver = null) {
  try {
    const lib = driver || loadDriver();
    const list = await lib.getDeviceInfoList();
    return { ok: true, devices: list.map(d => ({ serial: d.serial_number, description: d.description })) };
  } catch (e) {
    return { ok: false, error: e.message, devices: [] };
  }
}

module.exports = { createFtdiOutput, listFtdiDevices, BAUD_RATE };
