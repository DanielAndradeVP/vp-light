/**
 * SetupBanner.jsx — Aviso de configuração pendente / Modo Configuração.
 * Fora desses dois estados não ocupa espaço nenhum na tela.
 */
import React, { useEffect, useState } from 'react';
import { theme } from '../theme.js';

export const SETUP_BANNER_HEIGHT = 34;

export function useSetupState() {
  const [state, setState] = useState(null);
  useEffect(() => {
    let alive = true;
    window.vp.getSetup?.().then(next => { if (alive) setState(next); });
    const off = window.vp.onSetupChanged?.(next => { if (alive) setState(next); });
    return () => { alive = false; off?.(); };
  }, []);
  return state;
}

export async function toggleConfigMode(state) {
  const enable = !state?.configMode;
  const inUse = state?.status === 'concluido';
  if (enable && inUse && !window.confirm(
    'O Modo Configuração permite que o assistente teste canais e altere aparelhos. '
    + 'Os testes apagam as luzes. Não ligue durante um culto ou evento. Continuar?',
  )) return;
  await window.vp.setConfigMode(enable);
}

function BannerButton({ children, onClick }) {
  return (
    <button onClick={onClick} style={{ ...theme.components.button, minHeight: 24, padding: '2px 10px', cursor: 'pointer' }}>
      {children}
    </button>
  );
}

export default function SetupBanner({ state }) {
  const pending = state.status !== 'concluido';
  const message = state.configMode
    ? 'Modo Configuração ligado: o assistente pode testar canais e alterar aparelhos.'
    : 'Configuração pendente: a saída para as luzes está desligada. Peça ao assistente: "configure meu sistema de luz".';
  return (
    <div style={{
      height: SETUP_BANNER_HEIGHT, display: 'flex', alignItems: 'center', gap: theme.spacing.md,
      padding: `0 ${theme.spacing.lg}px`, fontFamily: theme.typography.fontFamily, fontSize: 12, fontWeight: 700,
      background: state.configMode ? theme.colors.scriptRunning : theme.colors.selection,
      color: state.configMode ? theme.colors.bgDarker : theme.colors.text,
      whiteSpace: 'nowrap', overflow: 'hidden',
    }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{message}</span>
      <div style={{ flex: 1 }} />
      {pending && <BannerButton onClick={() => window.vp.openFolder('data')}>Abrir pasta de trabalho</BannerButton>}
      <BannerButton onClick={() => toggleConfigMode(state)}>
        {state.configMode ? 'Sair do Modo Configuração' : 'Ligar Modo Configuração'}
      </BannerButton>
    </div>
  );
}
