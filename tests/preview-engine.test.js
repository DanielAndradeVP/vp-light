import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const compositor = require('../electron/engine/compositor.js');
const universe = require('../electron/engine/universe.js');
const interpolator = require('../electron/engine/interpolator.js');
const { createPreviewEngine, SLOW_FRAME_MS, SLOW_FRAMES_LIMIT } = require('../electron/engine/previewEngine.js');

// Moving fictício com speed virtual: speed CH7, pan CH1, tilt CH3.
const INTERP_CONFIG = [{ fixtureId: 'mov', speedChannel: 7, panChannel: 1, tiltChannel: 3 }];

function scriptLayer(writeFn) {
  const buffer = new Uint8Array(512);
  const touched = new Uint8Array(512);
  let frame = 0;
  const SetChannel = (ch, v) => { buffer[ch - 1] = v; touched[ch - 1] = 1; };
  return {
    buffer,
    touched,
    context: {
      OnExecute: () => { writeFn(SetChannel, frame++); },
      OnTerminate: vi.fn(),
    },
  };
}

// Script "ao vivo": move pan/tilt, mexe no speed virtual e em canais comuns.
const liveWriter = (SetChannel, f) => {
  SetChannel(1, (f * 7) % 256);
  SetChannel(3, (f * 3) % 256);
  SetChannel(7, 60);
  SetChannel(10, 200);
  SetChannel(20, (f * 11) % 256);
};

// Script de preview: escreve NOS MESMOS canais (inclusive pan/tilt/speed) com outros valores.
const previewWriter = (SetChannel, f) => {
  SetChannel(1, 255 - (f % 256));
  SetChannel(3, 128);
  SetChannel(7, 0);
  SetChannel(10, 5);
  SetChannel(20, 99);
  SetChannel(30, 255);
};

function resetLive() {
  compositor.clearLayers();
  compositor.setSceneLock(new Uint8Array(512), {});
  universe.setChannelOffsets({});
  universe.blackout();
  interpolator.configure(INTERP_CONFIG);
}

/** Simula o tick do engine e devolve o que iria pro Art-Net em cada frame. */
function runLiveFrames(frames, onAfterArtNet) {
  const sent = [];
  for (let i = 0; i < frames; i++) {
    interpolator.tick();
    compositor.renderFrame();
    sent.push(Uint8Array.from(universe.getUniverse())); // "sendArtDMX"
    if (onAfterArtNet) onAfterArtNet(i);
  }
  return sent;
}

describe('Playground 3D — invariante de ouro', () => {
  beforeEach(resetLive);

  it('com o Playground armado, o buffer enviado ao Art-Net é idêntico byte a byte', () => {
    compositor.addLayer('script:live', scriptLayer(liveWriter));
    const baseline = runLiveFrames(40);

    resetLive();
    compositor.addLayer('script:live', scriptLayer(liveWriter));
    const preview = createPreviewEngine();
    preview.configureInterpolator(INTERP_CONFIG);
    preview.arm();
    preview.setScript({ scriptId: 'preview', label: 'preview', ...scriptLayer(previewWriter) });
    const withPreview = runLiveFrames(40, () => preview.renderFrame());

    expect(withPreview).toEqual(baseline);
  });

  it('o preview não registra camada nem canais controlados no compositor', () => {
    const preview = createPreviewEngine();
    preview.configureInterpolator(INTERP_CONFIG);
    preview.arm();
    preview.setScript({ scriptId: 'p', label: 'p', ...scriptLayer(previewWriter) });
    for (let i = 0; i < 5; i++) preview.renderFrame();

    expect(compositor.layerCount()).toBe(0);
    expect(compositor.getActiveControlledChannels().some(Boolean)).toBe(false);
    expect(Array.from(universe.getUniverse()).some(Boolean)).toBe(false);
  });

  it('o buffer do preview mostra o script do preview, não o do palco', () => {
    compositor.addLayer('script:live', scriptLayer(liveWriter));
    const preview = createPreviewEngine();
    preview.arm();
    preview.setScript({ scriptId: 'p', label: 'p', ...scriptLayer(previewWriter) });
    let previewFrame;
    runLiveFrames(3, () => { previewFrame = Uint8Array.from(preview.renderFrame()); });

    expect(previewFrame[9]).toBe(5);    // CH10 do preview, não 200 do palco
    expect(previewFrame[29]).toBe(255); // CH30 só existe no preview
    expect(universe.getUniverse()[29]).toBe(0);
  });
});

