/**
 * controlApi.js — API local para a CLI `vpl` falar com o app aberto.
 *
 * Só escuta em 127.0.0.1 e exige o token gravado em control.json (legível apenas
 * pelo próprio usuário). Sem isso, um `vpl` rodando com o app aberto teria o
 * show sobrescrito no próximo "salvar" da tela.
 */

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const { writeJson } = require('./jsonFile');

const MAX_BODY = 1024 * 1024;

function reply(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('pedido grande demais'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!size) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8'))); } catch { reject(new Error('JSON inválido')); }
    });
    req.on('error', reject);
  });
}

function sameToken(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/**
 * @param {object} options
 * @param {Record<string, (body:object)=>any>} options.handlers chave "GET /status"
 * @param {string} options.controlFile
 * @returns {Promise<{port:number, token:string, close:()=>Promise<void>}>}
 */
function startControlApi({ handlers, controlFile, dataDir }) {
  const token = crypto.randomBytes(24).toString('hex');
  const server = http.createServer(async (req, res) => {
    if (!sameToken(req.headers['x-vplight-token'], token)) return reply(res, 401, { ok: false, error: 'não autorizado' });
    const handler = handlers[`${req.method} ${req.url}`];
    if (!handler) return reply(res, 404, { ok: false, error: 'rota desconhecida' });
    try {
      const result = await handler(await readBody(req));
      reply(res, 200, { ok: true, ...result });
    } catch (error) {
      reply(res, 400, { ok: false, error: error.message });
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      writeJson(controlFile, { port, token, pid: process.pid, dataDir });
      try { fs.chmodSync(controlFile, 0o600); } catch { /* Windows: ACL do perfil */ }
      resolve({
        port,
        token,
        close: () => new Promise((done) => {
          try { fs.rmSync(controlFile, { force: true }); } catch { /* já removido */ }
          server.close(() => done());
          server.closeAllConnections?.();
        }),
      });
    });
  });
}

module.exports = { startControlApi };
