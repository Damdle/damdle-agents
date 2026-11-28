/**
 * Damdle World graphic elements (brief group J, design/patterns). Decorative only, with light
 * and dark versions picked by the system theme.
 */
function Themed({ name, className = "", width, height }: { name: string; className?: string; width: number; height: number }) {
  return (
    <picture>
      {/* Dark versions stay in public/brand/patterns for when dark mode returns. */}
      <img src={`/brand/patterns/${name}-light.svg`} alt="" aria-hidden width={width} height={height} className={className} />
    </picture>
  );
}

/** J5: the river line between homepage sections. */
export function WaveDivider({ className = "" }: { className?: string }) {
  return <Themed name="J5-river-wave-divider" width={1200} height={240} className={`pointer-events-none block h-8 w-full object-fill sm:h-10 ${className}`} />;
}

/** J7: Discover, Connect, Build as three pieces that lock together. */
export function BuildMotif({ className = "h-auto w-64" }: { className?: string }) {
  return <Themed name="J7-discover-connect-build-motif" width={392} height={104} className={className} />;
}

/** J4: a vegetation sprig for progress and success surfaces. */
export function Sprig({ className = "" }: { className?: string }) {
  return <Themed name="J4-vegetation-accent" width={512} height={512} className={`pointer-events-none ${className}`} />;
}
