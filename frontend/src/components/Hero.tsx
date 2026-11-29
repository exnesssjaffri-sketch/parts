import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EngineCanvas } from './webgl/EngineCanvas';

export function Hero() {
  const navigate = useNavigate();
  const heroRef = useRef<HTMLElement>(null);
  const [pointerPos, setPointerPos] = useState({ x: 0.5, y: 0.5 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (reducedMotion) return;
      const rect = heroRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      setPointerPos({ x, y });
    };
    window.addEventListener('mousemove', handleMove);
    return () => window.removeEventListener('mousemove', handleMove);
  }, [reducedMotion]);

  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), 100);
    return () => clearTimeout(timer);
  }, []);

  const parallaxX = reducedMotion ? 0 : (pointerPos.x - 0.5) * 60;
  const parallaxY = reducedMotion ? 0 : (pointerPos.y - 0.5) * 40;
  const floatOffset = reducedMotion ? 0 : Math.sin(Date.now() / 3000) * 15;

  return (
    <section
      ref={heroRef}
      className="relative w-full overflow-hidden bg-[#0f0f10]"
      onMouseMove={(e) => {
        if (!reducedMotion) {
          const rect = heroRef.current?.getBoundingClientRect();
          if (rect) {
            const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
            setPointerPos({ x, y });
          }
        }
      }}
    >
      {/* Deep background atmosphere */}
      <div className="absolute inset-0" style={{ transform: `translate(${parallaxX * 0.3}px, ${parallaxY * 0.3}px)` }}>
        <div className="absolute inset-0 bg-gradient-to-br from-[#141415] via-[#0f0f10] to-[#0a0a0a]" />
        <div className="absolute top-1/4 left-1/4 w-[600px] h-[600px] rounded-full bg-[#dc2626]/5 blur-[200px]" style={{ transform: `translate(${parallaxX * 0.5}px, ${parallaxY * 0.5}px)` }} />
        <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] rounded-full bg-[#1e3a8a]/5 blur-[200px]" style={{ transform: `translate(${parallaxX * -0.4}px, ${parallaxY * -0.4}px)` }} />
      </div>

      {/* Engine visual layer — enhanced with floating mechanical elements */}
      <div
        className="absolute inset-0 flex items-center justify-center"
        style={{ transform: `translate(${parallaxX}px, ${parallaxY}px)` }}
      >
        <div
          className="relative h-[70vh] max-h-[600px] w-full max-w-[700px] mx-auto"
          style={{
            transform: reducedMotion ? 'none' : `translateY(${floatOffset}px)`,
            transition: reducedMotion ? 'none' : 'transform 3s ease-in-out',
          }}
        >
          <EngineCanvas
            className="w-full h-full"
          />
        </div>
        {/* Floating mechanical accents */}
        {!reducedMotion && (
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-20 left-10 w-4 h-4 border border-[#dc2626]/30 rounded opacity-60" style={{ animation: 'float 6s ease-in-out infinite' }} />
            <div className="absolute top-32 right-16 w-2 h-2 bg-[#dc2626]/40 rounded-full opacity-50" style={{ animation: 'float 4s ease-in-out infinite 1s' }} />
            <div className="absolute bottom-20 left-20 w-3 h-3 border border-[#dc2626]/20 opacity-40" style={{ animation: 'float 7s ease-in-out infinite 2s' }} />
            <div className="absolute bottom-32 right-24 w-1 h-1 bg-[#dc2626]/30 rounded-full opacity-60" style={{ animation: 'float 5s ease-in-out infinite 0.5s' }} />
          </div>
        )}
      </div>

      {/* Gradient overlays for text legibility */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0f0f10] via-[#0f0f10]/40 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0f0f10]/90 via-transparent to-transparent" />

      {/* Content — animated entrance */}
      <div
        className="container relative z-10 flex min-h-[85vh] flex-col justify-end pb-20 pt-32 md:min-h-[90vh] md:pb-28"
        style={{
          opacity: isVisible ? 1 : 0,
          transform: isVisible ? 'translateY(0)' : 'translateY(40px)',
          transition: 'opacity 1s cubic-bezier(0.22, 1, 0.36, 1), transform 1s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Eyebrow — staggered */}
        <div
          className="mb-6 flex items-center gap-3"
          style={{
            opacity: isVisible ? 1 : 0,
            transform: isVisible ? 'translateY(0)' : 'translateY(20px)',
            transition: 'opacity 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.1s, transform 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.1s',
          }}
        >
          <span className="h-[2px] w-10 bg-[#dc2626]" style={{ transformOrigin: 'left', transform: isVisible ? 'scaleX(1)' : 'scaleX(0)', transition: 'transform 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.2s' }} />
          <span className="text-xs font-medium text-[#85858b]">
            Premium automotive parts — Pakistan
          </span>
        </div>

        {/* Headline — staggered */}
        <h1
          className="max-w-4xl text-5xl font-semibold uppercase leading-[0.95] tracking-tight text-[#ededed] sm:text-6xl md:text-7xl lg:text-8xl"
          style={{
            opacity: isVisible ? 1 : 0,
            transform: isVisible ? 'translateY(0)' : 'translateY(30px)',
            transition: 'opacity 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.2s, transform 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.2s',
          }}
        >
          Parts That
          <br />
          <span className="text-[#dc2626]">Keep You</span> Moving.
        </h1>

        {/* Subcopy — staggered */}
        <p
          className="mt-6 max-w-xl text-sm leading-relaxed text-[#a1a1a6] sm:text-base"
          style={{
            opacity: isVisible ? 1 : 0,
            transform: isVisible ? 'translateY(0)' : 'translateY(20px)',
            transition: 'opacity 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.3s, transform 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.3s',
          }}
        >
          Engine components, braking systems, filters, and fluids — sourced for
          performance and built for the road ahead.
        </p>

        {/* CTAs — staggered */}
        <div
          className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center"
          style={{
            opacity: isVisible ? 1 : 0,
            transform: isVisible ? 'translateY(0)' : 'translateY(30px)',
            transition: 'opacity 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.4s, transform 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.4s',
          }}
        >
          <button
            onClick={() => navigate('/products')}
            className="inline-flex items-center justify-center rounded-lg bg-[#ededed] px-8 py-4 text-xs font-medium text-[#171717] transition-colors hover:bg-[#f5f5f5] focus:outline-none focus:ring-2 focus:ring-[#dc2626] focus:ring-offset-2 focus:ring-offset-[#0f0f10]"
          >
            Shop parts
          </button>
          <button
            onClick={() => {
              document.getElementById('vehicle-finder')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex items-center justify-center rounded-lg border border-white/[0.08] bg-[#19191b] px-8 py-4 text-xs font-medium text-[#ededed] transition-colors hover:border-[#dc2626] hover:text-[#dc2626] focus:outline-none focus:ring-2 focus:ring-[#dc2626] focus:ring-offset-2 focus:ring-offset-[#0f0f10]"
          >
            Find parts for your vehicle
          </button>
        </div>

        {/* Bottom stat strip — staggered */}
        <div
          className="mt-16 hidden gap-12 border-t border-white/[0.06] pt-8 md:flex"
          style={{
            opacity: isVisible ? 1 : 0,
            transform: isVisible ? 'translateY(0)' : 'translateY(20px)',
            transition: 'opacity 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.5s, transform 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.5s',
          }}
        >
          <div>
            <p className="text-2xl font-medium tabular-nums text-[#ededed]">4</p>
            <p className="text-xs text-[#85858b]">Core systems</p>
          </div>
          <div>
            <p className="text-2xl font-medium tabular-nums text-[#ededed]">PKR</p>
            <p className="text-xs text-[#85858b]">Local pricing</p>
          </div>
          <div>
            <p className="text-2xl font-medium tabular-nums text-[#ededed]">COD</p>
            <p className="text-xs text-[#85858b]">Cash on delivery</p>
          </div>
        </div>

        {/* Scroll indicator */}
        <div
          className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-[#555]"
          style={{
            opacity: isVisible ? 0.6 : 0,
            transition: 'opacity 0.8s ease 1.2s',
            animation: reducedMotion ? 'none' : 'bounce 2s ease-in-out infinite 1.5s',
          }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M12 5v14M19 12l-7 7-7-7" />
          </svg>
          <span className="text-xs font-medium text-[#85858b]">Scroll</span>
        </div>
      </div>
    </section>
  );
}
