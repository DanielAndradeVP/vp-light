/**
 * outputs/index.js — Saída DMX ativa. A engine chama send() a cada frame e não
 * sabe se o destino é Art-Net ou USB.
 *
 * Desligada (setup pendente) = nada sai, por nenhum caminho.
 */

const artnet = require('../engine/artnet');
const { createFtdiOutput } = require('./ftdi');

let _enabled = true;
let _type = 'artnet';
let _ftdi = null;
let _ftdiFactory = createFtdiOutput;

function configure(outputSettings = {}) {
  const type = outputSettings.type === 'ftdi' ? 'ftdi' : 'artnet';
  artnet.setUniverse(outputSettings.universe ?? 0);
  if (_ftdi) {
    _ftdi.stop();
    _ftdi = null;
  }
  _type = type;
  if (type === 'ftdi') {
    _ftdi = _ftdiFactory({ serial: outputSettings.ftdiSerial });
    if (_enabled) _ftdi.start();
  }
}

/** Liga/desliga toda a saída física. */
function setEnabled(enabled) {
  _enabled = !!enabled;
  if (!_ftdi) return;
  if (_enabled) _ftdi.start();
  else _ftdi.stop();
}

function send(universe) {
  if (!_enabled) return;
  if (_type === 'ftdi') {
    // Congelado: o laço da FTDI continua repetindo o último quadro.
    if (!artnet.isFrozen()) _ftdi.send(universe);
    return;
  }
  artnet.sendArtDMX(universe);
}

/** Envio imediato ao descongelar (evita esperar o próximo tick). */
function flush(universe) {
  if (!_enabled) return;
  if (_type === 'ftdi') _ftdi.send(universe);
  else artnet.flushArtDMX(universe);
}

function status() {
  const base = { enabled: _enabled, frozen: artnet.isFrozen() };
  if (_type === 'ftdi') return { ...base, ..._ftdi.status() };
  return { ...base, type: 'artnet', universe: artnet.getUniverseNumber(), interfaces: artnet.getActiveInterfaces() };
}

function close() {
  if (_ftdi) _ftdi.stop();
  artnet.closeSocket();
}

function _setFtdiFactoryForTests(factory) {
  _ftdiFactory = factory || createFtdiOutput;
}

module.exports = { configure, setEnabled, send, flush, status, close, _setFtdiFactoryForTests };
