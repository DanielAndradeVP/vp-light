import React, { useEffect, useRef, useState } from 'react';
import { createViewer3DScene } from '../viewer3d/scene.js';

/**
 * Viewer3D — tela da janela 3D.
 * Consome dmx-universe (fixtures) e viewer3d:active-scripts (rótulo acima da parede).
 * Com o Playground 3D armado, o main já manda o universo do preview no lugar do palco;
 * aqui só mostramos a faixa de aviso (preview:status).
 */
export default function Viewer3D() {
  const canvasRef = useRef(null);
  const universeRef = useRef(new Array(512).fill(0));
  const [preview, setPreview] = useState({ armed: false, label: null, lastError: null });

  useEffect(() => {
    window.vp?.previewGetStatus?.().then((status) => { if (status) setPreview(status); }).catch(() => {});
    const unsubscribe = window.vp?.onPreviewStatus?.((status) => setPreview(status));
    return () => unsubscribe?.();
  }, []);

  // Enter também liga/desliga o Playground quando o foco está na janela 3D.
  const previewArmedRef = useRef(false);
  previewArmedRef.current = !!preview.armed;
  useEffect(() => {
    function handleKey(e) {
      if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      window.vp?.previewSetArmed?.(!previewArmedRef.current);
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const viewer = createViewer3DScene(canvas);
    viewer.dmxUniverseRef = universeRef;

    const handleResize = () => {
      viewer.handleResize(window.innerWidth, window.innerHeight);
    };

    handleResize();
    viewer.start();
    window.vp?.getShow?.().then((result) => viewer.setPatch(result?.show?.fixtures)).catch(() => {});
    const unsubscribeShow = window.vp?.onShowChanged?.((show) => viewer.setPatch(show?.fixtures));
    window.addEventListener('resize', handleResize);

    const unsubscribeDmxUniverse = window.vp?.onDmxUniverse?.((channels) => {
      universeRef.current = channels;
    });

    const unsubscribeActiveScripts = window.vp?.onActiveScripts?.((names) => {
      viewer.setActiveScriptNames(names);
    });

    return () => {
      window.removeEventListener('resize', handleResize);
      unsubscribeDmxUniverse?.();
      unsubscribeActiveScripts?.();
      unsubscribeShow?.();
      viewer.dispose();
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        style={{ display: 'block', width: '100%', height: '100%' }}
      />
      {preview.armed && (
        <div
          style={{
            position: 'fixed', top: 0, left: 0, right: 0,
            padding: '8px 16px',
            background: 'rgba(124, 58, 237, 0.92)', color: '#fff',
            fontFamily: 'system-ui, sans-serif', fontSize: 15, fontWeight: 700,
            textAlign: 'center', letterSpacing: 0.5, pointerEvents: 'none', zIndex: 10,
          }}
        >
          PLAYGROUND 3D
          {preview.label ? ` · ${preview.label}` : ' '}
          {preview.lastError && (
            <div style={{ fontSize: 12, fontWeight: 500, marginTop: 2 }}>
              {preview.lastError.label}: {preview.lastError.message}
            </div>
          )}
        </div>
      )}
    </>
  );
}
