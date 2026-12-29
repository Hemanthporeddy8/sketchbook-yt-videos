import { useMemo } from "react";
import { locoPose } from "../sandbox/locomotion";

const angleOf = (v: [number, number, number]) => (Math.abs(v[2]) > Math.abs(v[0]) ? v[2] : v[0]);

/** A crisp cel-shaded mini figure that previews a stance/gesture combo. */
export default function MiniFigure({ stance, gesture, idle }: { stance: string; gesture: string; idle: boolean }) {
  const angles = useMemo(() => {
    const pose = locoPose({
      speed: 0,
      grounded: true,
      vy: 0,
      gait: 0,
      t: idle ? 0 : 1.4,
      held: false,
      perf: idle ? null : { stance, gesture },
      talking: false,
    });
    const out: Record<string, number> = {};
    for (const k of Object.keys(pose.rot)) out[k] = angleOf(pose.rot[k]);
    return out;
  }, [stance, gesture, idle]);

  const A = (k: string) => `rotate(${(angles[k] ?? 0) * 57.3})`;
  return (
    <svg viewBox="-90 -155 180 180" className="h-14 w-11 shrink-0 rounded bg-black/40">
      <g transform="translate(0 -6)">
        <g transform={`translate(-16 0) ${A("lUpperLeg")}`}>
          <path d="M -7 0 L 7 0 L 6 50 L -6 50 Z" fill="#334155" stroke="#0f172a" strokeWidth={2} />
          <g transform={`translate(0 50) ${A("lLowerLeg")}`}>
            <path d="M -6 0 L 6 0 L 5 46 L -5 46 Z" fill="#334155" stroke="#0f172a" strokeWidth={2} />
            <path d="M -6 45 L 12 45 L 12 52 L -6 52 Z" fill="#111827" />
          </g>
        </g>
        <g transform={`translate(16 0) ${A("rUpperLeg")}`}>
          <path d="M -7 0 L 7 0 L 6 50 L -6 50 Z" fill="#475569" stroke="#0f172a" strokeWidth={2} />
          <g transform={`translate(0 50) ${A("rLowerLeg")}`}>
            <path d="M -6 0 L 6 0 L 5 46 L -5 46 Z" fill="#475569" stroke="#0f172a" strokeWidth={2} />
            <path d="M -6 45 L 12 45 L 12 52 L -6 52 Z" fill="#111827" />
          </g>
        </g>
      </g>
      <g transform={`translate(0 -6) ${A("spine")}`}>
        <g transform={`translate(-38 -84) ${A("lUpperArm")}`}>
          <path d="M -6 0 L 6 0 L 5 38 L -5 38 Z" fill="#c26308" stroke="#0f172a" strokeWidth={2} />
          <g transform={`translate(0 38) ${A("lLowerArm")}`}>
            <path d="M -5 0 L 5 0 L 4 36 L -4 36 Z" fill="#f1c27d" stroke="#0f172a" strokeWidth={2} />
            <circle cx={0} cy={38} r={5.5} fill="#f1c27d" stroke="#0f172a" strokeWidth={1.8} />
          </g>
        </g>
        <path d="M -30 -88 C -30 -96 30 -96 30 -88 L 24 0 C 24 6 -24 6 -24 0 Z" fill="#e87d0d" stroke="#0f172a" strokeWidth={2.2} />
        <rect x={-7} y={-102} width={14} height={14} fill="#d4a360" stroke="#0f172a" strokeWidth={1.8} />
        <g transform={`translate(38 -84) ${A("rUpperArm")}`}>
          <path d="M -6 0 L 6 0 L 5 38 L -5 38 Z" fill="#e87d0d" stroke="#0f172a" strokeWidth={2} />
          <g transform={`translate(0 38) ${A("rLowerArm")}`}>
            <path d="M -5 0 L 5 0 L 4 36 L -4 36 Z" fill="#f1c27d" stroke="#0f172a" strokeWidth={2} />
            <circle cx={0} cy={38} r={5.5} fill="#f1c27d" stroke="#0f172a" strokeWidth={1.8} />
          </g>
        </g>
        <g transform={`translate(0 -106) ${A("head")}`}>
          <circle cx={0} cy={0} r={28} fill="#f1c27d" stroke="#0f172a" strokeWidth={2.2} />
          <ellipse cx={-9} cy={-4} rx={5.5} ry={6.5} fill="#ffffff" stroke="#0f172a" strokeWidth={1.6} />
          <ellipse cx={9} cy={-4} rx={5.5} ry={6.5} fill="#ffffff" stroke="#0f172a" strokeWidth={1.6} />
          <circle cx={-9} cy={-4} r={2.6} fill="#111827" />
          <circle cx={9} cy={-4} r={2.6} fill="#111827" />
          <path d="M -8 10 Q 0 14 8 10" fill="none" stroke="#111827" strokeWidth={2.4} strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}
