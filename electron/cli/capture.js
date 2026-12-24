/**
 * capture.js — Escuta o Art-Net que outro programa (ex.: Lumikit) está mandando.
 * Só recebe: não envia nada.
 */

const dgram = require('dgram');

const ARTNET_PORT = 6454;

function parseArtDmx(msg) {
  if (msg.length < 20 || msg.toString('latin1', 0, 7) !== 'Art-Net' || msg.readUInt16LE(8) !== 0x5000) return null;
  const length = Math.min(msg.readUInt16BE(16), 512, msg.length - 18);
  return { universe: msg.readUInt16LE(14) & 0x7fff, data: msg.subarray(18, 18 + length) };
}

function summarize(universes) {
  return [...universes.entries()].sort((a, b) => a[0] - b[0]).map(([universe, u]) => {
    const channels = {};
    for (let i = 0; i < 512; i += 1) {
      if (u.max[i] === 0) continue;
      channels[i + 1] = { last: u.last[i], min: u.min[i], max: u.max[i] };
    }
    return { universe, frames: u.frames, channels };
  });
}

function captureArtNet({ seconds = 20, port = ARTNET_PORT, onListening } = {}) {
  return new Promise((resolve, reject) => {
    const universes = new Map();
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    socket.on('error', reject);
    socket.on('message', (msg) => {
      const packet = parseArtDmx(msg);
      if (!packet) return;
      let u = universes.get(packet.universe);
      if (!u) {
        u = { frames: 0, last: new Uint8Array(512), min: new Uint8Array(512).fill(255), max: new Uint8Array(512) };
        universes.set(packet.universe, u);
      }
      u.frames += 1;
      packet.data.forEach((value, i) => {
        u.last[i] = value;
        if (value < u.min[i]) u.min[i] = value;
        if (value > u.max[i]) u.max[i] = value;
      });
    });
    socket.bind(port, () => {
      onListening?.(socket.address().port);
      setTimeout(() => {
        socket.close();
        resolve({ seconds, universes: summarize(universes) });
      }, seconds * 1000);
    });
  });
}

module.exports = { captureArtNet, parseArtDmx };
