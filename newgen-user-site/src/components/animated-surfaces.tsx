import { lazy, Suspense, useEffect, useState } from "react";

const AuroraBeam = lazy(() => import("./react-bits/aurora-beam"));
const CircuitFlash = lazy(() => import("./react-bits/circuit-flash"));
const DottedWaves = lazy(() => import("./react-bits/dotted-waves"));
const PerspectiveGrid = lazy(() => import("./react-bits/perspective-grid"));

type SurfaceKind = "aurora" | "circuit" | "dots" | "grid";

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function AnimatedSurface({ kind, className = "" }: { kind: SurfaceKind; className?: string }) {
  const reduced = useReducedMotion();
  return (
    <div className={`animated-surface animated-surface--${kind} ${className}`} aria-hidden="true">
      <Suspense fallback={null}>
        {kind === "aurora" && <AuroraBeam speed={0.25} sheets={5} color="#00CCEC" midColor="#FFAE18" deepColor="#172638" backgroundColor="transparent" opacity={0.5} cursorInteraction={!reduced} paused={reduced} dpr={1.25} />}
        {kind === "circuit" && <CircuitFlash colors={["#00CCEC", "#FFAE18"]} backgroundColor="#080D18" cellSize={42} coverage={0.44} brightness={0.7} signals={7} labels={5} rays={3} glow={0.55} grain={0.06} speed={0.35} interactive={!reduced} paused={reduced} />}
        {kind === "dots" && <DottedWaves colors={["#00CCEC", "#879AB7"]} backgroundColor="#0B1420" pattern="wave" spacing={28} size={1.5} speed={0.28} depth={0.7} glow={0.55} opacity={0.62} interactive={!reduced} paused={reduced} quality={0.72} />}
        {kind === "grid" && <PerspectiveGrid height="100%" speed={0.2} color="#00CCEC" gridScale={1.4} lineThickness={0.7} opacity={0.38} perspective={56} gridLength={18} curve={0.22} bottomFade="#080D18" autoPlay={!reduced} />}
      </Suspense>
    </div>
  );
}
