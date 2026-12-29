import { useEffect, useRef, type PointerEvent as RPointerEvent } from "react";
import type { Actor2D, Appearance, ArtStyle2D, Species } from "./types2d";
import { BONE_AT, HEAD_TOP, deg, type ActorFrame } from "./anim2d";
import { isAnimal, OBJECT_PALETTES } from "./gen2d";
import { ObjectArt } from "./art2d";

/*
 * 2D characters: broadcast-quality TV sitcom / graphic-novel / paper-cutout figures.
 * Every bone is a <g> whose transform is driven every frame by applyFigure(figRegistry, ...).
 */

export interface FigDom {
  species: Species;
  outer: SVGGElement | null;
  bones: Record<string, SVGGElement | null>;
  eyeL: SVGEllipseElement | null;
  eyeR: SVGEllipseElement | null;
  pupilL: SVGGElement | null;
  pupilR: SVGGElement | null;
  browL: SVGGElement | null;
  browR: SVGGElement | null;
  mouth: SVGPathElement | null;
  teeth: SVGPathElement | null;
  tongue: SVGPathElement | null;
  hitSpark: SVGGElement | null;
  bubble: SVGGElement | null;
  bubbleRect: SVGRectElement | null;
  bubbleText: SVGTextElement | null;
  bubbleLine: SVGLineElement | null;
  bubbleDot: SVGCircleElement | null;
}

const emptyDom = (s: Species): FigDom => ({
  species: s,
  outer: null,
  bones: {},
  eyeL: null,
  eyeR: null,
  pupilL: null,
  pupilR: null,
  browL: null,
  browR: null,
  mouth: null,
  teeth: null,
  tongue: null,
  hitSpark: null,
  bubble: null,
  bubbleRect: null,
  bubbleText: null,
  bubbleLine: null,
  bubbleDot: null,
});

/** Live DOM handles for every character on the stage, keyed by actor id. */
export const figRegistry = new Map<string, FigDom>();

type RefFn = (k: string) => (el: SVGGElement | null) => void;
const isChild = (sp: Species) => sp === "human" || sp === "girl";

/* ---------------------------------------------------------------- */
/* Color shading & style helpers                                    */
/* ---------------------------------------------------------------- */

