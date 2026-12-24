/**
 * fixtureSelect.js — Seleção de aparelhos pelo que eles SÃO (tipo, grupo, lado),
 * nunca por ID. É o que torna um script válido em qualquer rig.
 */

const norm = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

// Atalhos aceitos em query.type, além do fixtureType exato.
const TYPE_GROUPS = {
  moving: ['moving_head_beam', 'moving_head', 'moving_head_wash', 'moving_head_spot'],
  par: ['par_led'],
  brut: ['mini_brut'],
  fita: ['fita_led'],
};

function asList(value) {
  if (value === undefined || value === null) return null;
  return (Array.isArray(value) ? value : [value]).map(norm);
}

const fixtureType = (f) => norm(f.fixtureType || f.type);
const posX = (f) => Number(f.posX) || 0;

function matchesType(fixture, types) {
  const own = fixtureType(fixture);
  return types.some(t => own === t || (TYPE_GROUPS[t] || []).includes(own));
}

function hasAllChannels(fixture, aliases) {
  const own = (fixture.channels || []).map(norm);
  return aliases.every(a => own.includes(a));
}

/** Ordem de palco: esquerda → direita, depois profundidade, depois endereço. */
function stageOrder(a, b) {
  return posX(a) - posX(b)
    || (Number(a.posY) || 0) - (Number(b.posY) || 0)
    || (Number(a.startChannel) || 0) - (Number(b.startChannel) || 0);
}

/**
 * @param {Array} fixtures  aparelhos do show
 * @param {object} [query]  { type, group, tag, channel, side: 'left'|'right'|'center' }
 * @returns {Array} aparelhos habilitados, na ordem de palco
 */
function selectFixtures(fixtures, query = {}) {
  const q = typeof query === 'string' ? { type: query } : (query || {});
  const types = asList(q.type);
  const groups = asList(q.group);
  const tags = asList(q.tag);
  const channels = asList(q.channel);

  let list = (fixtures || []).filter(f => f && f.enabled !== false
    && (!types || matchesType(f, types))
    && (!groups || groups.includes(norm(f.group)))
    && (!tags || (f.tags || []).some(t => tags.includes(norm(t))))
    && (!channels || hasAllChannels(f, channels)));
  list = [...list].sort(stageOrder);

  const side = norm(q.side);
  if (side && list.length) {
    // O meio é o do próprio conjunto selecionado, não uma coordenada fixa.
    const middle = (posX(list[0]) + posX(list[list.length - 1])) / 2;
    if (side === 'left') list = list.filter(f => posX(f) < middle);
    else if (side === 'right') list = list.filter(f => posX(f) > middle);
    else if (side === 'center') {
      const nearest = Math.min(...list.map(f => Math.abs(posX(f) - middle)));
      list = list.filter(f => Math.abs(posX(f) - middle) === nearest);
    }
  }
  return list;
}

/** Retrato somente-leitura de um aparelho para scripts e agentes. */
function describeFixture(fixture) {
  if (!fixture) return null;
  return {
    id: fixture.id,
    name: fixture.name,
    type: fixtureType(fixture),
    group: fixture.group || '',
    tags: [...(fixture.tags || [])],
    x: posX(fixture),
    y: Number(fixture.posY) || 0,
    channels: (fixture.channels || []).map(norm),
    colors: Object.keys(fixture.adapters?.color || {}),
  };
}

module.exports = { selectFixtures, describeFixture, TYPE_GROUPS };
