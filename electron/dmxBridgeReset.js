/**
 * dmxBridgeReset.js — Reinicia a ponte Art-Net -> USB-DMX (olad) no Linux.
 *
 * Mesma correção documentada em tools/reset-dmx.sh, reimplementada aqui (em vez de
 * invocar o script) porque tools/ não entra no build empacotado — só electron/**,
 * dist/**, shows/** e scripts/** (ver package.json > build.files).
 *
 * Causa raiz documentada em:
 *   docs/relatorios/2026-07-24-incidente-sem-sinal-artnet-ola.md
 *   docs/relatorios/2026-08-12-incidente-sl3000-sem-luz-olad-artnet.md
 *
 * O plugin Art-Net do olad só enumera interfaces de rede uma vez, no próprio start
 * do olad. Se ele (re)inicia antes de existir uma interface de rede pronta (boot,
 * ou queda breve de link num suspend/resume), a porta Art-Net 6454 nunca abre e
 * nenhum sinal chega ao conversor USB (SL3000) — mesmo com o VP Light transmitindo
 * normalmente e a interface física com LED verde. `sudo systemctl restart olad`,
 * com a rede já pronta, resolve em segundos.
 */

const { execFile } = require('child_process');
const os = require('os');

const ARTNET_PORT_PATTERN = /:6454\b/;
const RESTART_TIMEOUT_MS = 10_000;
const STATUS_TIMEOUT_MS = 8_000;
const POST_RESTART_WAIT_MS = 2_000;

function run(cmd, args, timeoutMs = STATUS_TIMEOUT_MS) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs }, (error, stdout, stderr) => {
      resolve({ error, stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function isArtNetPortListening() {
  const { error, stdout } = await run('ss', ['-uln']);
  if (error) return false;
  return ARTNET_PORT_PATTERN.test(stdout);
}

/**
 * Confirma via `ola_dev_info` que a entrada Art-Net e a saída USB (FTDI/SL3000)
 * estão ambas presentes — sinal de que a ponte está de ponta a ponta funcional,
 * não só que o processo olad subiu.
 */
async function checkOlaDevices() {
  const { error, stdout } = await run('ola_dev_info', []);
  if (error) return { artnetUp: false, ftdiUp: false };
  return {
    artnetUp: /ArtNet \[/.test(stdout),
    ftdiUp: /FT232R USB UART/.test(stdout),
  };
}

/**
 * Reabre o plugin FTDI sem reiniciar o daemon inteiro. Isso recupera o caso em
 * que o dispositivo continua visível no ola_dev_info, mas o libusb perdeu o
 * handle e passa a registrar "usb bulk write failed" em todo frame.
 *
 * O ID do plugin varia entre instalações, então ele é descoberto pelo texto da
 * descrição em vez de ficar fixo no código.
 */
async function resetFtdiPlugin() {
  const { error, stdout } = await run('ola_plugin_info', ['--list-plugin-ids']);
  if (error) return { ok: false, reason: 'ola_plugin_info indisponível' };

  const pluginIds = stdout.match(/\b\d+\b/g) || [];
  let ftdiPluginId = null;
  for (const pluginId of pluginIds) {
    const info = await run('ola_plugin_info', ['--plugin-id', pluginId]);
    if (/FTDI USB Chipset DMX Plugin/i.test(info.stdout)) {
      ftdiPluginId = pluginId;
      break;
    }
  }
  if (!ftdiPluginId) return { ok: false, reason: 'plugin FTDI não encontrado' };

  const disabled = await run('ola_plugin_state', [
    '--plugin-id', ftdiPluginId, '--state', 'disable',
  ]);
  if (disabled.error) return { ok: false, reason: disabled.stderr.trim() || disabled.error.message };

  await sleep(500);
  const enabled = await run('ola_plugin_state', [
    '--plugin-id', ftdiPluginId, '--state', 'enable',
  ]);
  if (enabled.error) return { ok: false, reason: enabled.stderr.trim() || enabled.error.message };

  await sleep(POST_RESTART_WAIT_MS);
  return { ok: true, pluginId: ftdiPluginId };
}

/**
 * Reinicia o olad (ponte Art-Net -> USB-DMX) e confirma se voltou a funcionar.
 * Só se aplica no Linux — no Windows a ponte é o "art-net to dmx.exe" externo,
 * que este app não controla.
 * @returns {Promise<{ok: boolean, message: string, unsupported?: boolean}>}
 */
async function resetDmxBridge() {
  if (os.platform() !== 'linux') {
    return {
      ok: false,
      unsupported: true,
      message: 'Reset automático só existe no Linux (ponte olad). Nesta plataforma, confira '
        + 'se o "art-net to dmx.exe" está aberto e mostrando "Enttec open DMX interface selected".',
    };
  }

  // Primeiro tenta recuperar o FTDI pelo próprio OLA. Não exige sudo e resolve
  // o estado mais comum durante a operação: o USB aparece, mas o handle libusb
  // ficou inválido e a escrita DMX falha.
  const pluginReset = await resetFtdiPlugin();
  if (pluginReset.ok) {
    const portAfterPluginReset = await isArtNetPortListening();
    const devicesAfterPluginReset = await checkOlaDevices();
    if (portAfterPluginReset && devicesAfterPluginReset.artnetUp && devicesAfterPluginReset.ftdiUp) {
      return {
        ok: true,
        message: 'Plugin FTDI reaberto no OLA. Entrada Art-Net e saída SL3000/USB '
          + 'confirmadas — o sinal deve estar de volta no palco.',
      };
    }
  }

  const { error: restartError, stderr: restartStderr } = await run(
    'sudo', ['-n', 'systemctl', 'restart', 'olad'], RESTART_TIMEOUT_MS,
  );

  if (restartError) {
    return {
      ok: false,
      message: `Falha ao reiniciar o olad: ${restartStderr.trim() || restartError.message}`,
    };
  }

  await sleep(POST_RESTART_WAIT_MS);

  const portAfter = await isArtNetPortListening();
  const { artnetUp, ftdiUp } = await checkOlaDevices();

  if (portAfter && artnetUp && ftdiUp) {
    return {
      ok: true,
      message: 'Ponte Art-Net → USB (olad) reiniciada. Entrada Art-Net e saída SL3000/USB '
        + 'confirmadas — o sinal deve estar de volta no palco.',
    };
  }

  if (!portAfter) {
    return {
      ok: false,
      message: 'olad reiniciou mas a porta Art-Net 6454 continua muda. Provável falta de '
        + 'interface de rede disponível — confira a conexão de rede do PC.',
    };
  }

  if (!ftdiUp) {
    return {
      ok: false,
      message: 'olad reiniciou e a porta 6454 abriu, mas o conversor USB (SL3000) não foi '
        + 'encontrado. Desconecte e reconecte o cabo USB do SL3000 e tente de novo.',
    };
  }

  return {
    ok: false,
    message: 'olad reiniciou mas não foi possível confirmar a ponte Art-Net completa. '
      + 'Rode "ola_dev_info" num terminal para inspecionar.',
  };
}

module.exports = { resetDmxBridge };
