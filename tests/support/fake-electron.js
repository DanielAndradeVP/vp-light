/**
 * fake-electron.js — Roda o processo principal REAL sem janela e sem rede.
 *
 * Só o módulo `electron` é simulado. Todo socket UDP é substituído ANTES de o
 * app carregar: nenhum pacote Art-Net sai deste processo, nem para o loopback —
 * é seguro rodar os testes na própria máquina que opera as luzes.
 */

const dgram = require('dgram');
const Module = require('module');
const { EventEmitter } = require('events');
const path = require('path');

function fakeSockets(packets) {
  dgram.createSocket = () => {
    const socket = new EventEmitter();
    const done = (args) => { const cb = args.find((a) => typeof a === 'function'); if (cb) setImmediate(cb); };
    Object.assign(socket, {
      bind: (...args) => done(args),
      send: (...args) => { packets.push(Uint8Array.from(args[0])); done(args); },
      close: (...args) => done(args),
      setBroadcast() {}, unref() {}, ref() {},
      address: () => ({ address: '127.0.0.1', port: 0 }),
    });
    return socket;
  };
}

function fakeElectron({ isPackaged, userData }) {
  const handlers = new Map();
  const sent = [];
  const noop = () => {};
  const app = Object.assign(new EventEmitter(), {
    isPackaged,
    commandLine: { appendSwitch: noop },
    setName: noop, setDesktopName: noop, setAppUserModelId: noop,
    getPath: () => userData,
    requestSingleInstanceLock: () => true,
    whenReady: () => new Promise((resolve) => setImmediate(resolve)),
    quit: noop, exit: noop,
  });
  class BrowserWindow extends EventEmitter {
    constructor() {
      super();
      this.webContents = Object.assign(new EventEmitter(), {
        send: (channel) => sent.push(channel),
        openDevTools: noop, setWindowOpenHandler: noop,
      });
    }
    loadURL() { return Promise.resolve(); }
    loadFile() { return Promise.resolve(); }
    isDestroyed() { return false; }
    isMinimized() { return false; }
    setMenu() {} setMenuBarVisibility() {} removeMenu() {} show() {} focus() {} restore() {} maximize() {} setIcon() {}
  }
  return {
    handlers,
    sent,
    module: {
      app,
      BrowserWindow,
      ipcMain: { handle: (name, fn) => handlers.set(name, fn), on: noop },
      dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }), showSaveDialog: async () => ({ canceled: true }) },
      nativeImage: { createFromPath: () => ({ isEmpty: () => false }) },
      shell: { openPath: async () => '' },
    },
  };
}

/** @returns {{invoke:Function, packets:Uint8Array[], sent:string[], app:object}} */
function bootMain({ mainFile, isPackaged, userData, resourcesPath }) {
  const packets = [];
  fakeSockets(packets);
  const electron = fakeElectron({ isPackaged, userData });
  const load = Module._load;
  Module._load = function (request, ...rest) {
    return request === 'electron' ? electron.module : load.call(this, request, ...rest);
  };
  if (resourcesPath) process.resourcesPath = resourcesPath;
  require(path.resolve(mainFile));
  return {
    packets,
    sent: electron.sent,
    app: electron.module.app,
    invoke: (name, ...args) => electron.handlers.get(name)({}, ...args),
  };
}

module.exports = { bootMain };
