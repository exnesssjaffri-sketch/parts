/**
 * WebGLFallback — Shown when WebGL is unavailable or context fails.
 * Preserves the Hero layout with the existing SVG artwork.
 */

export function WebGLFallback() {
  return (
    <div
      role="img"
      aria-label="Automotive engine illustration (static)"
      className="relative w-full h-full flex items-center justify-center"
    >
      <img
        src="/images/hero-engine.svg"
        alt="Automotive engine block — precision-machined performance parts"
        className="h-full w-auto object-contain opacity-60"
        loading="eager"
      />
      {/* Subtle gradient overlay to match Hero dark background */}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-[#0f0f10] via-transparent to-[#0f0f10]/40" />
    </div>
  );
}