describe('previewEngine', () => {
  beforeEach(resetLive);

  it('pan/tilt passam pelo interpolador próprio do preview', () => {
    const preview = createPreviewEngine();
    preview.configureInterpolator(INTERP_CONFIG);
    preview.arm();
    preview.setScript({
      scriptId: 'p', label: 'p',
      ...scriptLayer((SetChannel) => { SetChannel(7, 128); SetChannel(1, 200); }),
    });
    preview.renderFrame(); // define alvo
    const frame = preview.renderFrame(); // avança 1 passo
    expect(frame[0]).toBeGreaterThan(0);
    expect(frame[0]).toBeLessThan(200);
    expect(frame[6]).toBe(0); // speed virtual nunca vai ao universo
  });

  it('aplica os mesmos offsets do palco (3D geometricamente igual)', () => {
    universe.setChannelOffsets({ 50: 44 });
    const preview = createPreviewEngine();
    preview.arm();
    preview.setScript({ scriptId: 'p', label: 'p', ...scriptLayer((SetChannel) => SetChannel(50, 10)) });
    expect(preview.renderFrame()[49]).toBe(54);
  });

  it('respeita canais de fixtures desabilitados', () => {
    const preview = createPreviewEngine({ getDisabledChannels: () => new Set([30]) });
    preview.arm();
    preview.setScript({ scriptId: 'p', label: 'p', ...scriptLayer(previewWriter) });
    expect(preview.renderFrame()[29]).toBe(0);
  });

  it('base preta: ao limpar o script o preview volta a zero e roda o OnTerminate', () => {
    const preview = createPreviewEngine();
    preview.arm();
    const layer = scriptLayer(previewWriter);
    preview.setScript({ scriptId: 'p', label: 'p', ...layer });
    preview.renderFrame();
    preview.clearScript();
    expect(layer.context.OnTerminate).toHaveBeenCalledTimes(1);
    expect(Array.from(preview.renderFrame()).some(Boolean)).toBe(false);
    expect(preview.getStatus()).toEqual({ armed: true, scriptId: null, label: null });
  });

  it('trocar de script substitui o anterior', () => {
    const preview = createPreviewEngine();
    preview.arm();
    const first = scriptLayer(previewWriter);
    preview.setScript({ scriptId: 'a', label: 'A', ...first });
    preview.setScript({ scriptId: 'b', label: 'B', ...scriptLayer((SetChannel) => SetChannel(40, 1)) });
    expect(first.context.OnTerminate).toHaveBeenCalledTimes(1);
    expect(preview.isPreviewing('b')).toBe(true);
    const frame = preview.renderFrame();
    expect(frame[29]).toBe(0);
    expect(frame[39]).toBe(1);
  });

  it('disarm limpa o script e desarma', () => {
    const preview = createPreviewEngine();
    preview.arm();
    preview.setScript({ scriptId: 'p', label: 'p', ...scriptLayer(previewWriter) });
    preview.disarm();
    expect(preview.getStatus()).toEqual({ armed: false, scriptId: null, label: null });
  });

  it('erro no OnExecute derruba só o preview e avisa', () => {
    const onAutoStop = vi.fn();
    const preview = createPreviewEngine({ onAutoStop });
    preview.arm();
    preview.setScript({
      scriptId: 'p', label: 'Quebrado',
      ...scriptLayer(() => { throw new Error('boom'); }),
    });
    expect(() => preview.renderFrame()).not.toThrow();
    expect(onAutoStop).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', label: 'Quebrado', message: 'boom' }));
    expect(preview.getStatus().scriptId).toBeNull();
    expect(preview.isArmed()).toBe(true);
  });

  it(`watchdog: acima de ${SLOW_FRAME_MS}ms por ${SLOW_FRAMES_LIMIT} frames seguidos o preview se desliga`, () => {
    let clock = 0;
    const onAutoStop = vi.fn();
    const preview = createPreviewEngine({ onAutoStop, now: () => clock });
    preview.arm();
    preview.setScript({
      scriptId: 'p', label: 'Pesado',
      ...scriptLayer(() => { clock += SLOW_FRAME_MS + 5; }),
    });
    for (let i = 0; i < SLOW_FRAMES_LIMIT - 1; i++) preview.renderFrame();
    expect(onAutoStop).not.toHaveBeenCalled();
    preview.renderFrame();
    expect(onAutoStop).toHaveBeenCalledWith(expect.objectContaining({ type: 'slow', label: 'Pesado' }));
    expect(preview.getStatus().scriptId).toBeNull();
  });

  it('um frame lento isolado não desliga o preview', () => {
    let clock = 0;
    let n = 0;
    const onAutoStop = vi.fn();
    const preview = createPreviewEngine({ onAutoStop, now: () => clock });
    preview.arm();
    preview.setScript({
      scriptId: 'p', label: 'p',
      ...scriptLayer(() => { clock += (n++ % 2 === 0) ? SLOW_FRAME_MS + 5 : 1; }),
    });
    for (let i = 0; i < 10; i++) preview.renderFrame();
    expect(onAutoStop).not.toHaveBeenCalled();
  });
});

describe('refatorações aditivas (paridade)', () => {
  beforeEach(resetLive);

  it('createInterpolator produz a mesma sequência da instância padrão', () => {
    const writes = [];
    const local = interpolator.createInterpolator({ writeChannel: (ch, v) => writes.push([ch, v]), quiet: true });
    local.configure(INTERP_CONFIG);
    const defaultSeq = [];
    const localSeq = [];
    for (const [speed, pan, tilt] of [[200, 255, 40], [0, 10, 200], [128, 128, 128]]) {
      interpolator.setSpeed(7, speed); interpolator.setTarget(1, pan); interpolator.setTarget(3, tilt);
      local.setSpeed(7, speed); local.setTarget(1, pan); local.setTarget(3, tilt);
      for (let i = 0; i < 20; i++) {
        interpolator.tick();
        defaultSeq.push([universe.getUniverse()[0], universe.getUniverse()[2]]);
        writes.length = 0;
        local.tick();
        localSeq.push([writes.find(w => w[0] === 1)[1], writes.find(w => w[0] === 3)[1]]);
      }
    }
    expect(localSeq).toEqual(defaultSeq);
  });

  it('createUniverse é independente do universo do palco', () => {
    const other = universe.createUniverse();
    other.setChannel(5, 123);
    expect(universe.getUniverse()[4]).toBe(0);
    universe.setChannel(6, 77);
    expect(other.getRawBuffer()[5]).toBe(0);
  });
});
