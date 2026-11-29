/**
 * EngineCanvas — React component that renders the procedural WebGL engine.
 * Handles:
 *  - WebGL context initialization and fallback
 *  - Responsive canvas resizing with DPR cap
 *  - Pointer-driven rotation (mouse + touch)
 *  - Continuous rotation (reduced when tab hidden or off-screen)
 *  - Reduced-motion support
 *  - Context loss and restoration
 *  - Full cleanup on unmount
 */

import { useEffect, useRef, useState } from 'react';
import { WebGLRenderer, MATERIALS, Mat4, Vec3, perspective, lookAt, identity } from './WebGLRenderer';
import { buildEngine } from './EngineGeometry';
import { WebGLFallback } from './WebGLFallback';

type RendererState = 'loading' | 'ready' | 'fallback';

export function EngineCanvas({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const rafRef = useRef<number | null>(null);
  const isVisibleRef = useRef(true);
  const rotRef = useRef({ x: -0.35, y: 0.55, auto: 0, autoSpeed: 0.15 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [state, setState] = useState<RendererState>('loading');

  // Reduced motion detection
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  // Visibility detection for off-screen pause
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          isVisibleRef.current = entry.isIntersecting;
        }
      },
      { threshold: 0.05 },
    );
    obs.observe(canvas);
    return () => obs.disconnect();
  }, []);

  // Tab visibility for frame reduction
  const [tabVisible, setTabVisible] = useState(true);
  useEffect(() => {
    const handler = () => setTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }, []);

  // Main WebGL setup
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer(canvas);
      rendererRef.current = renderer;
    } catch (e) {
      console.warn('[EngineCanvas] WebGL unavailable, falling back to SVG:', e);
      setState('fallback');
      return;
    }

    // Load geometry
    const mesh = buildEngine();
    renderer.loadGeometry(mesh);
    setState('ready');

    // Resize handler with DPR cap
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5); // Cap at 1.5 for performance
      const rect = canvas.parentElement!.getBoundingClientRect();
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      canvas.width = w;
      canvas.height = h;
      renderer.resize(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement!);

    // Render loop
    const camDist = 5.2;
    const lightDir: Vec3 = [0.45, 0.85, 0.55]; // key light from upper-right-front

    const render = () => {
      rafRef.current = requestAnimationFrame(render);
      if (renderer.getContextLost()) return;
      if (!isVisibleRef.current && !reducedMotion) return; // pause when off-screen

      const canvasEl = canvasRef.current!;
      const w = canvasEl.width;
      const h = canvasEl.height;
      const aspect = w / h;

      // Auto rotation: only when NOT reduced-motion and tab visible
      if (!reducedMotion && tabVisible) {
        rotRef.current.auto += 0.008;
      }

      // Camera: orbit around engine
      const rot = rotRef.current;
      const totalY = rot.y + rot.auto;
      const totalX = rot.x;

      // Eye position on sphere
      const eyeX = camDist * Math.sin(totalY) * Math.cos(totalX);
      const eyeY = camDist * Math.sin(totalX) * 0.6 + 0.5;
      const eyeZ = camDist * Math.cos(totalY) * Math.cos(totalX);
      const eye: Vec3 = [eyeX, eyeY, eyeZ];
      const center: Vec3 = [0, 0, 0];
      const up: Vec3 = [0, 1, 0];

      const proj = perspective(Math.PI / 5, aspect, 0.1, 50);
      const view = lookAt(eye, center, up);

      const model = identity() as Mat4;

      // Clear to dark automotive background
      renderer.clear([0.035, 0.035, 0.045]);

      // Render with graphite material
      renderer.render(proj, view, model, eye, lightDir, MATERIALS.graphite);
    };

    rafRef.current = requestAnimationFrame(render);

    // Pointer interaction
    let pointerActive = false;
    let startX = 0, startY = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (reducedMotion) return;
      pointerActive = true;
      startX = e.clientX;
      startY = e.clientY;
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!pointerActive || reducedMotion) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      rotRef.current.y += dx * 0.008;
      rotRef.current.x += dy * 0.005;
      // Clamp vertical rotation
      rotRef.current.x = Math.max(-0.9, Math.min(0.9, rotRef.current.x));
      startX = e.clientX;
      startY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      pointerActive = false;
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    // Keyboard accessibility: arrow keys to rotate
    const onKeyDown = (e: KeyboardEvent) => {
      if (reducedMotion) return;
      const step = 0.05;
      switch (e.key) {
        case 'ArrowLeft':
          rotRef.current.y -= step;
          e.preventDefault();
          break;
        case 'ArrowRight':
          rotRef.current.y += step;
          e.preventDefault();
          break;
        case 'ArrowUp':
          rotRef.current.x -= step;
          e.preventDefault();
          break;
        case 'ArrowDown':
          rotRef.current.x += step;
          e.preventDefault();
          break;
        case 'r':
        case 'R':
          // Reset orientation
          rotRef.current.x = -0.35;
          rotRef.current.y = 0.55;
          rotRef.current.auto = 0;
          break;
      }
    };
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Interactive 3D automotive engine. Use arrow keys to rotate, R to reset.');
    canvas.addEventListener('keydown', onKeyDown);

    // Cleanup
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('keydown', onKeyDown);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [reducedMotion, tabVisible]);

  if (state === 'fallback') {
    return (
      <div className={className} style={{ position: 'relative', width: '100%', height: '100%' }}>
        <WebGLFallback />
      </div>
    );
  }

  return (
    <div className={className} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <canvas
        ref={canvasRef}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          touchAction: 'none',
          outline: 'none',
        }}
        aria-hidden={state === 'ready' ? 'false' : 'true'}
      />
      {/* Loading indicator */}
      {state === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-[#dc2626]/30 border-t-[#dc2626] rounded-full animate-spin" />
        </div>
      )}
      {/* Interaction hint */}
      {state === 'ready' && !reducedMotion && (
        <div
          className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[10px] text-[#666] pointer-events-none select-none"
          aria-hidden="true"
        >
          Drag to rotate · R to reset
        </div>
      )}
    </div>
  );
}
