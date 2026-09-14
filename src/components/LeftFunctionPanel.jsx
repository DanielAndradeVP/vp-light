/**
 * LeftFunctionPanel.jsx — Painel lateral ESQUERDO: botões de função.
 *
 * Espelho estrutural do painel direito (recolhe/expande, mesma moldura), mas
 * proposital e deliberadamente MAGRO: é só o esqueleto pra pendurar botões de
 * função. Não tem faders, nem tabela de canais, nem descrição de aparelho.
 *
 * O painel é BURRO por escolha: ele não sabe o que um botão faz. Recebe os
 * grupos já definidos (src/functionButtons.js) e delega tudo via props —
 * `onActivate(button)`, `isActive(button)`, `isAvailable(button)`. Botão de
 * tipo novo (strobo, macro, preset) entra sem tocar neste arquivo.
 */
import React from 'react';
import theme, { getContrastTextColor } from '../theme.js';

// Abre com a mesma largura do painel direito (Main.jsx define o valor em
// PANEL_DEFAULT_WIDTH e passa via prop; este aqui é só o fallback do componente).
// O teto é o mesmo do painel direito para os dois crescerem igual; o piso é
// menor porque aqui só há botões curtos, e apertar o painel é uso legítimo.
export const LEFT_PANEL_DEFAULT_WIDTH = 320;
export const LEFT_PANEL_MIN_WIDTH = 104;
export const LEFT_PANEL_MAX_WIDTH = 640;
export const LEFT_PANEL_COLLAPSED_WIDTH = 32;

function LeftPanelToggleButton({ collapsed, onClick }) {
  // Espelhado em relação ao painel direito: divisória do lado oposto.
  const dividerX = collapsed ? 17.5 : 8.5;
  const stroke = theme.colors.border;
  const fill = theme.colors.buttonSurface;
  return (
    <button
      type="button"
      onClick={onClick}
      title={collapsed ? 'Expandir painel Funções' : 'Recolher painel Funções'}
      aria-expanded={!collapsed}
      aria-label={collapsed ? 'Expandir painel Funções' : 'Recolher painel Funções'}
      style={{
        width: 28,
        height: 22,
        padding: 0,
        margin: 0,
        background: theme.colors.panelDark,
        border: theme.borders.thin,
        borderRadius: theme.radius.none,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        outline: 'none',
        boxShadow: theme.elevation.none,
      }}
    >
      <svg width="24" height="18" viewBox="0 0 26 20" aria-hidden="true" style={{ display: 'block' }}>
        <rect x="0.75" y="0.75" width="24.5" height="18.5" rx="0" ry="0" fill={fill} stroke={stroke} strokeWidth="1.25" />
        <line x1={dividerX} y1="4" x2={dividerX} y2="16" stroke={stroke} strokeWidth="1.25" />
      </svg>
    </button>
  );
}

function FunctionButton({ button, active, available, onActivate }) {
  const accent = button.color || theme.colors.buttonSurface;
  const background = active ? accent : theme.colors.buttonSurface;
  const color = active ? getContrastTextColor(accent) : theme.colors.text;
  const disabledHint = available ? '' : '\n\n⚠ Indisponível: não encontrado na biblioteca de scripts do show.';

  return (
    <button
      type="button"
      onClick={() => onActivate(button)}
      disabled={!available}
      title={`${button.label}${button.shortcut ? ` (tecla ${button.shortcut})` : ''}\n${button.hint || ''}${disabledHint}`}
      aria-pressed={active}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.xs,
        width: '100%',
        minHeight: 30,
        padding: '4px 6px',
        background,
        color: available ? color : theme.colors.textDisabled,
        border: active ? theme.borders.strong : theme.borders.soft,
        borderRadius: theme.radius.none,
        fontFamily: theme.typography.fontFamily,
        fontSize: theme.typography.button.fontSize,
        fontWeight: theme.typography.button.fontWeight,
        cursor: available ? 'pointer' : 'not-allowed',
        textAlign: 'left',
        outline: 'none',
        boxShadow: theme.elevation.none,
      }}
    >
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{button.label}</span>
      {button.shortcut && (
        <span style={{
          flexShrink: 0,
          minWidth: 15,
          textAlign: 'center',
          fontSize: theme.typography.tooltip.fontSize,
          fontWeight: 700,
          padding: '1px 3px',
          border: `1px solid ${active ? color : theme.colors.borderSoft}`,
          color: available ? color : theme.colors.textDisabled,
          opacity: 0.85,
        }}>
          {button.shortcut}
        </span>
      )}
    </button>
  );
}

