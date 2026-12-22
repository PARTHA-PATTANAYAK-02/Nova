import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

/**
 * Fast, lightweight, theme-matched top route-transition progress bar.
 * Dynamically uses `--grad-btn`, `--primary`, `--accent`, and `--glow-strong`.
 * Purely visual (`pointer-events-none`) — never intercepts clicks or routing.
 */
const RouteProgressBar = () => {
  const { pathname, state } = useLocation();
  const routeKey = `${pathname}|${state?.tab || ""}`;
  const [phase, setPhase] = useState("idle"); // "idle" | "active" | "done"
  const [progress, setProgress] = useState(0);
  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return undefined;
    }

    setPhase("active");
    setProgress(28);

    const t1 = setTimeout(() => setProgress(76), 40);
    const t2 = setTimeout(() => {
      setPhase("done");
      setProgress(100);
    }, 120);
    const t3 = setTimeout(() => {
      setPhase("idle");
      setProgress(0);
    }, 320);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [routeKey]);

  if (phase === "idle" && progress === 0) return null;

  return (
    <>
      <style>{`
        @keyframes nova-route-shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(220%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .nova-route-shimmer {
            animation: none !important;
          }
        }
      `}</style>

      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 h-[3px] z-[10900] pointer-events-none"
        style={{
          opacity: phase === "done" ? 0 : 1,
          transition:
            phase === "done"
              ? "opacity 160ms ease-out 40ms"
              : "opacity 60ms ease-out",
        }}
      >
        <div
          className="absolute inset-0"
          style={{
            background: "color-mix(in srgb, var(--primary) 12%, transparent)",
          }}
        />

        <div
          className="relative h-full rounded-r-full overflow-hidden"
          style={{
            width: `${progress}%`,
            background:
              "var(--grad-btn, linear-gradient(90deg, var(--primary), var(--accent, var(--primary))))",
            boxShadow:
              "0 0 12px var(--glow-strong, var(--primary)), 0 0 4px var(--primary)",
            transition: "width 120ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <div
            className="nova-route-shimmer absolute inset-y-0 left-0 w-1/2"
            style={{
              background:
                "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.7) 50%, transparent 100%)",
              animation: "nova-route-shimmer 0.6s ease-in-out infinite",
            }}
          />
        </div>

        <div
          className="absolute top-1/2 size-2 rounded-full pointer-events-none"
          style={{
            left: `calc(${progress}% - 4px)`,
            transform: "translateY(-50%)",
            background: "#ffffff",
            boxShadow:
              "0 0 10px 3px var(--primary), 0 0 20px 5px var(--glow-strong, var(--primary))",
            transition: "left 120ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </div>
    </>
  );
};

export default RouteProgressBar;
