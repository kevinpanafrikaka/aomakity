import { useEffect, useRef, useState } from "react";

interface AnimatedStatProps {
  // ex: "300+", "4", "13", "1h" — on extrait la partie numérique, le reste (préfixe/suffixe)
  // est réaffiché tel quel une fois le compte terminé.
  value: string;
  durationMs?: number;
}

const DURATION_DEFAULT = 1200;

export default function AnimatedStat({ value, durationMs = DURATION_DEFAULT }: AnimatedStatProps) {
  const match = /^(\D*)(\d+)(\D*)$/.exec(value);
  const target = match ? Number(match[2]) : null;
  const prefix = match ? match[1] : "";
  const suffix = match ? match[3] : "";

  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(target === null ? value : 0);

  useEffect(() => {
    if (target === null) return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      setDisplay(target);
      return;
    }

    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();

        const startedAt = performance.now();
        const tick = (now: number) => {
          const progress = Math.min(1, (now - startedAt) / durationMs);
          const eased = 1 - (1 - progress) * (1 - progress); // ease-out
          setDisplay(Math.round(target * eased));
          if (progress < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [target, durationMs]);

  return (
    <span ref={ref}>
      {prefix}
      {display}
      {suffix}
    </span>
  );
}
