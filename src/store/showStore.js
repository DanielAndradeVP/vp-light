/**
 * showStore.js — Estado global do show no renderer
 */
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { EMPTY_SCRIPT_LIBRARY_SNAPSHOT } from './scriptPagesSelectors.js';

const ShowContext = createContext(null);
const FIXTURE_GRID_SIZE = 40;

function snapFixtureGridValue(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round(number / FIXTURE_GRID_SIZE) * FIXTURE_GRID_SIZE;
}

function normalizeFixturePositionData(data) {
  if (!data || typeof data !== 'object') return {};
  const next = { ...data };
  if ('posX' in next) next.posX = snapFixtureGridValue(next.posX);
  if ('posY' in next) next.posY = snapFixtureGridValue(next.posY);
  return next;
}

function normalizeShowFixturePositions(showData) {
  if (!showData || !Array.isArray(showData.fixtures)) return showData;
  return {
    ...showData,
    fixtures: showData.fixtures.map(fixture => ({
      ...fixture,
      posX: snapFixtureGridValue(fixture?.posX),
      posY: snapFixtureGridValue(fixture?.posY),
    })),
  };
}

function isFixtureEnabled(fixture) {
  return fixture?.enabled !== false;
}

function getFixtureDmxChannels(fixture) {
  if (!fixture) return [];
  const startChannel = Number(fixture.startChannel) || 1;
  const channelCount = Number(fixture.channelCount ?? (fixture.channels || []).length) || 0;
  return Array.from({ length: channelCount }, (_, i) => startChannel + i);
}

function getDisabledFixtureChannelSet(fixtures) {
  // Um canal só é bloqueado se nenhum fixture HABILITADO o cobre.
  // Se dois fixtures dividem o mesmo canal e um está desabilitado mas o outro não,
  // o canal permanece funcional.
  const enabledChannels = new Set();
  (fixtures || []).forEach(fixture => {
    if (isFixtureEnabled(fixture)) {
      getFixtureDmxChannels(fixture).forEach(ch => enabledChannels.add(ch));
    }
  });
  const disabledChannels = new Set();
  (fixtures || []).forEach(fixture => {
    if (!isFixtureEnabled(fixture)) {
      getFixtureDmxChannels(fixture).forEach(ch => {
        if (!enabledChannels.has(ch)) disabledChannels.add(ch);
      });
    }
  });
  return disabledChannels;
}

function filterDisabledFixtureChannels(channelMap, disabledChannels) {
  const filtered = {};
  Object.entries(channelMap || {}).forEach(([channel, value]) => {
    if (!disabledChannels.has(Number(channel))) filtered[channel] = value;
  });
  return filtered;
}

export function normalizePageId(pageId) {
  const number = Math.max(1, Number.parseInt(pageId, 10) || 1);
  return String(number);
}

export function sceneRefId(pageId, sceneKey) {
  return `${normalizePageId(pageId)}:${String(sceneKey || '').toUpperCase()}`;
}

export function parseSceneRef(value, fallbackPageId = '1') {
  if (value && typeof value === 'object') {
    return {
      pageId: normalizePageId(value.pageId ?? fallbackPageId),
      sceneKey: String(value.sceneKey ?? value.key ?? '').toUpperCase(),
    };
  }
  const raw = String(value || '');
  const separator = raw.indexOf(':');
  if (separator !== -1) {
    return {
      pageId: normalizePageId(raw.slice(0, separator)),
      sceneKey: raw.slice(separator + 1).toUpperCase(),
    };
  }
  return { pageId: normalizePageId(fallbackPageId), sceneKey: raw.toUpperCase() };
}

export function activeSceneMatches(value, pageId, sceneKey) {
  const ref = parseSceneRef(value, pageId);
  return ref.pageId === normalizePageId(pageId) && ref.sceneKey === String(sceneKey || '').toUpperCase();
}

function createDefaultPages() {
  const pages = {};
  for (let page = 1; page <= 10; page += 1) {
    pages[String(page)] = { name: `Pagina ${page}`, scenes: {} };
  }
  return pages;
}

function normalizeShowPages(showData) {
  const pages = { ...createDefaultPages(), ...(showData?.pages || {}) };
  for (const [pageId, pageData] of Object.entries(pages)) {
    pages[pageId] = {
      name: pageData?.name || `Pagina ${pageId}`,
      scenes: pageData?.scenes || {},
    };
  }
  return { ...showData, pages };
}