export default function LeftFunctionPanel({
  groups = [],
  collapsed = false,
  onToggleCollapsed,
  width = LEFT_PANEL_DEFAULT_WIDTH,
  resizing = false,
  onResizeStart,
  isActive = () => false,
  isAvailable = () => true,
  onActivate = () => {},
}) {
  if (collapsed) {
    return (
      <div style={{
        width: LEFT_PANEL_COLLAPSED_WIDTH,
        minWidth: LEFT_PANEL_COLLAPSED_WIDTH,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        paddingTop: theme.spacing.sm,
        background: theme.colors.panelDark,
        borderRight: `1px solid ${theme.colors.borderSoft}`,
      }}>
        <LeftPanelToggleButton collapsed onClick={onToggleCollapsed} />
      </div>
    );
  }

  return (
    <div style={{
      width,
      minWidth: LEFT_PANEL_MIN_WIDTH,
      maxWidth: LEFT_PANEL_MAX_WIDTH,
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      background: theme.colors.panel,
      color: theme.colors.text,
      borderRight: `1px solid ${theme.colors.border}`,
      overflow: 'hidden',
      fontFamily: theme.typography.fontFamily,
    }}>
      {/* Alça de redimensionamento — borda direita (espelho da alça do painel
          direito, que fica na borda esquerda dele). */}
      <div
        onPointerDown={onResizeStart}
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          right: 0,
          width: 7,
          zIndex: 5,
          cursor: 'col-resize',
          background: resizing ? 'rgba(183,222,222,.18)' : 'transparent',
          borderRight: resizing ? `1px solid ${theme.colors.borderStrong}` : '1px solid transparent',
        }}
      />
      {/* Cabeçalho no mesmo formato do painel direito: botão de recolher, título
          centralizado e espaçador. O espaçador da direita também mantém o título
          longe da alça de arraste. */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: theme.spacing.sm,
        height: 28,
        minHeight: 28,
        padding: '0 6px',
        fontSize: theme.typography.label.fontSize,
        color: theme.colors.textSecondary,
        background: theme.colors.panelDark,
        borderBottom: `1px solid ${theme.colors.borderSoft}`,
      }}>
        <LeftPanelToggleButton collapsed={false} onClick={onToggleCollapsed} />
        <span style={{ flex: 1, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Funções</span>
        <span style={{ width: 7, flexShrink: 0 }} aria-hidden="true" />
      </div>

      {/* padding-right maior que a alça (7px) pra ela nunca cobrir os botões. */}
      <div style={{ flex: 1, overflowY: 'auto', padding: `${theme.spacing.sm}px 9px ${theme.spacing.sm}px ${theme.spacing.sm}px`, display: 'flex', flexDirection: 'column', gap: theme.spacing.xl }}>
        {groups.length === 0 && (
          <div style={{ fontSize: theme.typography.label.fontSize, color: theme.colors.textMuted }}>
            Nenhuma função cadastrada.
          </div>
        )}
        {groups.map((group, index) => {
          const startsSection = group.section && group.section !== groups[index - 1]?.section;
          const sectionColor = group.section === 'Efeitos Movings'
            ? theme.colors.scriptRunning
            : group.section === 'Efeitos Ribaltas'
              ? theme.colors.accent
              : theme.colors.textSecondary;
          return (
          <React.Fragment key={group.id}>
            {startsSection && (
              <div style={{
                marginTop: index === 0 ? 0 : theme.spacing.xs,
                padding: '5px 6px',
                color: sectionColor,
                background: theme.colors.panelDark,
                fontSize: theme.typography.functionSection.fontSize,
                fontWeight: theme.typography.functionSection.fontWeight,
                letterSpacing: '0.6px',
                textTransform: 'uppercase',
                borderLeft: `3px solid ${sectionColor}`,
                borderBottom: `1px solid ${sectionColor}`,
              }}>
                {group.section}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: theme.spacing.xs }}>
            <div
              title={group.subtitle || ''}
              style={{
                fontSize: theme.typography.tooltip.fontSize,
                fontWeight: 700,
                letterSpacing: '0.5px',
                textTransform: 'uppercase',
                color: theme.colors.textMuted,
                borderBottom: `1px solid ${theme.colors.borderSoft}`,
                paddingBottom: 2,
              }}
            >
              {group.title}
            </div>
            {(group.buttons || []).map(button => (
              <FunctionButton
                key={button.id}
                button={button}
                active={isActive(button)}
                available={isAvailable(button)}
                onActivate={onActivate}
              />
            ))}
            </div>
          </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
