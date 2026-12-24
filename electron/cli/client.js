/**
 * client.js — Fala com o VP Light aberto, se houver.
 */

const fs = require('fs');
const http = require('http');
const path = require('path');
const { readJson } = require('../jsonFile');

function request({ port, token }, method, route, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = http.request({
      host: '127.0.0.1', port, method, path: route, timeout: 5000,
      headers: {
        'x-vplight-token': token,
        ...(payload ? { 'content-type': 'application/json', 'content-length': payload.length } : {}),
      },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8'))); } catch (e) { reject(e); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('sem resposta')));
    req.on('error', reject);
    req.end(payload);
  });
}

const isAlive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
};

/**
 * @returns {Promise<{call:Function}|null>} null se o app está fechado. Lança se ele
 * está aberto mas não responde: gravar no arquivo por fora seria perdido.
 */
async function connectToApp(paths) {
  const control = readJson(paths.controlFile);
  if (!control?.port || !isAlive(control.pid)) {
    if (control) fs.rmSync(paths.controlFile, { force: true });
    return null;
  }
  if (path.resolve(control.dataDir) !== path.resolve(paths.dataDir)) {
    throw new Error(`o VP Light aberto usa outra pasta de dados (${control.dataDir})`);
  }
  const call = async (method, route, body) => {
    const response = await request(control, method, route, body);
    if (!response.ok) throw new Error(response.error);
    const { ok, ...result } = response;
    return result;
  };
  try {
    await call('GET', '/status');
  } catch (e) {
    // Porta de um processo que morreu e teve o PID reaproveitado.
    if (e.code === 'ECONNREFUSED') { fs.rmSync(paths.controlFile, { force: true }); return null; }
    throw new Error(`o VP Light está aberto mas não respondeu: ${e.message}`);
  }
  return { call };
}

module.exports = { connectToApp };