const DEFAULT_SHOW = {
  version: '1.0',
  fixtures: [],
  pages: createDefaultPages(),
};

const DEFAULT_STARTUP_PAGE_ID = '1';
const DEFAULT_STARTUP_SCENE_KEY = 'A';

function getDefaultStartupActiveScenes(showData) {
  const scene = showData?.pages?.[DEFAULT_STARTUP_PAGE_ID]?.scenes?.[DEFAULT_STARTUP_SCENE_KEY];
  if (!scene?.channels || Object.keys(scene.channels).length === 0) return [];
  return [sceneRefId(DEFAULT_STARTUP_PAGE_ID, DEFAULT_STARTUP_SCENE_KEY)];
}

export function ShowProvider({ children }) {
  const [show, setShow] = useState(DEFAULT_SHOW);
  const [currentPage, setCurrentPage] = useState('1');
  const [activeScenes, setActiveScenes] = useState([]);
  const [selectedFixtureId, setSelectedFixtureId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scriptLibrarySnapshot, setScriptLibrarySnapshot] = useState(EMPTY_SCRIPT_LIBRARY_SNAPSHOT);
  const [activeScriptPageId, setActiveScriptPageId] = useState(null);

  const refreshScriptLibrarySnapshot = useCallback(async () => {
    const res = await window.vp.scriptLibraryList?.();
    if (!res?.ok) return res;
    setScriptLibrarySnapshot({
      registered: res.registered || [],
      unregisteredFiles: res.unregisteredFiles || [],
      pages: res.pages || [],
    });
    return res;
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const result = await window.vp.getShow();
        if (result?.show) {
          const loadedShow = normalizeShowFixturePositions(normalizeShowPages(result.show));
          setShow(loadedShow);
          setCurrentPage(DEFAULT_STARTUP_PAGE_ID);
          setActiveScenes(getDefaultStartupActiveScenes(loadedShow));
        }
      } catch (e) {
        console.error('[showStore] init:', e);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  // O assistente alterou o show no processo principal: a tela adota a versão nova,
  // senão o próximo "salvar" desfaria a mudança.
  // Se os aparelhos não mudaram, a cena no ar não é reaplicada (reaplicar apaga
  // ajustes manuais e desfaria um blackout intencional).
  const keepOutputRef = useRef(null);
  useEffect(() => window.vp.onShowChanged?.((data, change) => {
    if (!data) return;
    const next = normalizeShowFixturePositions(normalizeShowPages(data));
    if (!change?.fixtures) keepOutputRef.current = next;
    setShow(next);
  }), []);

  useEffect(() => {
    let alive = true;
    window.vp.scriptLibraryList?.().then(res => {
      if (!alive || !res?.ok) return;
      setScriptLibrarySnapshot({
        registered: res.registered || [],
        unregisteredFiles: res.unregisteredFiles || [],
        pages: res.pages || [],
      });
    });
    const off = window.vp.onScriptLibraryChanged?.((snapshot) => {
      if (!alive) return;
      setScriptLibrarySnapshot({
        registered: snapshot?.registered || [],
        unregisteredFiles: snapshot?.unregisteredFiles || [],
        pages: snapshot?.pages || [],
      });
    });
    return () => { alive = false; off?.(); };
  }, []);

  useEffect(() => {
    if (activeScriptPageId) return;
    const scriptPages = scriptLibrarySnapshot.pages;
    if (scriptPages.length > 0) setActiveScriptPageId(scriptPages[0].id);
  }, [scriptLibrarySnapshot.pages, activeScriptPageId]);

  const saveShow = useCallback(async (data) => {
    const target = normalizeShowFixturePositions(normalizeShowPages(data || show));
    return await window.vp.saveShow(target);
  }, [show]);

  const loadShow = useCallback(async () => {
    const result = await window.vp.loadShow();
    if (result.ok) {
      const loadedShow = normalizeShowFixturePositions(normalizeShowPages(result.show));
      setShow(loadedShow);
      setCurrentPage(DEFAULT_STARTUP_PAGE_ID);
      setActiveScenes(getDefaultStartupActiveScenes(loadedShow));
      setActiveScriptPageId(null);
      await refreshScriptLibrarySnapshot();
    }
    return result;
  }, [refreshScriptLibrarySnapshot]);

  const addFixture = useCallback((fixture) => {
    // Aparelho novo é tratado pelo próprio cadastro (perfil deduzido dos canais),
    // nunca pelas regras por nome do rig original.
    setShow(prev => ({ ...prev, fixtures: [...prev.fixtures, { profileId: 'generic', ...fixture }] }));
  }, []);

  const updateFixture = useCallback((id, data) => {
    const normalizedData = normalizeFixturePositionData(data);
    setShow(prev => ({
      ...prev,
      fixtures: prev.fixtures.map(f => f.id === id ? { ...f, ...normalizedData } : f)
    }));
  }, []);

  const removeFixture = useCallback((id) => {
    setShow(prev => ({ ...prev, fixtures: prev.fixtures.filter(f => f.id !== id) }));
    setSelectedFixtureId(null);
  }, []);

  const duplicateFixture = useCallback((id) => {
    setShow(prev => {
      const original = prev.fixtures.find(f => f.id === id);
      if (!original) return prev;
      const nextStart = prev.fixtures.reduce((max, f) => {
        const end = (f.startChannel || 1) + (f.channelCount || 1);
        return end > max ? end : max;
      }, 1);
      const copy = {
        ...original,
        id: `fixture_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: original.name + ' (cópia)',
        startChannel: nextStart,
      };
      return { ...prev, fixtures: [...prev.fixtures, copy] };
    });
  }, []);

  const activateScene = useCallback((sceneKey) => {
    const pageId = normalizePageId(currentPage);
    const page = show?.pages?.[pageId];
    const scene = page?.scenes?.[sceneKey];
    if (!scene) return;
    const activeRef = sceneRefId(pageId, sceneKey);
    setActiveScenes(prev => (prev.length === 1 && prev[0] === activeRef) ? prev : [activeRef]);
  }, [show, currentPage]);

  // Cena normal: sempre uma ativa. Clicar na cena atual nao desliga;
  // clicar em outra troca a cena ativa sem tocar na logica de scripts/page-scripts.
  const toggleScene = useCallback((sceneKey) => {
    const pageId = normalizePageId(currentPage);
    const page = show?.pages?.[pageId];
    const scene = page?.scenes?.[sceneKey];
    if (!scene?.channels || Object.keys(scene.channels).length === 0) return;
    const activeRef = sceneRefId(pageId, sceneKey);

    setActiveScenes(prev => {
      if (prev.some(item => item === activeRef || activeSceneMatches(item, pageId, sceneKey))) {
        if (prev.length === 1) return prev;
      }
      return [activeRef];
    });
  }, [show, currentPage]);

  const blackout = useCallback(async () => {
    await window.vp.blackout();
    await refreshScriptLibrarySnapshot();
    // NÃO zera activeScenes: blackout é um corte temporário de saída DMX, não uma
    // desativação de cena. Zerar aqui apagava a memória de qual cena estava ativa
    // e quebrava a restauração ao sair do blackout (achado crítico, 2026-07-25).
  }, [refreshScriptLibrarySnapshot]);

  // Força o SceneDmxSync (único ponto de restoreState, montado sempre — ver abaixo)
  // a reaplicar as cenas atualmente ativas. Usa uma nova referência de array com o
  // mesmo conteúdo só pra disparar o efeito; não muda qual cena está ativa.
  // É o jeito certo de "sair do blackout" em qualquer tela (Main ou Painel de
  // Operação), sem duplicar a lógica de restauração em cada uma.
  const restoreActiveScenes = useCallback(() => {
    setActiveScenes(prev => [...prev]);
  }, []);

  const updateScene = useCallback(async (pageId, sceneKey, sceneData) => {
    const normalizedPageId = normalizePageId(pageId);
    const shouldDelete = !sceneData.name
      && !sceneData.color
      && Object.keys(sceneData.channels || {}).length === 0
      && Object.keys(sceneData.customFunctions || {}).length === 0;
    setShow(prev => {
      const next = JSON.parse(JSON.stringify(prev));
      if (!next.pages[normalizedPageId]) next.pages[normalizedPageId] = { name: `Pagina ${normalizedPageId}`, scenes: {} };
      if (shouldDelete) {
        delete next.pages[normalizedPageId].scenes[sceneKey];
      } else {
        next.pages[normalizedPageId].scenes[sceneKey] = sceneData;
      }
      return next;
    });
    if (shouldDelete) {
      setActiveScenes(prev => prev.filter(item => !activeSceneMatches(item, normalizedPageId, sceneKey)));
    }
    return window.vp.updateScene(normalizedPageId, sceneKey, sceneData);
  }, []);

  const toggleScriptAtActivePage = useCallback((slot) => {
    if (!activeScriptPageId) return Promise.resolve({ ok: false, error: 'Nenhuma página ativa' });
    return window.vp.toggleScriptAt(activeScriptPageId, slot);
  }, [activeScriptPageId]);

  const addScriptPage = useCallback((name) => window.vp.scriptPagesAdd(name), []);
  const renameScriptPage = useCallback((pageId, name) => window.vp.scriptPagesRename(pageId, name), []);
  const reorderScriptPages = useCallback((orderedIds) => window.vp.scriptPagesReorder(orderedIds), []);
  const removeScriptPage = useCallback((pageId) => window.vp.scriptPagesRemove(pageId), []);
  const associateScript = useCallback((scriptId, pageId, slot) => window.vp.scriptLibraryAssociate(scriptId, pageId, slot), []);
  const moveScript = useCallback((scriptId, pageId, slot) => window.vp.scriptLibraryMove(scriptId, pageId, slot), []);
  const unassignScript = useCallback((scriptId) => window.vp.scriptLibraryUnassign(scriptId), []);

  const disabledFixtureChannels = useMemo(() => getDisabledFixtureChannelSet(show.fixtures), [show.fixtures]);
  const selectedFixture = show.fixtures.find(f => f.id === selectedFixtureId && isFixtureEnabled(f)) || null;
  const pages = show.pages || {};
  const currentPageData = pages[normalizePageId(currentPage)] || { name: '', scenes: {} };

  return (
    <ShowContext.Provider value={{
      show, loading,
      currentPage, setCurrentPage,
      activeScenes, setActiveScenes,
      selectedFixtureId, setSelectedFixtureId,
      selectedFixture,
      disabledFixtureChannels,
      pages, currentPageData,
      saveShow, loadShow,
      addFixture, updateFixture, removeFixture, duplicateFixture,
      activateScene, toggleScene, blackout, restoreActiveScenes,
      updateScene,
      setShow,
      scriptLibrarySnapshot, activeScriptPageId, setActiveScriptPageId,
      refreshScriptLibrarySnapshot,
      toggleScriptAtActivePage, addScriptPage, renameScriptPage, reorderScriptPages,
      removeScriptPage, associateScript, moveScript, unassignScript,
    }}>
      <SceneDmxSync
        keepOutputRef={keepOutputRef}
        activeScenes={activeScenes}
        show={show}
        currentPage={currentPage}
        disabledFixtureChannels={disabledFixtureChannels}
      />
      {children}
    </ShowContext.Provider>
  );
}

/** Único ponto de restoreState para cenas ativas (Main, PainelOperacao, troca de página). */
function SceneDmxSync({ activeScenes, show, currentPage, disabledFixtureChannels, keepOutputRef }) {
  useEffect(() => {
    if (keepOutputRef.current === show) {
      keepOutputRef.current = null;
      return undefined;
    }
    const merged = {};
    const scenesMap = {};

    activeScenes.forEach(activeRef => {
      const { pageId, sceneKey } = parseSceneRef(activeRef, currentPage);
      const scene = show?.pages?.[pageId]?.scenes?.[sceneKey];
      if (!scene?.channels) return;
      const channels = filterDisabledFixtureChannels(scene.channels, disabledFixtureChannels);
      Object.entries(channels).forEach(([ch, val]) => {
        merged[Number(ch)] = Number(val);
      });
      scenesMap[sceneRefId(pageId, sceneKey)] = { name: scene.name || sceneKey, channels };
    });

    let cancelled = false;
    (async () => {
      try {
        await window.vp.setActiveSceneChannels(merged);
        if (cancelled) return;
        await window.vp.setActiveScenes(scenesMap);
        if (cancelled) return;
        await window.vp.restoreState(merged);
      } catch (e) {
        console.error('[SceneDmxSync] falha ao aplicar cena:', e);
      }
    })();

    return () => { cancelled = true; };
  }, [activeScenes, show, currentPage, disabledFixtureChannels]);

  return null;
}

export function useShow() {
  const ctx = useContext(ShowContext);
  if (!ctx) throw new Error('useShow fora do ShowProvider');
  return ctx;
}