function shadeHex(hex: string, amount: number): string {
  const clean = (hex || "#888888").trim();
  const m = clean.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return clean;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (amount >= 0) {
    r = Math.round(r + (255 - r) * amount);
    g = Math.round(g + (255 - g) * amount);
    b = Math.round(b + (255 - b) * amount);
  } else {
    const f = 1 + amount;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  }
  const toH = (v: number) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0");
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

function inkOf(style: ArtStyle2D) {
  if (style === "realistic") return { stroke: "#0f172a", w: 2.0 };
  if (style === "cutout") return { stroke: "#1e293b", w: 2.2 };
  return { stroke: "#111827", w: 2.7 };
}

/* ---------------------------------------------------------------- */
/* Hair, Hats, Glasses, Neckwear, Nose & Outfits                    */
/* ---------------------------------------------------------------- */

function hairBack(a: Appearance, style: ArtStyle2D) {
  const { stroke, w } = inkOf(style);
  const dark = shadeHex(a.hair, -0.22);
  if (a.hairStyle === 6 || (a.dress && a.hairStyle === 0)) {
    return (
      <g>
        <path
          d="M -46 -64 Q -78 -36 -60 28 Q -52 54 -28 42 Q -46 -8 -32 -68 Z"
          fill={dark}
          stroke={stroke}
          strokeWidth={w}
          strokeLinejoin="round"
        />
        <circle cx={0} cy={-114} r={19} fill={a.hair} stroke={stroke} strokeWidth={w} />
        <ellipse cx={0} cy={-100} rx={11} ry={4} fill={a.accentColor || "#ef4444"} stroke={stroke} strokeWidth={1.6} />
      </g>
    );
  }
  switch (a.hairStyle) {
    case 2: // Long flowing layered hair
      return (
        <g>
          <path
            d="M -54 -84 C -62 -30 -64 26 -54 58 C -42 68 -24 62 -16 52 L 16 52 C 24 62 42 68 54 58 C 64 26 62 -30 54 -84 C 44 -112 -44 -112 -54 -84 Z"
            fill={dark}
            stroke={stroke}
            strokeWidth={w}
            strokeLinejoin="round"
          />
          <path d="M -46 -30 Q -52 14 -44 46" fill="none" stroke={a.hair} strokeWidth={4} strokeLinecap="round" opacity={0.45} />
          <path d="M 46 -30 Q 52 14 44 46" fill="none" stroke={a.hair} strokeWidth={4} strokeLinecap="round" opacity={0.45} />
        </g>
      );
    case 3: // Spiky anime/TV hair
      return (
        <path
          d="M -48 -64 L -68 -110 L -36 -94 L -24 -130 L -4 -102 L 12 -134 L 26 -100 L 48 -122 L 46 -84 L 68 -80 L 48 -54 Z"
          fill={a.hair}
          stroke={stroke}
          strokeWidth={w}
          strokeLinejoin="round"
        />
      );
    case 4: // Top bun
      return (
        <g>
          <circle cx={0} cy={-118} r={22} fill={a.hair} stroke={stroke} strokeWidth={w} />
          <path d="M -12 -124 Q 0 -134 12 -122" fill="none" stroke={shadeHex(a.hair, 0.25)} strokeWidth={3} strokeLinecap="round" />
        </g>
      );
    case 5: // Afro
      return (
        <g>
          <circle cx={-44} cy={-54} r={32} fill={a.hair} stroke={stroke} strokeWidth={w} />
          <circle cx={44} cy={-54} r={32} fill={a.hair} stroke={stroke} strokeWidth={w} />
          <circle cx={0} cy={-74} r={64} fill={a.hair} stroke={stroke} strokeWidth={w} />
          <path d="M -36 -112 Q 0 -134 36 -112" fill="none" stroke={shadeHex(a.hair, 0.22)} strokeWidth={4} strokeLinecap="round" opacity={0.6} />
        </g>
      );
    case 7: // Curly
      return (
        <g>
          <circle cx={-44} cy={-66} r={25} fill={dark} stroke={stroke} strokeWidth={w} />
          <circle cx={44} cy={-66} r={25} fill={dark} stroke={stroke} strokeWidth={w} />
          <circle cx={-24} cy={-98} r={25} fill={a.hair} stroke={stroke} strokeWidth={w} />
          <circle cx={26} cy={-98} r={25} fill={a.hair} stroke={stroke} strokeWidth={w} />
          <circle cx={0} cy={-106} r={26} fill={a.hair} stroke={stroke} strokeWidth={w} />
        </g>
      );
    case 8: // Dreadlocks
      return (
        <g>
          {[-50, -34, 34, 50].map((lx, idx) => (
            <rect key={idx} x={lx - 8} y={-88} width={16} height={124} rx={7} fill={dark} stroke={stroke} strokeWidth={w * 0.85} />
          ))}
        </g>
      );
    case 9: // Bob cut
      return (
        <path
          d="M -52 -84 C -58 -40 -58 -6 -44 10 L 44 10 C 58 -6 58 -40 52 -84 Z"
          fill={dark}
          stroke={stroke}
          strokeWidth={w}
          strokeLinejoin="round"
        />
      );
    case 10: // Mohawk
      return (
        <path
          d="M -14 -134 Q 0 -148 14 -134 L 14 -72 L -14 -72 Z"
          fill={a.hair}
          stroke={stroke}
          strokeWidth={w}
        />
      );
    default:
      return null;
  }
}

function hairFront(a: Appearance, style: ArtStyle2D) {
  if (a.hairStyle === 0) return null;
  const { stroke, w } = inkOf(style);
  const shine = shadeHex(a.hair, 0.28);

  // Carefully sculpted bangs strictly ABOVE y=-76 so eyes (-58) and brows (-80) are never buried!
  if (a.hairStyle === 1 || a.hairStyle === 2 || a.hairStyle === 4 || a.hairStyle === 6 || a.hairStyle === 9) {
    return (
      <g>
        <path
          d="M -51 -56 C -54 -96 -28 -110 0 -110 C 28 -110 54 -96 51 -56 C 48 -72 40 -82 26 -85 C 12 -88 2 -78 -8 -83 C -22 -88 -42 -80 -51 -56 Z"
          fill={a.hair}
          stroke={stroke}
          strokeWidth={w}
          strokeLinejoin="round"
        />
        <path d="M -28 -95 Q 0 -104 28 -94" fill="none" stroke={shine} strokeWidth={3.5} strokeLinecap="round" opacity={0.55} />
      </g>
    );
  }
  if (a.hairStyle === 3) {
    return (
      <path
        d="M -46 -72 L -28 -92 L -10 -78 L 6 -94 L 24 -78 L 46 -72 Q 20 -105 0 -105 Q -26 -105 -46 -72 Z"
        fill={a.hair}
        stroke={stroke}
        strokeWidth={w * 0.85}
        strokeLinejoin="round"
      />
    );
  }
  if (a.hairStyle === 7) {
    return (
      <g>
        <circle cx={-30} cy={-90} r={19} fill={a.hair} stroke={stroke} strokeWidth={w * 0.9} />
        <circle cx={0} cy={-96} r={21} fill={a.hair} stroke={stroke} strokeWidth={w * 0.9} />
        <circle cx={30} cy={-90} r={19} fill={a.hair} stroke={stroke} strokeWidth={w * 0.9} />
      </g>
    );
  }
  if (a.hairStyle === 5) {
    return (
      <path
        d="M -52 -62 C -54 -96 -28 -108 0 -108 C 28 -108 54 -96 52 -62 C 36 -82 18 -86 0 -86 C -18 -86 -36 -82 -52 -62 Z"
        fill={a.hair}
        stroke={stroke}
        strokeWidth={w}
      />
    );
  }
  if (a.hairStyle === 8) {
    return (
      <g>
        {[-22, -6, 10, 24].map((x, idx) => (
          <rect key={idx} x={x - 5} y={-102} width={10} height={24} rx={4} fill={a.hair} stroke={stroke} strokeWidth={w * 0.8} />
        ))}
      </g>
    );
  }
  if (a.hairStyle === 10) {
    return <polygon points="-11,-88 0,-138 11,-88" fill={a.hair} stroke={stroke} strokeWidth={w} strokeLinejoin="round" />;
  }
  return null;
}

function hatArt(a: Appearance, style: ArtStyle2D) {
  if (!a.hat) return null;
  const { stroke, w } = inkOf(style);
  const dark = shadeHex(a.hatColor, -0.22);
  switch (a.hat) {
    case 1: // Baseball Cap sitting cleanly above brow
      return (
        <g>
          <path d="M -50 -76 Q -50 -122 0 -122 Q 50 -122 50 -76 Z" fill={a.hatColor} stroke={stroke} strokeWidth={w} />
          <path d="M -18 -120 Q 0 -126 18 -120" fill="none" stroke={shadeHex(a.hatColor, 0.25)} strokeWidth={3} strokeLinecap="round" />
          <path d="M 18 -78 Q 74 -80 80 -68 Q 52 -64 20 -69 Z" fill={dark} stroke={stroke} strokeWidth={w} strokeLinejoin="round" />
        </g>
      );
    case 2: // Top hat
      return (
        <g>
          <rect x={-32} y={-172} width={64} height={70} rx={5} fill="#18181b" stroke={stroke} strokeWidth={w} />
          <rect x={-32} y={-114} width={64} height={11} fill="#dc2626" stroke={stroke} strokeWidth={1.6} />
          <rect x={-54} y={-106} width={108} height={12} rx={5} fill="#18181b" stroke={stroke} strokeWidth={w} />
        </g>
      );
    case 3: // Royal Crown
      return (
        <g>
          <polygon points="-38,-102 -42,-136 -18,-116 0,-144 18,-116 42,-136 38,-102" fill="#facc15" stroke={stroke} strokeWidth={w} strokeLinejoin="round" />
          <circle cx={0} cy={-114} r={4.5} fill="#ef4444" stroke={stroke} strokeWidth={1.4} />
          <circle cx={-22} cy={-110} r={3.5} fill="#3b82f6" stroke={stroke} strokeWidth={1.2} />
          <circle cx={22} cy={-110} r={3.5} fill="#3b82f6" stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    case 4: // South Park / Winter Beanie with cuffed rim & pom-pom!
      return (
        <g>
          <path d="M -52 -78 Q -54 -126 0 -126 Q 54 -126 52 -78 Z" fill={a.hatColor} stroke={stroke} strokeWidth={w} />
          <rect x={-54} y={-88} width={108} height={16} rx={7} fill={dark} stroke={stroke} strokeWidth={w} />
          <circle cx={0} cy={-128} r={11} fill={a.accentColor || "#facc15"} stroke={stroke} strokeWidth={w} />
        </g>
      );
    case 5: // Cowboy
      return (
        <g>
          <path d="M -34 -102 L -28 -150 Q 0 -142 28 -150 L 34 -102 Z" fill={a.hatColor} stroke={stroke} strokeWidth={w} strokeLinejoin="round" />
          <rect x={-33} y={-112} width={66} height={9} fill={dark} stroke={stroke} strokeWidth={1.5} />
          <path d="M -78 -102 Q 0 -90 78 -102 Q 66 -114 0 -106 Q -66 -114 -78 -102 Z" fill={a.hatColor} stroke={stroke} strokeWidth={w} />
        </g>
      );
    case 6: // Knight Helmet (with open visor eye slit!)
      return (
        <g>
          <path d="M -52 -56 Q -54 -122 0 -122 Q 54 -122 52 -56 L 46 -78 L -46 -78 Z" fill="#94a3b8" stroke={stroke} strokeWidth={w} />
          <path d="M -10 -122 Q 0 -150 10 -122" fill={a.hatColor} stroke={stroke} strokeWidth={w} />
        </g>
      );
    case 7: // Wizard Hat
      return (
        <g>
          <ellipse cx={0} cy={-96} rx={72} ry={14} fill={a.hatColor} stroke={stroke} strokeWidth={w} />
          <polygon points="-44,-96 4,-186 44,-96" fill={a.hatColor} stroke={stroke} strokeWidth={w} strokeLinejoin="round" />
          <rect x={-36} y={-104} width={72} height={11} rx={2} fill="#facc15" stroke={stroke} strokeWidth={1.5} />
        </g>
      );
    case 8: // Village Turban (Pagdi)
      return (
        <g>
          <ellipse cx={0} cy={-96} rx={58} ry={22} fill={a.hatColor} stroke={stroke} strokeWidth={w} />
          <path d="M -52 -92 Q 0 -116 52 -92" fill="none" stroke={shadeHex(a.hatColor, -0.25)} strokeWidth={5} strokeLinecap="round" />
          <path d="M -46 -104 Q 0 -122 46 -104" fill="none" stroke={a.accentColor || "#f8fafc"} strokeWidth={3.5} strokeLinecap="round" />
        </g>
      );
    default:
      return null;
  }
}

function glassesArt(a: Appearance) {
  if (!a.glasses) return null;
  const col = a.glassesColor || "#111827";
  switch (a.glasses) {
    case 1: // Crisp Round Spectacles (like Peter Griffin!)
      return (
        <g>
          <circle cx={-17} cy={-56} r={14.5} fill="rgba(255,255,255,0.14)" stroke={col} strokeWidth={2.8} />
          <circle cx={17} cy={-56} r={14.5} fill="rgba(255,255,255,0.14)" stroke={col} strokeWidth={2.8} />
          <path d="M -2.5 -56 Q 0 -59 2.5 -56" fill="none" stroke={col} strokeWidth={2.8} />
          <line x1={-31.5} y1={-56} x2={-46} y2={-53} stroke={col} strokeWidth={2.4} />
          <line x1={31.5} y1={-56} x2={46} y2={-53} stroke={col} strokeWidth={2.4} />
        </g>
      );
    case 2: // Cool Sunglasses
      return (
        <g>
          <path d="M -33 -65 L -3 -65 L -6 -48 Q -18 -43 -31 -49 Z" fill="rgba(15,23,42,0.86)" stroke="#020617" strokeWidth={2.2} />
          <path d="M 3 -65 L 33 -65 L 31 -49 Q 18 -43 6 -48 Z" fill="rgba(15,23,42,0.86)" stroke="#020617" strokeWidth={2.2} />
          <line x1={-3} y1={-63} x2={3} y2={-63} stroke="#020617" strokeWidth={3} />
          <line x1={-26} y1={-61} x2={-16} y2={-51} stroke="rgba(255,255,255,0.45)" strokeWidth={2} strokeLinecap="round" />
          <line x1={12} y1={-61} x2={22} y2={-51} stroke="rgba(255,255,255,0.45)" strokeWidth={2} strokeLinecap="round" />
          <line x1={-33} y1={-63} x2={-46} y2={-54} stroke="#020617" strokeWidth={2.4} />
          <line x1={33} y1={-63} x2={46} y2={-54} stroke="#020617" strokeWidth={2.4} />
        </g>
      );
    case 3: // Square Frames
      return (
        <g>
          <rect x={-33} y={-67} width={27} height={21} rx={4} fill="rgba(255,255,255,0.12)" stroke={col} strokeWidth={2.8} />
          <rect x={6} y={-67} width={27} height={21} rx={4} fill="rgba(255,255,255,0.12)" stroke={col} strokeWidth={2.8} />
          <line x1={-6} y1={-57} x2={6} y2={-57} stroke={col} strokeWidth={2.8} />
          <line x1={-33} y1={-57} x2={-46} y2={-53} stroke={col} strokeWidth={2.4} />
          <line x1={33} y1={-57} x2={46} y2={-53} stroke={col} strokeWidth={2.4} />
        </g>
      );
    default:
      return null;
  }
}

function neckwearArt(a: Appearance, style: ArtStyle2D) {
  if (!a.neckwear) return null;
  const { stroke } = inkOf(style);
  const col = a.neckwearColor || a.accentColor || "#dc2626";
  switch (a.neckwear) {
    case 1: // Necktie (hanging down over chest from head/neck junction)
      return (
        <g>
          <polygon points="-6,-10 6,-10 4,-2 -4,-2" fill={col} stroke={stroke} strokeWidth={1.8} />
          <polygon points="-4,-2 4,-2 7,44 0,55 -7,44" fill={col} stroke={stroke} strokeWidth={2} strokeLinejoin="round" />
        </g>
      );
    case 2: // Bow-tie
      return (
        <g>
          <polygon points="-16,-14 -2,-7 -16,0" fill={col} stroke={stroke} strokeWidth={1.8} strokeLinejoin="round" />
          <polygon points="16,-14 2,-7 16,0" fill={col} stroke={stroke} strokeWidth={1.8} strokeLinejoin="round" />
          <circle cx={0} cy={-7} r={4.5} fill={col} stroke={stroke} strokeWidth={1.8} />
        </g>
      );
    case 3: // Cozy Scarf
      return (
        <g>
          <rect x={-26} y={-14} width={52} height={18} rx={8} fill={col} stroke={stroke} strokeWidth={2.2} />
          <path d="M 4 2 L 10 44 L -6 42 L -5 2 Z" fill={shadeHex(col, -0.1)} stroke={stroke} strokeWidth={2.2} strokeLinejoin="round" />
        </g>
      );
    case 4: // Pearl / Gold Pendant Necklace
      return (
        <g>
          <path d="M -22 -12 Q 0 18 22 -12" fill="none" stroke="#facc15" strokeWidth={3} />
          <circle cx={0} cy={18} r={6} fill={col} stroke="#facc15" strokeWidth={2} />
        </g>
      );
    default:
      return null;
  }
}

function noseArt(a: Appearance, style: ArtStyle2D) {
  const { stroke } = inkOf(style);
  const noseShade = shadeHex(a.skin, -0.22);
  const ns = a.noseStyle ?? (style === "cutout" ? 1 : 0);
  if (style === "cutout" && ns === 1) {
    return <ellipse cx={0} cy={-44} rx={4} ry={3} fill={noseShade} opacity={0.55} />;
  }
  switch (ns) {
    case 1: // Cute button nose
      return (
        <g>
          <path d="M -4 -43 Q 0 -38 4 -43" fill="none" stroke={stroke} strokeWidth={2} strokeLinecap="round" />
          <ellipse cx={0} cy={-45} rx={3.5} ry={2.2} fill={shadeHex(a.skin, 0.2)} opacity={0.6} />
        </g>
      );
    case 2: // Sharp graphic novel nose bridge + shadow
      return (
        <g>
          <polygon points="0,-60 7,-42 -2,-41" fill={noseShade} opacity={0.55} />
          <path d="M 0 -58 L 6 -42 L -2 -40" fill="none" stroke={stroke} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case 3: // Broad sitcom nose
      return (
        <path
          d="M -6 -47 Q -9 -39 0 -39 Q 9 -39 6 -47"
          fill={shadeHex(a.skin, -0.08)}
          stroke={stroke}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      );
    default: // Classic Family Guy / Sitcom curved nose
      return (
        <g>
          <path
            d="M -2 -56 C 4 -52 7 -44 2 -40 C -1 -38 -5 -40 -5 -42"
            fill={shadeHex(a.skin, -0.06)}
            stroke={stroke}
            strokeWidth={2.1}
            strokeLinecap="round"
          />
        </g>
      );
  }
}

function outfitTorsoArt(a: Appearance, torsoCol: string, accentCol: string, style: ArtStyle2D) {
  const { stroke, w } = inkOf(style);
  const outfit = a.outfit ?? (a.dress ? 1 : 0);
  switch (outfit) {
    case 0: // Casual shirt with collar & pocket fold
      return (
        <g>
          <path d="M -20 -126 Q 0 -106 20 -126" fill="none" stroke={stroke} strokeWidth={w * 0.9} strokeLinecap="round" />
          <path d="M 14 -92 L 32 -92 L 30 -72 Q 23 -68 14 -72 Z" fill={shadeHex(torsoCol, -0.1)} stroke={stroke} strokeWidth={1.6} opacity={0.7} />
        </g>
      );
    case 1: // Classic Dress bodice
      return (
        <g>
          <path d="M -26 -126 Q 0 -106 26 -126" fill="none" stroke="#ffffff" strokeWidth={3} opacity={0.5} />
          <rect x={-38 * a.build} y={-18} width={76 * a.build} height={10} rx={3} fill={accentCol} stroke={stroke} strokeWidth={1.8} />
        </g>
      );
    case 2: // Royal Gown / Evening Dress
      return (
        <>
          <path d="M -36 -124 Q 0 -105 36 -124 Q 24 -96 0 -92 Q -24 -96 -36 -124 Z" fill={accentCol} stroke={stroke} strokeWidth={1.8} />
          <circle cx={0} cy={-92} r={6} fill="#facc15" stroke="#b45309" strokeWidth={1.5} />
          <path d={`M ${-42 * a.build} -16 L ${42 * a.build} -16 L ${38 * a.build} -3 L ${-38 * a.build} -3 Z`} fill={accentCol} stroke={stroke} strokeWidth={1.8} />
          <ellipse cx={0} cy={-10} rx={7} ry={5} fill="#facc15" stroke="#b45309" strokeWidth={1.5} />
        </>
      );
    case 3: // Cute Frock
      return (
        <>
          <ellipse cx={-18} cy={-122} rx={15} ry={8} fill={accentCol} stroke={stroke} strokeWidth={1.6} />
          <ellipse cx={18} cy={-122} rx={15} ry={8} fill={accentCol} stroke={stroke} strokeWidth={1.6} />
          <circle cx={0} cy={-122} r={4.5} fill="#f43f5e" stroke={stroke} strokeWidth={1.4} />
        </>
      );
    case 4: // Suit & Tie / Formal Tuxedo
      return (
        <>
          <polygon points="-16,-126 0,-64 16,-126" fill="#ffffff" stroke={stroke} strokeWidth={1.8} />
          <path d="M -36 -126 L -16 -126 L -4 -66 L -34 -48 Z" fill={shadeHex(torsoCol, -0.1)} stroke={stroke} strokeWidth={2} strokeLinejoin="round" />
          <path d="M 36 -126 L 16 -126 L 4 -66 L 34 -48 Z" fill={shadeHex(torsoCol, -0.1)} stroke={stroke} strokeWidth={2} strokeLinejoin="round" />
          <polygon points="-6,-122 0,-114 6,-122 4,-70 0,-60 -4,-70" fill={accentCol} stroke={stroke} strokeWidth={1.6} />
          <circle cx={0} cy={-40} r={3.5} fill="#111827" />
          <circle cx={0} cy={-18} r={3.5} fill="#111827" />
          <line x1={-32} y1={-60} x2={-16} y2={-60} stroke="#ffffff" strokeWidth={2.5} />
        </>
      );
    case 5: // Cozy Hoodie
      return (
        <>
          <path d={`M ${-28 * a.build} -36 L ${28 * a.build} -36 L ${32 * a.build} -8 L ${-32 * a.build} -8 Z`} fill={shadeHex(torsoCol, -0.14)} stroke={stroke} strokeWidth={2} />
          <path d="M -14 -126 Q -18 -96 -10 -86" fill="none" stroke="#f8fafc" strokeWidth={3} strokeLinecap="round" />
          <path d="M 14 -126 Q 18 -96 10 -86" fill="none" stroke="#f8fafc" strokeWidth={3} strokeLinecap="round" />
        </>
      );
    case 6: // Kimono / Robe
      return (
        <>
          <path d="M -24 -126 L 18 -56" stroke={accentCol} strokeWidth={7} strokeLinecap="round" />
          <path d="M 24 -126 L -18 -56" stroke={accentCol} strokeWidth={7} strokeLinecap="round" />
        </>
      );
    case 7: // Kurta
      return (
        <>
          <rect x={-6} y={-126} width={12} height={60} fill={accentCol} rx={3} stroke={stroke} strokeWidth={1.5} />
          <circle cx={0} cy={-116} r={2.5} fill="#fef08a" />
          <circle cx={0} cy={-96} r={2.5} fill="#fef08a" />
          <circle cx={0} cy={-76} r={2.5} fill="#fef08a" />
        </>
      );
    case 8: // Superhero / Armor Suit
      return (
        <>
          <polygon points="0,-112 24,-90 16,-60 0,-46 -16,-60 -24,-90" fill={accentCol} stroke="#fef08a" strokeWidth={2.5} />
          <circle cx={0} cy={-80} r={9} fill="#fef08a" stroke={stroke} strokeWidth={1.5} />
        </>
      );
    case 9: // Doctor / Lab Coat
      return (
        <>
          <path d="M -44 -126 L -16 -126 L -12 8 L -44 8 Z" fill="#ffffff" stroke={stroke} strokeWidth={2} />
          <path d="M 44 -126 L 16 -126 L 12 8 L 44 8 Z" fill="#ffffff" stroke={stroke} strokeWidth={2} />
          <path d="M -16 -126 Q -20 -78 0 -68 Q 20 -78 16 -126" fill="none" stroke="#334155" strokeWidth={3} strokeLinecap="round" />
          <circle cx={0} cy={-66} r={5} fill="#cbd5e1" stroke="#334155" strokeWidth={2} />
        </>
      );
    case 10: // Sports Jersey
      return (
        <>
          <polygon points="-16,-126 0,-100 16,-126" fill={accentCol} stroke={stroke} strokeWidth={1.6} />
          <text x={0} y={-58} fontSize={30} fontWeight="900" fill={accentCol} stroke={stroke} strokeWidth={1} textAnchor="middle" fontFamily="monospace">7</text>
        </>
      );
    default:
      return null;
  }
}

function outfitHipsArt(a: Appearance, dressCol: string, accentCol: string, style: ArtStyle2D, preview = false) {
  const { stroke, w } = inkOf(style);
  const outfit = a.outfit ?? (a.dress ? 1 : 0);
  switch (outfit) {
    case 1: {
      const h = preview ? 46 : 82;
      const hw = (preview ? 56 : 66) * a.build;
      return <path d={`M ${-40 * a.build} -14 L ${40 * a.build} -14 L ${hw} ${h} Q 0 ${h + 8} ${-hw} ${h} Z`} fill={dressCol} stroke={stroke} strokeWidth={w} strokeLinejoin="round" />;
    }
    case 2: {
      const hw = (preview ? 64 : 88) * a.build;
      const h = preview ? 60 : 152;
      const midY = preview ? 22 : 68;
      const ctrlW = (preview ? 54 : 74) * a.build;
      return (
        <>
          <path
            d={`M ${-40 * a.build} -14 L ${40 * a.build} -14 C ${ctrlW} ${midY} ${hw} ${h - 24} ${hw} ${h} Q ${hw * 0.5} ${h + 10} 0 ${h + 4} Q ${-hw * 0.5} ${h + 10} ${-hw} ${h} C ${-hw} ${h - 24} ${-ctrlW} ${midY} ${-40 * a.build} -14 Z`}
            fill={dressCol}
            stroke={stroke}
            strokeWidth={w}
            strokeLinejoin="round"
          />
          <path d={`M ${-18 * a.build} 6 Q ${-28 * a.build} ${h * 0.55} ${-36 * a.build} ${h + 3}`} stroke="rgba(0,0,0,0.18)" strokeWidth={3} fill="none" strokeLinecap="round" />
          <path d={`M ${18 * a.build} 6 Q ${28 * a.build} ${h * 0.55} ${36 * a.build} ${h + 3}`} stroke="rgba(0,0,0,0.18)" strokeWidth={3} fill="none" strokeLinecap="round" />
        </>
      );
    }
    case 3: {
      const h = preview ? 38 : 60;
      const hw = (preview ? 54 : 60) * a.build;
      return (
        <>
          <path d={`M ${-38 * a.build} -14 L ${38 * a.build} -14 L ${hw} ${h} Q 0 ${h + 6} ${-hw} ${h} Z`} fill={dressCol} stroke={stroke} strokeWidth={w} strokeLinejoin="round" />
          <line x1={-20} y1={-14} x2={-28} y2={h} stroke={accentCol} strokeWidth={2} />
          <line x1={0} y1={-14} x2={0} y2={h + 2} stroke={accentCol} strokeWidth={2} />
          <line x1={20} y1={-14} x2={28} y2={h} stroke={accentCol} strokeWidth={2} />
        </>
      );
    }
    case 6: {
      const h = preview ? 54 : 132;
      const hw = (preview ? 44 : 46) * a.build;
      return (
        <>
          <path d={`M ${-40 * a.build} -14 L ${40 * a.build} -14 L ${hw} ${h} L ${-hw} ${h} Z`} fill={dressCol} stroke={stroke} strokeWidth={w} />
          <rect x={-40 * a.build} y={-14} width={80 * a.build} height={preview ? 22 : 30} fill={accentCol} stroke={stroke} strokeWidth={2} rx={3} />
        </>
      );
    }
    case 7: {
      const h = preview ? 34 : 52;
      return (
        <>
          <rect x={-38 * a.build} y={-14} width={76 * a.build} height={32} rx={12} fill={a.pants} stroke={stroke} strokeWidth={w} />
          <path d={`M ${-40 * a.build} -14 L ${40 * a.build} -14 L ${42 * a.build} ${h} L ${-42 * a.build} ${h} Z`} fill={dressCol} stroke={stroke} strokeWidth={w} />
        </>
      );
    }
    default:
      if (a.bottomCut === 1) {
        return <rect x={-38 * a.build} y={-14} width={76 * a.build} height={26} rx={10} fill={a.pants} stroke={stroke} strokeWidth={w} />;
      }
      if (a.bottomCut === 2) {
        return (
          <>
            <rect x={-38 * a.build} y={-14} width={76 * a.build} height={32} rx={12} fill={a.pants} stroke={stroke} strokeWidth={w} />
            <rect x={-38 * a.build} y={-14} width={76 * a.build} height={9} fill="#3b2210" stroke={stroke} strokeWidth={1.6} />
            <rect x={-9} y={-15} width={18} height={11} rx={2} fill="#facc15" stroke="#78350f" strokeWidth={1.5} />
          </>
        );
      }
      if (a.bottomCut === 3) {
        const h = preview ? 38 : 58;
        const hw = (preview ? 54 : 60) * a.build;
        return <path d={`M ${-38 * a.build} -14 L ${38 * a.build} -14 L ${hw} ${h} L ${-hw} ${h} Z`} fill={a.pants} stroke={stroke} strokeWidth={w} />;
      }
      return (
        <g>
          <rect x={-38 * a.build} y={-14} width={76 * a.build} height={32} rx={12} fill={a.pants} stroke={stroke} strokeWidth={w} />
          <rect x={-38 * a.build} y={-14} width={76 * a.build} height={7} fill={shadeHex(a.pants, -0.25)} stroke={stroke} strokeWidth={1.4} rx={3} />
          <rect x={-7} y={-15} width={14} height={9} rx={2} fill="#e2e8f0" stroke={stroke} strokeWidth={1.3} />
        </g>
      );
  }
}

function beardArt(a: Appearance, style: ArtStyle2D) {
  if (!a.beard) return null;
  const { stroke, w } = inkOf(style);
  return (
    <path
      d="M -38 -32 C -42 -6 -16 6 0 7 C 16 6 42 -6 38 -32 C 30 -12 18 -18 0 -18 C -18 -18 -30 -12 -38 -32 Z"
      fill={a.beardColor}
      stroke={stroke}
      strokeWidth={w * 0.8}
      opacity={0.96}
    />
  );
}

function shoeArt(shoes: string, style: ArtStyle2D) {
  const { stroke, w } = inkOf(style);
  const dark = shadeHex(shoes, -0.22);
  const hi = shadeHex(shoes, 0.25);
  return (
    <g transform="translate(0 82)">
      {/* Sculpted Sneaker / Dress Shoe */}
      <path
        d="M -13 -6 L 6 -7 C 18 -7 28 0 28 7 L -14 7 C -16 2 -15 -3 -13 -6 Z"
        fill={shoes}
        stroke={stroke}
        strokeWidth={w}
        strokeLinejoin="round"
      />
      {/* Rubber Sole */}
      <path d="M -14 7 L 28 7 L 27 11 L -13 11 Z" fill="#f8fafc" stroke={stroke} strokeWidth={1.6} strokeLinejoin="round" />
      {/* Toe Cap & Laces */}
      <path d="M 15 -2 Q 24 0 26 6 L 14 6 Z" fill={dark} opacity={0.35} />
      <line x1={5} y1={-3} x2={12} y2={-1} stroke={hi} strokeWidth={2} strokeLinecap="round" />
      <line x1={8} y1={0} x2={15} y2={2} stroke={hi} strokeWidth={2} strokeLinecap="round" />
    </g>
  );
}

function handArt(skin: string, style: ArtStyle2D) {
  const { stroke, w } = inkOf(style);
  const shade = shadeHex(skin, -0.18);
  if (style === "cutout") {
    // South Park mitten hand with distinct thumb
    return (
      <g transform="translate(0 58)">
        <ellipse cx={0} cy={2} rx={12} ry={12} fill={skin} stroke={stroke} strokeWidth={w} />
        <ellipse cx={9} cy={-3} rx={6} ry={5} fill={skin} stroke={stroke} strokeWidth={w * 0.85} />
      </g>
    );
  }
  return (
    <g transform="translate(0 56)">
      {/* Sculpted Palm + Thumb + Finger contours */}
      <path
        d="M -7 -4 C -10 2 -10 11 -5 15 C 0 18 6 16 8 10 L 12 4 C 14 1 11 -3 7 -2 L 5 -4 Z"
        fill={skin}
        stroke={stroke}
        strokeWidth={w * 0.9}
        strokeLinejoin="round"
      />
      <path d="M -4 8 L -3 14 M 0 9 L 1 15 M 4 8 L 4 13" stroke={shade} strokeWidth={1.5} strokeLinecap="round" />
    </g>
  );
}

function limbLeg(p: "l" | "r", a: Appearance, rf: RefFn, style: ArtStyle2D) {
  const { stroke, w } = inkOf(style);
  const isDress = [1, 2, 3, 6].includes(a.outfit ?? (a.dress ? 1 : 0));
  const isShorts = a.bottomCut === 1;
  const legColor = isDress || isShorts ? a.skin : a.pants;
  const farShade = p === "l" ? shadeHex(legColor, -0.12) : legColor;
  const upperCol = isShorts ? (p === "l" ? shadeHex(a.pants, -0.12) : a.pants) : farShade;
  const thighW = style === "realistic" ? 13 : 14;
  const calfW = style === "realistic" ? 10 : 12;

  return (
    <g ref={rf(`${p}UpperLeg`)}>
      {/* Sculpted Thigh */}
      <path
        d={`M ${-thighW} 0 L ${thighW} 0 L ${thighW - 2} 85 L ${-thighW + 2} 85 Z`}
        fill={upperCol}
        stroke={stroke}
        strokeWidth={w}
        strokeLinejoin="round"
      />
      <g ref={rf(`${p}LowerLeg`)}>
        {/* Sculpted Shin/Calf + Knee Crease */}
        <path
          d={`M ${-thighW + 2} 0 L ${thighW - 2} 0 L ${calfW} 80 L ${-calfW} 80 Z`}
          fill={farShade}
          stroke={stroke}
          strokeWidth={w}
          strokeLinejoin="round"
        />
        <path d="M -5 5 Q 0 8 5 5" fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth={1.8} strokeLinecap="round" />
        {shoeArt(a.shoes, style)}
      </g>
    </g>
  );
}

function limbArm(p: "l" | "r", a: Appearance, rf: RefFn, style: ArtStyle2D, heldProp?: number, heldHand?: "r" | "l") {
  const { stroke, w } = inkOf(style);
  const isDress = [1, 2, 3, 6].includes(a.outfit ?? (a.dress ? 1 : 0));
  const sleeveColor = a.outfit === 2 ? a.skin : isDress ? a.outfitColor || a.dressColor || a.shirt : a.shirt;
  const armCol = p === "l" ? shadeHex(sleeveColor, -0.1) : sleeveColor;
  const skinCol = p === "l" ? shadeHex(a.skin, -0.08) : a.skin;
  const isHolding = heldProp !== undefined && heldProp !== null && heldProp >= 0 && (heldHand ?? "r") === p;

  return (
    <g ref={rf(`${p}UpperArm`)}>
      {/* Tapered Sleeve / Upper Arm */}
      <path
        d="M -11 -4 C -11 -12 11 -12 11 -4 L 9 62 L -9 62 Z"
        fill={armCol}
        stroke={stroke}
        strokeWidth={w}
        strokeLinejoin="round"
      />
      <line x1={-9} y1={58} x2={9} y2={58} stroke={shadeHex(armCol, -0.25)} strokeWidth={2.5} />
      <g ref={rf(`${p}LowerArm`)}>
        {/* Tapered Forearm */}
        <path
          d="M -8.5 0 L 8.5 0 L 6.5 56 L -6.5 56 Z"
          fill={skinCol}
          stroke={stroke}
          strokeWidth={w}
          strokeLinejoin="round"
        />
        {handArt(skinCol, style)}
        {isHolding && (
          <g transform="translate(0 60) scale(0.46)" style={{ pointerEvents: "none" }}>
            <ObjectArt family={heldProp} pal={OBJECT_PALETTES[heldProp % OBJECT_PALETTES.length]} variant={1} />
          </g>
        )}
      </g>
    </g>
  );
}

function FigureHuman({ actor, rf, d }: { actor: Actor2D; rf: RefFn; d: FigDom }) {
  const a = actor.app;
  const style: ArtStyle2D = a.artStyle ?? "tv";
  const { stroke, w } = inkOf(style);
  const isDress = [1, 2, 3, 6].includes(a.outfit ?? (a.dress ? 1 : 0));
  const baseDressCol = a.outfitColor || a.dressColor || a.shirt;
  const dressCol = a.dressImage ? `url(#pat-${actor.id})` : baseDressCol;
  const accentCol = a.accentColor || "#facc15";
  const torsoCol = a.dressImage ? `url(#pat-${actor.id})` : isDress ? dressCol : a.shirt;
  const skinHi = shadeHex(a.skin, 0.14);
  const skinSh = shadeHex(a.skin, -0.14);
  const torsoHi = a.dressImage ? torsoCol : shadeHex(baseDressCol, 0.12);
  const torsoSh = a.dressImage ? torsoCol : shadeHex(baseDressCol, -0.16);
  const bw = a.build || 1;
  const shW = (style === "realistic" ? 44 : 46) * bw;
  const waW = (style === "realistic" ? 34 : 38) * bw;

  const skinGradId = `skin-${actor.id}`;
  const torsoGradId = `torso-${actor.id}`;
  const cutFilterId = `cut-${actor.id}`;

  return (
    <g filter={style === "cutout" ? `url(#${cutFilterId})` : undefined}>
      <defs>
        <linearGradient id={skinGradId} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor={skinHi} />
          <stop offset="55%" stopColor={a.skin} />
          <stop offset="100%" stopColor={skinSh} />
        </linearGradient>
        {!a.dressImage && (
          <linearGradient id={torsoGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={torsoHi} />
            <stop offset="55%" stopColor={torsoCol} />
            <stop offset="100%" stopColor={torsoSh} />
          </linearGradient>
        )}
        {style === "cutout" && (
          <filter id={cutFilterId} x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="2" dy="3" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.35" />
          </filter>
        )}
        {a.dressImage && (
          <pattern id={`pat-${actor.id}`} patternUnits="userSpaceOnUse" width={160} height={285} x={-80} y={-128}>
            <rect x={0} y={0} width={160} height={285} fill={baseDressCol} />
            <image href={a.dressImage} x={0} y={0} width={160} height={285} preserveAspectRatio="xMidYMid slice" />
          </pattern>
        )}
      </defs>

      <g ref={rf("hips")}>
        {/* Far Leg */}
        {limbLeg("l", a, rf, style)}
        {/* Near Leg */}
        {limbLeg("r", a, rf, style)}
        {outfitHipsArt(a, dressCol, accentCol, style, false)}

        <g ref={rf("spine")}>
          {/* Far Arm behind torso */}
          {limbArm("l", a, rf, style, actor.heldProp, actor.heldHand)}

          {/* Sculpted Torso */}
          <path
            d={`M ${-shW} -112 C ${-shW} -128 -24 -130 0 -130 C 24 -130 ${shW} -128 ${shW} -112 L ${waW} -4 C ${waW} 6 ${-waW} 6 ${-waW} -4 Z`}
            fill={a.dressImage ? torsoCol : `url(#${torsoGradId})`}
            stroke={stroke}
            strokeWidth={w}
            strokeLinejoin="round"
          />
          {/* Subtle torso chest highlight & waist fold */}
          <path d={`M ${-waW * 0.6} -22 Q 0 -18 ${waW * 0.6} -22`} fill="none" stroke="rgba(0,0,0,0.16)" strokeWidth={2} strokeLinecap="round" />
          {outfitTorsoArt(a, baseDressCol, accentCol, style)}

          {/* Neck connecting Spine and Head */}
          <rect x={-12} y={-144} width={24} height={24} rx={8} fill={skinSh} stroke={stroke} strokeWidth={w * 0.85} />

          {/* Head */}
          <g ref={rf("head")}>
            {hairBack(a, style)}

            {/* Detailed Ears */}
            <g>
              <ellipse cx={-48} cy={-54} rx={9} ry={13} fill={skinSh} stroke={stroke} strokeWidth={w * 0.85} />
              <path d="M -50 -60 Q -44 -54 -49 -48" fill="none" stroke={stroke} strokeWidth={1.6} strokeLinecap="round" opacity={0.65} />
              <ellipse cx={48} cy={-54} rx={9} ry={13} fill={a.skin} stroke={stroke} strokeWidth={w * 0.85} />
              <path d="M 50 -60 Q 44 -54 49 -48" fill="none" stroke={stroke} strokeWidth={1.6} strokeLinecap="round" opacity={0.65} />
            </g>

            {/* Chin Cast Shadow on Neck */}
            <ellipse cx={0} cy={-8} rx={16} ry={6} fill="rgba(0,0,0,0.22)" />

            {/* Sculpted Face / Head Contour */}
            {style === "cutout" ? (
              <ellipse cx={0} cy={-54} rx={50} ry={48} fill={`url(#${skinGradId})`} stroke={stroke} strokeWidth={w} />
            ) : (
              <path
                d={
                  style === "realistic"
                    ? "M -44 -60 C -46 -104 46 -104 44 -60 C 44 -28 28 -8 0 -4 C -28 -8 -44 -28 -44 -60 Z"
                    : "M -47 -60 C -50 -106 50 -106 47 -60 C 47 -22 28 -3 0 -2 C -28 -3 -47 -22 -47 -60 Z"
                }
                fill={`url(#${skinGradId})`}
                stroke={stroke}
                strokeWidth={w}
                strokeLinejoin="round"
              />
            )}

            {/* Subtle Cheek Warmth */}
            <ellipse cx={-26} cy={-40} rx={8} ry={4.5} fill="#fb7185" opacity={0.14} />
            <ellipse cx={26} cy={-40} rx={8} ry={4.5} fill="#fb7185" opacity={0.14} />

            {/* Expressive Eyes with Iris + Catchlights + Upper Eyelid Shadow */}
            <ellipse ref={(el) => { d.eyeL = el; }} cx={-17} cy={-57} rx={11.5} ry={13} fill="#ffffff" stroke={stroke} strokeWidth={2.4} />
            <ellipse ref={(el) => { d.eyeR = el; }} cx={17} cy={-57} rx={11.5} ry={13} fill="#ffffff" stroke={stroke} strokeWidth={2.4} />
            <g ref={(el) => { d.pupilL = el; }}>
              <circle cx={-17} cy={-57} r={6.2} fill={a.eyes} />
              <circle cx={-17} cy={-57} r={3.3} fill="#09090b" />
              <circle cx={-15} cy={-59.5} r={1.8} fill="#ffffff" />
              <circle cx={-19} cy={-55} r={0.9} fill="#ffffff" opacity={0.85} />
            </g>
            <g ref={(el) => { d.pupilR = el; }}>
              <circle cx={17} cy={-57} r={6.2} fill={a.eyes} />
              <circle cx={17} cy={-57} r={3.3} fill="#09090b" />
              <circle cx={19} cy={-59.5} r={1.8} fill="#ffffff" />
              <circle cx={15} cy={-55} r={0.9} fill="#ffffff" opacity={0.85} />
            </g>
            {/* Girl / Stylised Eyelash Tip */}
            {actor.species === "girl" && (
              <g stroke={stroke} strokeWidth={2.2} strokeLinecap="round">
                <line x1={-28} y1={-63} x2={-33} y2={-67} />
                <line x1={28} y1={-63} x2={33} y2={-67} />
              </g>
            )}

            {/* Nose */}
            {noseArt(a, style)}

            {/* Curved Tapered Eyebrows */}
            <g ref={(el) => { d.browL = el; }}>
              <path d="M -29 -77 Q -17 -82 -6 -77" fill="none" stroke={a.hair} strokeWidth={4.8} strokeLinecap="round" />
            </g>
            <g ref={(el) => { d.browR = el; }}>
              <path d="M 6 -77 Q 17 -82 29 -77" fill="none" stroke={a.hair} strokeWidth={4.8} strokeLinecap="round" />
            </g>

            {beardArt(a, style)}

            {/* Lip-Sync Mouth + Teeth + Tongue Layers */}
            <path ref={(el) => { d.mouth = el; }} d="M -13 -28 Q 0 -24 13 -28" fill="none" stroke="#2b1414" strokeWidth={3.2} strokeLinecap="round" />
            <path ref={(el) => { d.teeth = el; }} d="" fill="#ffffff" display="none" />
            <path ref={(el) => { d.tongue = el; }} d="" fill="#f43f5e" display="none" />

            {hairFront(a, style)}
            {glassesArt(a)}
            {hatArt(a, style)}
            {neckwearArt(a, style)}
          </g>

          {/* Near Arm in front of torso */}
          {limbArm("r", a, rf, style, actor.heldProp, actor.heldHand)}
        </g>
      </g>

      {/* Comic Hit Impact Burst */}
      <g ref={(el) => { d.hitSpark = el; }} className="hit-spark" display="none" transform="translate(0 -60)" style={{ pointerEvents: "none" }}>
        <polygon
          points="0,-54 14,-18 52,-36 26,0 54,26 18,16 28,54 0,24 -26,50 -16,16 -52,28 -24,0 -52,-32 -16,-16"
          fill="#facc15"
          stroke="#ef4444"
          strokeWidth={4}
        />
        <polygon
          points="0,-32 9,-11 32,-21 16,0 32,15 11,10 17,32 0,15 -17,30 -10,10 -32,16 -15,0 -32,-19 -10,-10"
          fill="#ffffff"
        />
      </g>
    </g>
  );
}

/* ---------------------------------------------------------------- */
/* Animals (Expressive Family-Guy / Sitcom / Cartoon Quality)       */
/* ---------------------------------------------------------------- */

function animalTailArt(sp: Species, body: string) {
  const ink = "#111827";
  if (sp === "bird") {
    return <path d="M 0 0 C -14 -8 -30 -16 -36 -6 C -40 2 -24 8 0 2 Z" fill={shadeHex(body, -0.15)} stroke={ink} strokeWidth={2.2} />;
  }
  if (sp === "rabbit") {
    return <circle cx={-6} cy={-4} r={11} fill="#ffffff" stroke={ink} strokeWidth={2} />;
  }
  if (sp === "bear" || sp === "panda") {
    return <circle cx={-6} cy={-2} r={9} fill={sp === "panda" ? "#111827" : body} stroke={ink} strokeWidth={2} />;
  }
  if (sp === "pig") {
    return <path d="M 0 0 Q -10 -8 -6 -18 Q -2 -26 -14 -20 Q -18 -14 -12 -8" fill="none" stroke={ink} strokeWidth={5} strokeLinecap="round" />;
  }
  if (sp === "fox") {
    return (
      <g>
        <path d="M 0 0 C -18 -8 -44 -14 -42 -36 C -40 -48 -24 -46 -18 -32 C -12 -18 -6 -8 2 -2 Z" fill={body} stroke={ink} strokeWidth={2.2} />
        <path d="M -30 -30 C -42 -32 -42 -36 -42 -36 C -40 -48 -24 -46 -22 -36 Z" fill="#fef3c7" />
      </g>
    );
  }
  if (sp === "dog") {
    return <path d="M 0 0 C -8 -12 -14 -26 -6 -38 C -2 -42 4 -38 2 -32 C -2 -22 0 -10 4 -2 Z" fill={body} stroke={ink} strokeWidth={2.2} />;
  }
  return <path d="M 0 0 C -12 -8 -20 -26 -14 -44 C -12 -50 -4 -48 -8 -38 C -12 -26 -4 -14 4 -2 Z" fill={body} stroke={ink} strokeWidth={2.2} strokeLinecap="round" />;
}

function animalLegArt(sp: Species, bodyColor: string, isFar: boolean) {
  const ink = "#111827";
  const col = isFar ? shadeHex(bodyColor, -0.18) : bodyColor;
  if (sp === "bird") {
    return (
      <g>
        <line x1={0} y1={0} x2={0} y2={38} stroke="#f59e0b" strokeWidth={4} strokeLinecap="round" />
        <path d="M -8 40 L 0 38 L 8 40 M 0 38 L 0 42" stroke="#f59e0b" strokeWidth={3} strokeLinecap="round" fill="none" />
      </g>
    );
  }
  return (
    <g>
      <path
        d="M -9 0 C -12 14 -10 26 -7 36 L -7 38 C -7 42 -2 44 8 44 C 13 44 14 40 12 36 L 9 24 C 8 14 7 4 5 0 Z"
        fill={col}
        stroke={ink}
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <line x1={1} y1={40} x2={1} y2={44} stroke={ink} strokeWidth={1.5} />
      <line x1={6} y1={40} x2={6} y2={44} stroke={ink} strokeWidth={1.5} />
    </g>
  );
}

function animalBodyArt(sp: Species, body: string, belly: string) {
  const ink = "#111827";
  if (sp === "bird") {
    return (
      <>
        <ellipse cx={2} cy={-48} rx={36} ry={26} fill={body} stroke={ink} strokeWidth={2.4} />
        <ellipse cx={16} cy={-42} rx={18} ry={18} fill={belly} opacity={0.92} />
        <path d="M -16 -56 C 2 -60 22 -52 14 -38 C 6 -28 -12 -36 -28 -42 C -34 -44 -26 -52 -16 -56 Z" fill={shadeHex(body, -0.1)} stroke={ink} strokeWidth={2} />
      </>
    );
  }
  if (sp === "rabbit") {
    return (
      <>
        <path d="M -44 -48 C -42 -66 -10 -68 18 -62 C 34 -58 42 -44 38 -34 C 32 -20 8 -24 -16 -24 C -36 -24 -46 -34 -44 -48 Z" fill={body} stroke={ink} strokeWidth={2.4} />
        <ellipse cx={12} cy={-38} rx={22} ry={14} fill={belly} opacity={0.9} />
      </>
    );
  }
  if (sp === "pig") {
    return (
      <>
        <ellipse cx={-2} cy={-46} rx={48} ry={28} fill={body} stroke={ink} strokeWidth={2.4} />
        <ellipse cx={2} cy={-38} rx={36} ry={16} fill={belly} opacity={0.85} />
      </>
    );
  }
  if (sp === "panda") {
    return (
      <>
        <ellipse cx={-2} cy={-48} rx={46} ry={27} fill="#ffffff" stroke={ink} strokeWidth={2.4} />
        <path d="M 8 -72 C 24 -70 42 -58 38 -32 C 34 -24 20 -22 14 -28 C 8 -36 10 -60 8 -72 Z" fill="#111827" />
        <path d="M -46 -54 C -48 -70 -26 -72 -20 -58 C -16 -46 -22 -24 -36 -24 C -46 -24 -48 -44 -46 -54 Z" fill="#111827" />
      </>
    );
  }
  if (sp === "bear") {
    return (
      <>
        <ellipse cx={-2} cy={-50} rx={50} ry={29} fill={body} stroke={ink} strokeWidth={2.4} />
        <ellipse cx={6} cy={-42} rx={34} ry={18} fill={belly} opacity={0.75} />
      </>
    );
  }
  return (
    <>
      <path d="M -44 -48 C -42 -64 -10 -66 18 -62 C 34 -58 44 -46 40 -34 C 34 -22 12 -26 -14 -26 C -34 -26 -46 -36 -44 -48 Z" fill={body} stroke={ink} strokeWidth={2.4} />
      <path d="M 8 -58 C 24 -55 36 -46 32 -36 C 28 -28 12 -28 0 -28 C 5 -38 6 -48 8 -58 Z" fill={belly} opacity={0.92} />
      {/* Pet Collar + Gold Tag */}
      {(sp === "dog" || sp === "cat") && (
        <g>
          <path d="M 24 -64 L 40 -46" stroke="#dc2626" strokeWidth={6} strokeLinecap="round" />
          <circle cx={40} cy={-44} r={4.5} fill="#facc15" stroke={ink} strokeWidth={1.5} />
        </g>
      )}
    </>
  );
}

function FigureAnimal({ actor, rf, d }: { actor: Actor2D; rf: RefFn; d: FigDom }) {
  const a = actor.app;
  const sp = actor.species;
  const ink = "#111827";
  const body = a.skin;
  const belly = a.hair;
  const ear = a.skin;
  const headX = 46;
  const headY = -86;
  const headR = sp === "bird" ? 19 : 25;

  const earArt = () => {
    if (sp === "rabbit") {
      return (
        <>
          <ellipse cx={headX - 8} cy={headY - 34} rx={7} ry={30} fill={ear} stroke={ink} strokeWidth={2.2} transform={`rotate(-6 ${headX - 8} ${headY - 34})`} />
          <ellipse cx={headX - 8} cy={headY - 32} rx={3.5} ry={20} fill="#f9a8d4" transform={`rotate(-6 ${headX - 8} ${headY - 32})`} />
          <ellipse cx={headX + 10} cy={headY - 34} rx={7} ry={30} fill={ear} stroke={ink} strokeWidth={2.2} transform={`rotate(8 ${headX + 10} ${headY - 34})`} />
          <ellipse cx={headX + 10} cy={headY - 32} rx={3.5} ry={20} fill="#f9a8d4" transform={`rotate(8 ${headX + 10} ${headY - 32})`} />
        </>
      );
    }
    if (sp === "bird") {
      return <path d={`M ${headX - 4} ${headY - 18} Q ${headX - 12} ${headY - 34} ${headX + 2} ${headY - 26}`} stroke={body} strokeWidth={4} strokeLinecap="round" fill="none" />;
    }
    if (sp === "bear") {
      return (
        <>
          <circle cx={headX - 16} cy={headY - 22} r={11} fill={ear} stroke={ink} strokeWidth={2.2} />
          <circle cx={headX - 16} cy={headY - 22} r={5.5} fill={belly} opacity={0.7} />
          <circle cx={headX + 16} cy={headY - 22} r={11} fill={ear} stroke={ink} strokeWidth={2.2} />
          <circle cx={headX + 16} cy={headY - 22} r={5.5} fill={belly} opacity={0.7} />
        </>
      );
    }
    if (sp === "panda") {
      return (
        <>
          <circle cx={headX - 16} cy={headY - 22} r={11} fill="#111827" stroke={ink} strokeWidth={2} />
          <circle cx={headX + 16} cy={headY - 22} r={11} fill="#111827" stroke={ink} strokeWidth={2} />
        </>
      );
    }
    if (sp === "dog") {
      return (
        <>
          <path d={`M ${headX - 14} ${headY - 12} C ${headX - 24} ${headY + 12} ${headX - 10} ${headY + 24} ${headX - 2} ${headY + 10} Z`} fill={shadeHex(ear, -0.15)} stroke={ink} strokeWidth={2.2} />
          <path d={`M ${headX + 12} ${headY - 12} C ${headX + 24} ${headY + 12} ${headX + 16} ${headY + 26} ${headX + 6} ${headY + 10} Z`} fill={ear} stroke={ink} strokeWidth={2.2} />
        </>
      );
    }
    if (sp === "pig") {
      return (
        <>
          <polygon points={`${headX - 18},${headY - 10} ${headX - 10},${headY - 30} ${headX - 2},${headY - 14}`} fill={ear} stroke={ink} strokeWidth={2} />
          <polygon points={`${headX + 6},${headY - 14} ${headX + 16},${headY - 30} ${headX + 22},${headY - 8}`} fill={ear} stroke={ink} strokeWidth={2} />
        </>
      );
    }
    if (sp === "fox") {
      return (
        <>
          <polygon points={`${headX - 18},${headY - 10} ${headX - 10},${headY - 42} ${headX + 2},${headY - 14}`} fill="#111827" stroke={ink} strokeWidth={2} />
          <polygon points={`${headX - 15},${headY - 12} ${headX - 10},${headY - 36} ${headX},${headY - 15}`} fill="#fef3c7" />
          <polygon points={`${headX + 8},${headY - 12} ${headX + 20},${headY - 42} ${headX + 26},${headY - 10}`} fill="#111827" stroke={ink} strokeWidth={2} />
          <polygon points={`${headX + 11},${headY - 13} ${headX + 19},${headY - 36} ${headX + 24},${headY - 12}`} fill="#fef3c7" />
        </>
      );
    }
    return (
      <>
        <polygon points={`${headX - 18},${headY - 12} ${headX - 10},${headY - 40} ${headX + 2},${headY - 16}`} fill={ear} stroke={ink} strokeWidth={2.2} strokeLinejoin="round" />
        <polygon points={`${headX - 14},${headY - 15} ${headX - 10},${headY - 33} ${headX - 1},${headY - 17}`} fill="#f472b6" />
        <polygon points={`${headX + 8},${headY - 14} ${headX + 20},${headY - 40} ${headX + 26},${headY - 12}`} fill={ear} stroke={ink} strokeWidth={2.2} strokeLinejoin="round" />
        <polygon points={`${headX + 11},${headY - 16} ${headX + 19},${headY - 33} ${headX + 23},${headY - 14}`} fill="#f472b6" />
      </>
    );
  };

  const snoutArt = () => {
    if (sp === "bird") return null;
    if (sp === "pig") {
      return (
        <>
          <ellipse cx={headX + 18} cy={headY + 8} rx={11} ry={8} fill="#f472b6" stroke={ink} strokeWidth={2} />
          <circle cx={headX + 15} cy={headY + 8} r={2.5} fill="#9d174d" />
          <circle cx={headX + 21} cy={headY + 8} r={2.5} fill="#9d174d" />
        </>
      );
    }
    if (sp === "rabbit") {
      return (
        <>
          <ellipse cx={headX + 14} cy={headY + 8} rx={10} ry={7} fill="#ffffff" stroke={ink} strokeWidth={1.6} />
          <polygon points={`${headX + 17},${headY + 5} ${headX + 23},${headY + 5} ${headX + 20},${headY + 9}`} fill="#f472b6" />
        </>
      );
    }
    if (sp === "fox") {
      return (
        <>
          <polygon points={`${headX + 8},${headY + 2} ${headX + 34},${headY + 8} ${headX + 8},${headY + 16}`} fill={belly} stroke={ink} strokeWidth={1.8} />
          <circle cx={headX + 33} cy={headY + 8} r={3.5} fill="#111827" />
        </>
      );
    }
    if (sp === "panda") {
      return (
        <>
          <ellipse cx={headX + 14} cy={headY + 8} rx={11} ry={8} fill="#ffffff" />
          <ellipse cx={headX + 20} cy={headY + 5} rx={5} ry={3.5} fill="#111827" />
        </>
      );
    }
    if (sp === "bear") {
      return (
        <>
          <ellipse cx={headX + 14} cy={headY + 8} rx={13} ry={10} fill={belly} stroke={ink} strokeWidth={1.8} />
          <ellipse cx={headX + 20} cy={headY + 5} rx={6} ry={4.5} fill="#111827" />
        </>
      );
    }
    if (sp === "dog") {
      return (
        <>
          <ellipse cx={headX + 14} cy={headY + 8} rx={13} ry={9.5} fill={belly} stroke={ink} strokeWidth={1.8} />
          <ellipse cx={headX + 21} cy={headY + 5} rx={5.5} ry={4.2} fill="#1f2937" />
          <circle cx={headX + 22.5} cy={headY + 3.5} r={1.3} fill="#ffffff" opacity={0.7} />
        </>
      );
    }
    return (
      <>
        <ellipse cx={headX + 14} cy={headY + 8} rx={11} ry={7.5} fill={belly} stroke={ink} strokeWidth={1.6} />
        <polygon points={`${headX + 17},${headY + 5} ${headX + 23},${headY + 5} ${headX + 20},${headY + 9}`} fill="#f472b6" />
        <line x1={headX + 16} y1={headY + 6} x2={headX + 38} y2={headY + 2} stroke="rgba(17,24,39,0.55)" strokeWidth={1.5} />
        <line x1={headX + 16} y1={headY + 8} x2={headX + 40} y2={headY + 8} stroke="rgba(17,24,39,0.55)" strokeWidth={1.5} />
        <line x1={headX + 16} y1={headY + 10} x2={headX + 37} y2={headY + 14} stroke="rgba(17,24,39,0.55)" strokeWidth={1.5} />
      </>
    );
  };

  return (
    <>
      <g ref={rf("tail")} transform="translate(-44 -48)">
        {animalTailArt(sp, body)}
      </g>
      <g ref={rf("bLeg2")} transform="translate(-28 -42)">
        {animalLegArt(sp, body, true)}
      </g>
      <g ref={rf("fLeg2")} transform="translate(32 -42)">
        {animalLegArt(sp, body, true)}
      </g>
      <g ref={rf("body")}>
        {animalBodyArt(sp, body, belly)}
      </g>
      <g ref={rf("head")}>
        {earArt()}
        <circle cx={headX} cy={headY} r={headR} fill={body} stroke={ink} strokeWidth={2.4} />
        {snoutArt()}
        {sp === "panda" && (
          <>
            <ellipse cx={headX - 6} cy={headY - 4} rx={8} ry={10} fill="#111827" transform={`rotate(-15 ${headX - 6} ${headY - 4})`} />
            <ellipse cx={headX + 12} cy={headY - 4} rx={8} ry={10} fill="#111827" transform={`rotate(15 ${headX + 12} ${headY - 4})`} />
          </>
        )}
        <ellipse ref={(el) => { d.eyeL = el; }} cx={headX - 5} cy={headY - 4} rx={6.8} ry={7.2} fill="#ffffff" stroke={ink} strokeWidth={2} />
        <ellipse ref={(el) => { d.eyeR = el; }} cx={headX + 12} cy={headY - 4} rx={6.8} ry={7.2} fill="#ffffff" stroke={ink} strokeWidth={2} />
        <g ref={(el) => { d.pupilL = el; }}>
          <circle cx={headX - 5} cy={headY - 4} r={3.8} fill={a.eyes} />
          <circle cx={headX - 5} cy={headY - 4} r={2} fill="#09090b" />
          <circle cx={headX - 3.5} cy={headY - 5.5} r={1.4} fill="#ffffff" />
        </g>
        <g ref={(el) => { d.pupilR = el; }}>
          <circle cx={headX + 12} cy={headY - 4} r={3.8} fill={a.eyes} />
          <circle cx={headX + 12} cy={headY - 4} r={2} fill="#09090b" />
          <circle cx={headX + 13.5} cy={headY - 5.5} r={1.4} fill="#ffffff" />
        </g>
        {sp !== "bird" && (
          <>
            <g ref={(el) => { d.browL = el; }}>
              <path d={`M ${headX - 11} ${headY - 13} Q ${headX - 5} ${headY - 16} ${headX + 1} ${headY - 13}`} fill="none" stroke={ink} strokeWidth={2.6} strokeLinecap="round" />
            </g>
            <g ref={(el) => { d.browR = el; }}>
              <path d={`M ${headX + 6} ${headY - 13} Q ${headX + 12} ${headY - 16} ${headX + 18} ${headY - 13}`} fill="none" stroke={ink} strokeWidth={2.6} strokeLinecap="round" />
            </g>
          </>
        )}
        <path
          ref={(el) => { d.mouth = el; }}
          d={
            sp === "bird"
              ? `M ${headX + 14} ${headY - 2} L ${headX + 34} ${headY + 5} L ${headX + 14} ${headY + 10} Z`
              : `M ${headX + 10} ${headY + 16} Q ${headX + 16} ${headY + 19} ${headX + 22} ${headY + 16}`
          }
          fill={sp === "bird" ? "#f59e0b" : "none"}
          stroke={ink}
          strokeWidth={sp === "bird" ? 2 : 2.4}
          strokeLinecap="round"
        />
      </g>
      <g ref={rf("bLeg")} transform="translate(-36 -42)">
        {animalLegArt(sp, body, false)}
      </g>
      <g ref={rf("fLeg")} transform="translate(24 -42)">
        {animalLegArt(sp, body, false)}
      </g>
    </>
  );
}

/* ---------------------------------------------------------------- */
/* Frame driver                                                     */
/* ---------------------------------------------------------------- */

function applyFace(d: FigDom, s: NonNullable<ActorFrame["face"]>) {
  if (isAnimal(d.species)) {
    const headX = 46;
    const headY = -86;
    const isBird = d.species === "bird";

    const ryL = Math.max(0.8, (isBird ? 6 : 7.2) * (1 - s.blinkL) * (1 + s.wide * 0.3));
    const ryR = Math.max(0.8, (isBird ? 6 : 7.2) * (1 - s.blinkR) * (1 + s.wide * 0.3));
    d.eyeL?.setAttribute("ry", String(ryL));
    d.eyeR?.setAttribute("ry", String(ryR));

    const lookX = s.lookX * 2.2;
    const lookY = s.lookY * 2.2;
    d.pupilL?.setAttribute("transform", `translate(${lookX} ${lookY})`);
    d.pupilR?.setAttribute("transform", `translate(${lookX} ${lookY})`);

    const tilt = (s.angry * 0.45 - s.frown * 0.3) * 57.3;
    const lift = -s.browUp * 5;
    d.browL?.setAttribute("transform", `translate(0 ${lift}) rotate(${tilt} ${headX - 5} ${headY - 14})`);
    d.browR?.setAttribute("transform", `translate(0 ${lift}) rotate(${-tilt} ${headX + 12} ${headY - 14})`);

    if (isBird) {
      const open = s.jaw * 7 + (s.talk ? 4 : 0);
      d.mouth?.setAttribute("d", `M ${headX + 14} ${headY - 2} L ${headX + 34} ${headY + 5 + open} L ${headX + 14} ${headY + 10} Z`);
      d.mouth?.setAttribute("fill", "#f59e0b");
      d.mouth?.setAttribute("stroke", "#111827");
    } else {
      const mx = headX + 16;
      const my = headY + 16;
      const cy = my - s.smile * 2 + s.frown * 2;
      const top = cy + s.smile * 3;
      const bot = cy + 2 + s.jaw * 10 + s.wide * 4;
      d.mouth?.setAttribute("d", `M ${mx - 6} ${cy} Q ${mx} ${top} ${mx + 6} ${cy} Q ${mx} ${bot} ${mx - 6} ${cy} Z`);
      d.mouth?.setAttribute("fill", s.jaw > 0.12 ? "#991b1b" : "none");
      d.mouth?.setAttribute("stroke", "#111827");
      d.mouth?.setAttribute("stroke-width", "2.4");
    }
  } else {
    const ryL = String(Math.max(1.2, 13 * (1 - s.blinkL) * (1 + s.wide * 0.32)));
    const ryR = String(Math.max(1.2, 13 * (1 - s.blinkR) * (1 + s.wide * 0.32)));
    d.eyeL?.setAttribute("ry", ryL);
    d.eyeR?.setAttribute("ry", ryR);
    const look = `translate(${s.lookX * 2.4} ${s.lookY * 2.4})`;
    d.pupilL?.setAttribute("transform", look);
    d.pupilR?.setAttribute("transform", look);

    const tilt = (s.angry * 0.45 - s.frown * 0.3) * 57.3;
    const lift = -s.browUp * 6;
    d.browL?.setAttribute("transform", `translate(0 ${lift}) rotate(${tilt} -17 -78)`);
    d.browR?.setAttribute("transform", `translate(0 ${lift}) rotate(${-tilt} 17 -78)`);

    const cy = -28 - s.smile * 2 + s.frown * 3;
    const isTalking = !!s.talk || s.jaw > 0.12;
    if (isTalking) {
      const v = s.viseme ?? Math.floor((s.jaw * 10) % 4);
      if (v === 1) {
        // Rounded "Oh / Oo" viseme
        d.mouth?.setAttribute("d", `M -7 ${cy - 4} Q 0 ${cy - 8} 7 ${cy - 4} Q 9 ${cy + 5} 7 ${cy + 11} Q 0 ${cy + 14} -7 ${cy + 11} Q -9 ${cy + 5} -7 ${cy - 4} Z`);
        d.teeth?.setAttribute("display", "none");
        d.tongue?.setAttribute("display", "inline");
        d.tongue?.setAttribute("d", `M -4 ${cy + 7} Q 0 ${cy + 4} 4 ${cy + 7} Q 0 ${cy + 12} -4 ${cy + 7} Z`);
      } else if (v === 2) {
        // Wide "Ah" viseme with upper teeth & pink tongue
        const bot = cy + 6 + Math.max(0.3, s.jaw) * 18;
        d.mouth?.setAttribute("d", `M -14 ${cy - 2} Q 0 ${cy - 4} 14 ${cy - 2} Q 11 ${bot} 0 ${bot} Q -11 ${bot} -14 ${cy - 2} Z`);
        d.teeth?.setAttribute("display", "inline");
        d.teeth?.setAttribute("d", `M -11 ${cy - 1} L 11 ${cy - 1} L 9 ${cy + 4} L -9 ${cy + 4} Z`);
        d.tongue?.setAttribute("display", "inline");
        d.tongue?.setAttribute("d", `M -7 ${bot - 3} Q 0 ${bot - 9} 7 ${bot - 3} Q 0 ${bot + 1} -7 ${bot - 3} Z`);
      } else if (v === 3) {
        // Wide "Ee / Smile" teeth viseme
        d.mouth?.setAttribute("d", `M -15 ${cy - 2} Q 0 ${cy - 4} 15 ${cy - 2} Q 12 ${cy + 9} 0 ${cy + 9} Q -12 ${cy + 9} -15 ${cy - 2} Z`);
        d.teeth?.setAttribute("display", "inline");
        d.teeth?.setAttribute("d", `M -13 ${cy - 1} L 13 ${cy - 1} L 10 ${cy + 6} L -10 ${cy + 6} Z`);
        d.tongue?.setAttribute("display", "none");
      } else {
        const top = cy - 2 + s.smile * 7;
        const bot = top + Math.max(5, s.jaw * 16);
        d.mouth?.setAttribute("d", `M -12 ${cy} Q 0 ${top} 12 ${cy} Q 0 ${bot} -12 ${cy} Z`);
        d.teeth?.setAttribute("display", "inline");
        d.teeth?.setAttribute("d", `M -9 ${cy} L 9 ${cy} L 7 ${cy + 3.5} L -7 ${cy + 3.5} Z`);
        d.tongue?.setAttribute("display", "none");
      }
      d.mouth?.setAttribute("fill", "#68131a");
      d.mouth?.setAttribute("stroke", "#111827");
      d.mouth?.setAttribute("stroke-width", "2.6");
    } else if (s.smile > 0.35 && s.frown < 0.2) {
      // Closed/cheery smile with upper teeth glint when wide
      const bot = cy + 6 + s.smile * 6;
      d.mouth?.setAttribute("d", `M -13 ${cy - 1} Q 0 ${cy + 1} 13 ${cy - 1} Q 8 ${bot} 0 ${bot} Q -8 ${bot} -13 ${cy - 1} Z`);
      d.mouth?.setAttribute("fill", "#ffffff");
      d.mouth?.setAttribute("stroke", "#111827");
      d.mouth?.setAttribute("stroke-width", "2.4");
      d.teeth?.setAttribute("display", "none");
      d.tongue?.setAttribute("display", "none");
    } else {
      const top = cy - 1 + s.smile * 9 - s.frown * 9;
      const bot = top + s.jaw * 24 + s.wide * 6;
      d.mouth?.setAttribute("d", `M -12 ${cy} Q 0 ${top} 12 ${cy} Q 0 ${bot} -12 ${cy} Z`);
      d.mouth?.setAttribute("fill", s.jaw > 0.12 || s.wide > 0.3 ? "#68131a" : "none");
      d.mouth?.setAttribute("stroke", "#111827");
      d.mouth?.setAttribute("stroke-width", "3.2");
      d.teeth?.setAttribute("display", "none");
      d.tongue?.setAttribute("display", "none");
    }
  }
}

export function applyFigure(d: FigDom, f: ActorFrame, groundY: number, scale: number, rotation = 0) {
  if (f.hidden) {
    if (d.outer) d.outer.setAttribute("display", "none");
    if (d.bubble) d.bubble.setAttribute("display", "none");
    if (d.hitSpark) d.hitSpark.setAttribute("display", "none");
    return;
  }
  if (d.outer) {
    d.outer.removeAttribute("display");
    const rot = rotation || (f.rotation ?? 0);
    const rotStr = rot ? ` rotate(${rot})` : "";
    d.outer.setAttribute("transform", `translate(${f.x} ${groundY}) scale(${scale * f.facing} ${scale})${rotStr}`);
  }

  if (d.hitSpark) {
    if (f.hitFx) d.hitSpark.removeAttribute("display");
    else d.hitSpark.setAttribute("display", "none");
  }

  if (isAnimal(d.species)) {
    const g = f.gait;
    const speed = f.speedMs;
    const ph = g * Math.PI * 2;
    const moving = speed > 0.18;
    const swing = moving ? Math.min(1, speed / 3.6) : 0;
    const s1 = Math.sin(ph) * 26 * swing;
    const s2 = Math.sin(ph + Math.PI) * 26 * swing;

    d.bones.bLeg?.setAttribute("transform", `translate(-36 -42) rotate(${s2})`);
    d.bones.bLeg2?.setAttribute("transform", `translate(-28 -42) rotate(${s2 * 0.85})`);
    d.bones.fLeg?.setAttribute("transform", `translate(24 -42) rotate(${s1})`);
    d.bones.fLeg2?.setAttribute("transform", `translate(32 -42) rotate(${s1 * 0.85})`);

    const bob = moving ? Math.abs(Math.sin(ph * 2)) * 3 * swing : Math.sin(f.t * 1.5) * 1.2;
    d.bones.body?.setAttribute("transform", `translate(0 ${bob}) rotate(${moving ? Math.sin(ph) * 2 : 0})`);
    d.bones.head?.setAttribute(
      "transform",
      `translate(0 ${bob * 0.6 + (moving ? Math.sin(ph + 1) * 2.5 * swing : Math.sin(f.t * 1.5) * 1.5)}) rotate(${Math.sin(f.t * 0.8) * 3})`,
    );

    const wag = Math.sin(f.t * 4.5) * 18 + (moving ? Math.sin(ph) * 16 : 0);
    d.bones.tail?.setAttribute("transform", `translate(-44 -48) rotate(${wag})`);
    applyFace(d, f.face);
  } else {
    for (const name of Object.keys(BONE_AT)) {
      const el = d.bones[name];
      if (!el) continue;
      const at = BONE_AT[name];
      const y = name === "hips" ? at[1] + f.py : at[1];
      const ang = name === "hips" ? 0 : f.angles[name] ?? 0;
      el.setAttribute("transform", `translate(${at[0]} ${y}) rotate(${deg(ang)})`);
    }
    applyFace(d, f.face);
  }

  if (d.bubble && d.bubbleText && d.bubbleRect) {
    const top = d.species === "bird" || isAnimal(d.species) ? -180 : HEAD_TOP + (d.species === "girl" ? 6 : 0);
    if (f.bubble) {
      const isCallout = f.bubbleStyle === "callout";
      const txt = isCallout ? f.bubble.toUpperCase() : f.bubble;
      const w = Math.min(560, 48 + txt.length * 13);
      d.bubble.setAttribute("display", "inline");
      d.bubble.setAttribute("transform", `translate(${f.x} ${groundY + top * scale - (isCallout ? 54 : 24)})`);
      d.bubbleRect.setAttribute("x", String(-w / 2));
      d.bubbleRect.setAttribute("width", String(w));
      d.bubbleRect.setAttribute("rx", isCallout ? "22" : "16");
      d.bubbleRect.setAttribute("fill", isCallout ? "rgba(15, 23, 42, 0.94)" : "#ffffff");
      d.bubbleRect.setAttribute("stroke", isCallout ? "rgba(255, 255, 255, 0.35)" : "#111827");
      d.bubbleRect.setAttribute("stroke-width", isCallout ? "2" : "3");
      d.bubbleText.setAttribute("fill", isCallout ? "#f8fafc" : "#111827");
      d.bubbleText.textContent = txt;
      if (d.bubbleLine && d.bubbleDot) {
        d.bubbleLine.setAttribute("display", isCallout ? "inline" : "none");
        d.bubbleDot.setAttribute("display", isCallout ? "inline" : "none");
      }
    } else {
      d.bubble.setAttribute("display", "none");
    }
  }
}

/* ---------------------------------------------------------------- */
/* React figure                                                     */
/* ---------------------------------------------------------------- */

function FigureCreature({ actor, rf, d }: { actor: Actor2D; rf: RefFn; d: FigDom }) {
  const cr = actor.creature;
  if (!cr) return null;

  const faceTag = cr.tags.find((t) => t.type === "face");
  const trunkTag = cr.tags.find((t) => t.type === "trunk");
  const tailTag = cr.tags.find((t) => t.type === "tail");
  const earTag = cr.tags.find((t) => t.type === "ear");

  const W = 220;
  const H = 160;
  const ox = -W * 0.5;
  const oy = -H;

  return (
    <>
      <g ref={rf("bLeg2")} transform="translate(-40 -40)">
        <rect x={-8} y={0} width={16} height={42} rx={6} fill="rgba(0,0,0,0.3)" />
      </g>
      <g ref={rf("fLeg2")} transform="translate(40 -40)">
        <rect x={-8} y={0} width={16} height={42} rx={6} fill="rgba(0,0,0,0.3)" />
      </g>
      <image href={cr.drawingUrl} x={ox} y={oy} width={W} height={H} preserveAspectRatio="xMidYMid meet" />
      {tailTag && (
        <g ref={rf("tail")} transform={`translate(${ox + tailTag.x * W} ${oy + tailTag.y * H})`}>
          <line x1={0} y1={0} x2={-18} y2={24} stroke="#334155" strokeWidth={5} strokeLinecap="round" />
        </g>
      )}
      <g ref={rf("bLeg")} transform="translate(-48 -40)">
        <rect x={-9} y={0} width={18} height={44} rx={6} fill="#475569" stroke="#1e293b" strokeWidth={2} />
      </g>
      <g ref={rf("fLeg")} transform="translate(32 -40)">
        <rect x={-9} y={0} width={18} height={44} rx={6} fill="#475569" stroke="#1e293b" strokeWidth={2} />
      </g>
      {faceTag && (
        <g transform={`translate(${ox + faceTag.x * W} ${oy + faceTag.y * H})`}>
          <ellipse ref={(el) => { d.eyeL = el; }} cx={-6} cy={0} rx={4.5} ry={4.5} fill="#ffffff" stroke="#1e293b" strokeWidth={1.5} />
          <ellipse ref={(el) => { d.eyeR = el; }} cx={8} cy={-2} rx={4.5} ry={4.5} fill="#ffffff" stroke="#1e293b" strokeWidth={1.5} />
          <circle ref={(el) => { d.pupilL = el; }} cx={-5.5} cy={0} r={2} fill="#1e293b" />
          <circle ref={(el) => { d.pupilR = el; }} cx={8.5} cy={-2} r={2} fill="#1e293b" />
          <path ref={(el) => { d.mouth = el; }} d="M -4 8 Q 2 12 8 8" fill="none" stroke="#1e293b" strokeWidth={2} strokeLinecap="round" />
        </g>
      )}
      {trunkTag && (
        <g ref={rf("head")} transform={`translate(${ox + trunkTag.x * W} ${oy + trunkTag.y * H})`}>
          <path d="M 0 0 Q 18 12 14 36 Q 10 44 2 40" fill="none" stroke="#64748b" strokeWidth={10} strokeLinecap="round" />
        </g>
      )}
      {earTag && (
        <g transform={`translate(${ox + earTag.x * W} ${oy + earTag.y * H})`}>
          <ellipse cx={0} cy={6} rx={16} ry={22} fill="#94a3b8" stroke="#475569" strokeWidth={2.5} opacity={0.9} />
        </g>
      )}
    </>
  );
}

export function Figure2D({
  actor,
  selected,
  onDown,
}: {
  actor: Actor2D;
  selected: boolean;
  onDown: (e: RPointerEvent<SVGGElement>) => void;
}) {
  const dom = useRef<FigDom>(emptyDom(actor.species));
  const d = dom.current;

  useEffect(() => {
    figRegistry.set(actor.id, d);
    return () => {
      if (figRegistry.get(actor.id) === d) figRegistry.delete(actor.id);
    };
  }, [actor.id, d]);

  const animal = isAnimal(actor.species);
  const rf: RefFn = (k) => (el) => {
    d.bones[k] = el;
  };

  return (
    <>
      <g ref={(el) => { d.outer = el; }} data-actor={actor.id} onPointerDown={onDown} style={{ cursor: "grab" }}>
        <ellipse cx={0} cy={3} rx={animal ? 74 : 74} ry={11} fill="rgba(0,0,0,0.26)" />
        {selected && <ellipse cx={0} cy={3} rx={92} ry={18} fill="none" stroke="#e87d0d" strokeWidth={3} strokeDasharray="8 6" />}
        {actor.species === "creature" && actor.creature ? (
          <FigureCreature actor={actor} rf={rf} d={d} />
        ) : animal ? (
          <FigureAnimal actor={actor} rf={rf} d={d} />
        ) : (
          <FigureHuman actor={actor} rf={rf} d={d} />
        )}
      </g>
      <g ref={(el) => { d.bubble = el; }} display="none" style={{ pointerEvents: "none" }}>
        <line ref={(el) => { d.bubbleLine = el; }} x1={0} y1={6} x2={0} y2={48} stroke="#ffffff" strokeWidth={2.5} display="none" />
        <circle ref={(el) => { d.bubbleDot = el; }} cx={0} cy={48} r={5} fill="#facc15" stroke="#111827" strokeWidth={1.5} display="none" />
        <rect ref={(el) => { d.bubbleRect = el; }} x={-100} y={-40} width={200} height={46} rx={16} fill="#ffffff" stroke="#111827" strokeWidth={3} />
        <text
          ref={(el) => { d.bubbleText = el; }}
          x={0}
          y={-17}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={22}
          fontWeight={800}
          fill="#111827"
          fontFamily="Inter, Arial, sans-serif"
        />
      </g>
    </>
  );
}

export { isChild };

export function CharacterPreviewSVG({
  app: a,
  species = "human",
  heldProp,
  creatureDrawing,
  className = "h-28 w-24",
}: {
  app: Appearance;
  species?: Species;
  heldProp?: number;
  creatureDrawing?: string;
  className?: string;
}) {
  const prevPatId = useRef(`prev-pat-${Math.random().toString(36).slice(2, 7)}`).current;

  if (species === "creature") {
    return (
      <div className={`flex flex-col items-center justify-center rounded-lg bg-black/40 p-2 ${className}`}>
        {creatureDrawing ? (
          <img src={creatureDrawing} alt="Creature" className="h-16 w-20 object-contain" />
        ) : (
          <span className="text-4xl">🐘</span>
        )}
        <span className="mt-1 text-[11px] font-semibold text-cyan-300">Custom Animal</span>
      </div>
    );
  }

  if (species !== "human" && species !== "girl") {
    return (
      <div className={`flex flex-col items-center justify-center rounded-lg bg-black/40 p-2 ${className}`}>
        <span className="text-4xl">
          {species === "cat" ? "🐱" : species === "dog" ? "🐶" : species === "bird" ? "🐦" : species === "rabbit" ? "🐰" : species === "fox" ? "🦊" : species === "bear" ? "🐻" : species === "pig" ? "🐷" : species === "panda" ? "🐼" : "🐘"}
        </span>
        <span className="mt-1 text-[11px] font-semibold capitalize text-slate-300">{species}</span>
      </div>
    );
  }

  const style: ArtStyle2D = a.artStyle ?? "tv";
  const { stroke, w } = inkOf(style);
  const isDress = [1, 2, 3, 6].includes(a.outfit ?? (a.dress ? 1 : 0));
  const baseDressCol = a.outfitColor || a.dressColor || a.shirt;
  const dressCol = a.dressImage ? `url(#${prevPatId})` : baseDressCol;
  const accentCol = a.accentColor || "#facc15";
  const torsoCol = a.dressImage ? `url(#${prevPatId})` : isDress ? dressCol : a.shirt;
  const bw = a.build || 1;

  return (
    <svg viewBox="-85 -195 170 280" className={`overflow-visible rounded-lg bg-black/40 ${className}`}>
      {a.dressImage && (
        <defs>
          <pattern id={prevPatId} patternUnits="userSpaceOnUse" width={140} height={186} x={-70} y={-118}>
            <rect x={0} y={0} width={140} height={186} fill={baseDressCol} />
            <image href={a.dressImage} x={0} y={0} width={140} height={186} preserveAspectRatio="xMidYMid slice" />
          </pattern>
        </defs>
      )}
      <ellipse cx={0} cy={76} rx={44} ry={8} fill="rgba(0,0,0,0.3)" />

      {/* Legs & Shoes */}
      {[-18, 18].map((lx, idx) => (
        <g key={idx} transform={`translate(${lx} -10)`}>
          <path d="M -11 0 L 11 0 L 9 72 L -9 72 Z" fill={isDress || a.bottomCut === 1 ? a.skin : a.pants} stroke={stroke} strokeWidth={w * 0.9} />
          {a.bottomCut === 1 && <path d="M -11 0 L 11 0 L 10 26 L -10 26 Z" fill={a.pants} stroke={stroke} strokeWidth={w * 0.9} />}
          <path d="M -11 72 L 16 72 C 20 75 21 82 17 83 L -12 83 Z" fill={a.shoes} stroke={stroke} strokeWidth={w * 0.9} />
          <rect x={-12} y={81} width={31} height={4} rx={1.5} fill="#f8fafc" stroke={stroke} strokeWidth={1.2} />
        </g>
      ))}

      <g>{outfitHipsArt(a, dressCol, accentCol, style, true)}</g>

      {/* Torso */}
      <g>
        <path
          d={`M ${-42 * bw} -106 C ${-42 * bw} -120 -20 -122 0 -122 C 20 -122 ${42 * bw} -120 ${42 * bw} -106 L ${34 * bw} -4 C ${34 * bw} 5 ${-34 * bw} 5 ${-34 * bw} -4 Z`}
          fill={torsoCol}
          stroke={stroke}
          strokeWidth={w}
        />
        {outfitTorsoArt(a, baseDressCol, accentCol, style)}
      </g>

      {/* Arms */}
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${side * 44 * bw} -106)`}>
          <path d="M -9 0 C -9 -6 9 -6 9 0 L 7 46 L -7 46 Z" fill={a.outfit === 2 ? a.skin : isDress ? dressCol : a.shirt} stroke={stroke} strokeWidth={w * 0.9} />
          <path d="M -6.5 46 L 6.5 46 L 5 88 L -5 88 Z" fill={a.skin} stroke={stroke} strokeWidth={w * 0.9} />
          <circle cx={0} cy={92} r={8.5} fill={a.skin} stroke={stroke} strokeWidth={w * 0.9} />
          {side === 1 && heldProp !== undefined && heldProp !== null && heldProp >= 0 && (
            <g transform="translate(0 92) scale(0.36)" style={{ pointerEvents: "none" }}>
              <ObjectArt family={heldProp} pal={OBJECT_PALETTES[heldProp % OBJECT_PALETTES.length]} variant={1} />
            </g>
          )}
        </g>
      ))}

      {/* Neck & Head */}
      <rect x={-10} y={-136} width={20} height={20} rx={6} fill={shadeHex(a.skin, -0.14)} stroke={stroke} strokeWidth={w * 0.85} />
      <g transform="translate(0 -120)">
        {hairBack(a, style)}
        <ellipse cx={-44} cy={-50} rx={8} ry={11} fill={shadeHex(a.skin, -0.12)} stroke={stroke} strokeWidth={w * 0.85} />
        <ellipse cx={44} cy={-50} rx={8} ry={11} fill={a.skin} stroke={stroke} strokeWidth={w * 0.85} />
        <path
          d={
            style === "cutout"
              ? "M -46 -54 A 46 44 0 1 1 46 -54 A 46 44 0 1 1 -46 -54 Z"
              : "M -44 -56 C -46 -98 46 -98 44 -56 C 44 -20 26 -2 0 -1 C -26 -2 -44 -20 -44 -56 Z"
          }
          fill={a.skin}
          stroke={stroke}
          strokeWidth={w}
        />
        <ellipse cx={-16} cy={-54} rx={10} ry={11.5} fill="#ffffff" stroke={stroke} strokeWidth={2} />
        <ellipse cx={16} cy={-54} rx={10} ry={11.5} fill="#ffffff" stroke={stroke} strokeWidth={2} />
        <circle cx={-16} cy={-54} r={5.4} fill={a.eyes} />
        <circle cx={16} cy={-54} r={5.4} fill={a.eyes} />
        <circle cx={-16} cy={-54} r={2.8} fill="#09090b" />
        <circle cx={16} cy={-54} r={2.8} fill="#09090b" />
        <circle cx={-14} cy={-56} r={1.6} fill="#ffffff" />
        <circle cx={18} cy={-56} r={1.6} fill="#ffffff" />
        {noseArt(a, style)}
        <path d="M -26 -72 Q -16 -77 -6 -72" fill="none" stroke={a.hair} strokeWidth={4.2} strokeLinecap="round" />
        <path d="M 6 -72 Q 16 -77 26 -72" fill="none" stroke={a.hair} strokeWidth={4.2} strokeLinecap="round" />
        {beardArt(a, style)}
        <path d="M -11 -27 Q 0 -22 11 -27" fill="none" stroke="#111827" strokeWidth={2.8} strokeLinecap="round" />
        {hairFront(a, style)}
        {glassesArt(a)}
        {hatArt(a, style)}
        {neckwearArt(a, style)}
      </g>
    </svg>
  );
}
