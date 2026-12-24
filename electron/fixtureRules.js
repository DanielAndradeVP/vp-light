/**
 * fixtureRules.js — Regras de aparelho usadas pelo app, pela sandbox e pela CLI.
 *
 * Regras por NOME são legado do rig original e valem só para aparelhos sem
 * `profileId`. Aparelhos novos (profileId presente) são tratados pelo cadastro.
 */

function normalizeAlias(label) {
  return String(label ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .trim().toLowerCase();
}

function isFixtureEnabled(fixture) {
  return fixture?.enabled !== false;
}

function getFixtureType(fixture) {
  return normalizeAlias(fixture?.fixtureType || fixture?.type);
}

function findFixture(fixtures, idOrName) {
  const target = String(idOrName ?? '');
  const normalizedTarget = normalizeAlias(target);
  return (fixtures || []).find(f => f.id === target || normalizeAlias(f.name) === normalizedTarget) || null;
}

function isMovingHead(fixture) {
  const type = getFixtureType(fixture);
  if (type === 'moving_head_beam') return true;
  return Boolean(fixture?.profileId) && type.startsWith('moving_head');
}

function getFixtureAliasCandidates(fixture, target) {
  if (!isMovingHead(fixture)) return [target];
  const fallbacks = {
    dimmer: ['dimmer', 'fecho_lampada'],
    speed: ['speed', 'virtual_speed'],
    prism: ['prism', 'prism_1'],
    gobo: ['gobo', 'gobo_wheel'],
    strobo_dimmer: ['strobo_dimmer', 'strobo'],
  };
  return fallbacks[target] || [target];
}

/** Canal DMX real (1-based) de um alias dentro do aparelho, ou null. */
function getFixtureChannelByAlias(fixture, alias) {
  if (!fixture || !Array.isArray(fixture.channels)) return null;
  const aliases = getFixtureAliasCandidates(fixture, normalizeAlias(alias));
  const index = fixture.channels.findIndex(ch => aliases.includes(normalizeAlias(ch)));
  return index === -1 ? null : (Number(fixture.startChannel) || 1) + index;
}

const LEGACY_SPEED_MOVING = ['moving head beam 1', 'moving head beam 2'];
const LEGACY_MOTOR_RIBALTA = ['ribalta_1', 'ribalta_2'];

/**
 * Como o slider de velocidade de movimento atua neste aparelho.
 * @returns {{mode: 'virtual'|'dmx', channel: number|null}|null} null = não suportado
 */
function getSpeedTarget(fixture) {
  const type = getFixtureType(fixture);
  const name = normalizeAlias(fixture?.name);
  const channelOf = (alias) => getFixtureChannelByAlias(fixture, alias);

  if (!fixture?.profileId) {
    if (type === 'moving_head_beam' && LEGACY_SPEED_MOVING.includes(name)) {
      return { mode: 'virtual', channel: channelOf('virtual_speed') || channelOf('speed') };
    }
    if (type === 'ribalta' && LEGACY_MOTOR_RIBALTA.includes(name)) {
      return { mode: 'dmx', channel: channelOf('speed') };
    }
    return null;
  }

  const channels = (fixture.channels || []).map(normalizeAlias);
  if (!channels.includes('pan') && !channels.includes('tilt')) return null;
  if (channels.includes('virtual_speed')) return { mode: 'virtual', channel: channelOf('virtual_speed') };
  const channel = channelOf('speed') || channelOf('pan_tilt_speed');
  return channel ? { mode: 'dmx', channel } : null;
}

/** Ribalta com motor: precisa que o tilt seja o último canal aplicado. */
function isMotorizedRibalta(fixture) {
  if (getFixtureType(fixture) !== 'ribalta') return false;
  if (!fixture.profileId) return LEGACY_MOTOR_RIBALTA.includes(normalizeAlias(fixture.name));
  return (fixture.channels || []).map(normalizeAlias).includes('tilt');
}

/** Valor do canal `function` que mantém a ribalta em modo DMX manual, ou null. */
function getManualFunctionValue(fixture) {
  if (!fixture?.profileId) return 0;
  return Number.isFinite(fixture.manualFunctionValue) ? fixture.manualFunctionValue : null;
}

module.exports = {
  normalizeAlias,
  isFixtureEnabled,
  getFixtureType,
  findFixture,
  isMovingHead,
  getFixtureAliasCandidates,
  getFixtureChannelByAlias,
  getSpeedTarget,
  isMotorizedRibalta,
  getManualFunctionValue,
};
