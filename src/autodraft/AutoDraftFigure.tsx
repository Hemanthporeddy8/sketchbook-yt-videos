import { forwardRef, type PointerEvent as RPointerEvent } from "react";
import { Figure2D } from "../twod/rig2d";
import type { Actor2D, Appearance } from "../twod/types2d";
import type { AutoDraftAnimationItem, AutoDraftPreset, TurnaroundAngle } from "./autodraftCatalog";

export interface AdPoseState {
  x: number;
  y: number;
  facing: 1 | -1;
  lean: number;
  bob: number;
  walkPhase: number;
  armR: number;
  armL: number;
  foreR: number;
  foreL: number;
  legR: number;
  legL: number;
  headTilt: number;
  expression: string;
  talkOpen: number;
  blink: number;
  stance: string;
  gesture: string;
}

/**
 * Helper to darken/lighten a hex color for cel shading highlights & shadows.
 */
function shadeHex(hex: string, amt: number): string {
  const m = hex.replace("#", "");
  if (m.length !== 6) return hex;
  const num = parseInt(m, 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp(((num >> 16) & 255) + amt);
  const g = clamp(((num >> 8) & 255) + amt);
  const b = clamp((num & 255) + amt);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function renderFaceDetails(app: Appearance, angle: TurnaroundAngle, expression: string, talkOpen: number, blink: number) {
  if (angle === "back") return null;

  const isSide = angle === "side";
  const isBackQ = angle === "three_quarter_back";
  const isFrontQ = angle === "three_quarter_front";

  // Horizontal gaze offset based on turnaround angle
  const lookX = isSide ? 11 : isFrontQ ? 5 : isBackQ ? 13 : 0;
  if (isBackQ) {
    // Only side eyebrow/cheek edge visible in 3/4 back
    return (
      <g>
        <path d="M 10 -31 Q 14 -32 16 -29" stroke={app.hair} strokeWidth={1.9} fill="none" strokeLinecap="round" />
        <ellipse cx={12} cy={-26} rx={2.2} ry={2.8} fill="#ffffff" />
        <circle cx={12.8} cy={-26} r={1.3} fill={app.eyes} />
      </g>
    );
  }

  const eyeGap = isSide ? 0 : isFrontQ ? 6.5 : 8;
  const lx = lookX - eyeGap;
  const rx = lookX + (isSide ? 1 : eyeGap * 0.85);
  const eyeScaleY = blink > 0.5 || expression === "sleepy" ? 0.14 : expression === "surprised" ? 1.25 : 1;

  const browLift =
    expression === "surprised" ? -3.5 : expression === "sad" || expression === "cry" ? 1.2 : expression === "angry" ? 1.5 : 0;
  const browTilt = expression === "angry" ? 3.5 : expression === "sad" || expression === "cry" ? -3 : 0;

  const mouthY = -12;
  const openAmt = Math.max(
    talkOpen * 5.5,
    expression === "laugh" ? 5.5 : expression === "surprised" ? 5 : expression === "cry" ? 4.5 : 0,
  );

  return (
    <g>
      {/* Nose bridge + tip (gives distinct AutoDraft illustrated look vs stick figures) */}
      {isSide ? (
        <path d="M 14 -28 L 21 -21 L 14 -19" fill={shadeHex(app.skin, -14)} stroke={shadeHex(app.skin, -45)} strokeWidth={1.3} strokeLinejoin="round" />
      ) : (
        <path
          d={`M ${lookX + 0.5} -28 Q ${lookX + (isFrontQ ? 3.5 : 1)} -22 ${lookX + (isFrontQ ? 1 : 0)} -20`}
          fill="none"
          stroke={shadeHex(app.skin, -45)}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      )}

      {/* Eyebrows */}
      {!isSide && (
        <path
          d={`M ${lx - 4} ${-33 + browLift + browTilt} Q ${lx} ${-35 + browLift} ${lx + 4} ${-33 + browLift - browTilt}`}
          stroke={shadeHex(app.hair, -10)}
          strokeWidth={2.1}
          fill="none"
          strokeLinecap="round"
        />
      )}
      <path
        d={`M ${rx - 4} ${-33 + browLift - browTilt} Q ${rx} ${-35 + browLift} ${rx + 4} ${-33 + browLift + browTilt}`}
        stroke={shadeHex(app.hair, -10)}
        strokeWidth={2.1}
        fill="none"
        strokeLinecap="round"
      />

      {/* Eyes */}
      {!isSide && (
        <g transform={`translate(${lx}, -26) scale(1, ${expression === "wink" ? 0.15 : eyeScaleY})`}>
          {expression === "love" ? (
            <path d="M 0 2 C -4 -2 -4 -5 0 -3 C 4 -5 4 -2 0 2 Z" fill="#ef4444" />
          ) : (
            <>
              <ellipse cx={0} cy={0} rx={3.3} ry={3.8} fill="#ffffff" />
              <circle cx={isFrontQ ? 0.8 : 0} cy={0} r={1.8} fill={app.eyes} />
              <circle cx={isFrontQ ? 1.3 : 0.6} cy={-0.9} r={0.7} fill="#ffffff" />
            </>
          )}
        </g>
      )}
      <g transform={`translate(${rx}, -26) scale(1, ${eyeScaleY})`}>
        {expression === "love" ? (
          <path d="M 0 2 C -4 -2 -4 -5 0 -3 C 4 -5 4 -2 0 2 Z" fill="#ef4444" />
        ) : (
          <>
            <ellipse cx={0} cy={0} rx={3.2} ry={3.8} fill="#ffffff" />
            <circle cx={isSide ? 1.2 : isFrontQ ? 0.8 : 0} cy={0} r={1.8} fill={app.eyes} />
            <circle cx={isSide ? 1.7 : 0.6} cy={-0.9} r={0.7} fill="#ffffff" />
          </>
        )}
      </g>

      {/* Tears when crying */}
      {expression === "cry" && (
        <g fill="#38bdf8" opacity={0.85}>
          {!isSide && <ellipse cx={lx} cy={-19} rx={1.6} ry={3.5} />}
          <ellipse cx={rx} cy={-19} rx={1.6} ry={3.5} />
        </g>
      )}

      {/* Glasses */}
      {(app.glasses ?? 0) > 0 && (
        <g stroke={app.glassesColor || "#111827"} strokeWidth={1.7} fill="none">
          {!isSide && <rect x={lx - 5.2} y={-30.5} width={10.4} height={8} rx={app.glasses === 1 ? 4 : 1.5} />}
          <rect x={rx - 5.2} y={-30.5} width={10.4} height={8} rx={app.glasses === 1 ? 4 : 1.5} />
          {!isSide && <line x1={lx + 5.2} y1={-26.5} x2={rx - 5.2} y2={-26.5} />}
        </g>
      )}

      {/* Beard / Stubble (James, Rohan, Arjun, Kaka) */}
      {app.beard && (
        <path
          d={
            isSide
              ? "M 2 -19 Q 8 -8 16 -12 L 15 -4 Q 5 -2 -1 -11 Z"
              : `M -15 -21 Q -14 -4 ${lookX} -3 Q 16 -4 15 -21 L 12 -18 Q 10 -10 ${lookX} -9 Q -10 -10 -12 -18 Z`
          }
          fill={app.beardColor}
          opacity={0.92}
        />
      )}

      {/* Mouth */}
      {openAmt > 1 ? (
        <ellipse
          cx={isSide ? 12 : lookX}
          cy={mouthY}
          rx={isSide ? 3.5 : 5.2}
          ry={Math.min(5.5, openAmt)}
          fill="#7f1d1d"
          stroke="#450a0a"
          strokeWidth={1}
        />
      ) : expression === "happy" || expression === "wink" || expression === "love" ? (
        <path
          d={`M ${isSide ? 9 : lookX - 5} ${mouthY - 1} Q ${isSide ? 13 : lookX} ${mouthY + 4} ${isSide ? 16 : lookX + 5} ${mouthY - 1}`}
          stroke="#7c2d12"
          strokeWidth={2}
          fill="none"
          strokeLinecap="round"
        />
      ) : expression === "sad" || expression === "angry" ? (
        <path
          d={`M ${isSide ? 9 : lookX - 4.5} ${mouthY + 2} Q ${isSide ? 13 : lookX} ${mouthY - 2} ${isSide ? 16 : lookX + 4.5} ${mouthY + 2}`}
          stroke="#7c2d12"
          strokeWidth={2}
          fill="none"
          strokeLinecap="round"
        />
      ) : (
        <line
          x1={isSide ? 9 : lookX - 4.5}
          y1={mouthY}
          x2={isSide ? 15 : lookX + 4.5}
          y2={mouthY}
          stroke="#7c2d12"
          strokeWidth={1.8}
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

function renderHairAndHat(app: Appearance, angle: TurnaroundAngle) {
  const isBack = angle === "back" || angle === "three_quarter_back";
  const c = app.hair;
  const cd = shadeHex(c, -20);

  if (app.hairStyle === 0) {
    return null;
  }

  return (
    <g>
      {isBack ? (
        <>
          <path d="M -18 -26 C -20 -48 20 -48 18 -26 C 17 -12 12 -6 0 -6 C -12 -6 -17 -12 -18 -26 Z" fill={c} />
          {app.hairStyle === 2 && <path d="M -17 -20 L -19 10 Q 0 15 19 10 L 17 -20 Z" fill={cd} />}
          {app.hairStyle === 4 && <circle cx={0} cy={-38} r={9} fill={cd} />}
        </>
      ) : (
        <>
          {app.hairStyle === 2 && (
            <path d="M -19 -28 C -21 -47 21 -47 19 -28 L 21 6 Q 15 9 13 0 L 13 -28 L -13 -28 L -13 2 Q -17 9 -21 6 Z" fill={cd} />
          )}
          {app.hairStyle === 3 ? (
            <path d="M -17 -28 L -18 -40 L -8 -36 L -2 -47 L 5 -38 L 14 -44 L 18 -28 Q 9 -36 -17 -28 Z" fill={c} />
          ) : app.hairStyle === 4 ? (
            <>
              <circle cx={angle === "side" ? -14 : -10} cy={-42} r={8} fill={cd} />
              <path d="M -17 -28 C -19 -46 19 -46 17 -28 Q 0 -37 -17 -28 Z" fill={c} />
            </>
          ) : (
            <path d="M -17 -27 C -19 -46 19 -46 17 -27 C 14 -35 -10 -37 -17 -27 Z" fill={c} />
          )}
        </>
      )}

      {/* Cap / Beanie */}
      {app.hat === 4 && (
        <path d="M -18 -31 C -18 -49 18 -49 18 -31 Z" fill={app.hatColor} stroke="#000" strokeOpacity={0.2} strokeWidth={1.2} />
      )}
    </g>
  );
}

/**
 * AutoDraft Cartoon Illustrated Rig (multi-angle: FRONT | 3/4 FRONT | 3/4 BACK | BACK | SIDE).
 * Styled to match Screenshot 2 & 3 character cards and stage appearance rather than generic flat sticks.
 */
export function AutoDraftIllustration({
  app,
  species = "human",
  angle = "three_quarter_front",
  shirtPattern = "solid",
  pose,
  facing = 1,
}: {
  app: Appearance;
  species?: string;
  angle?: TurnaroundAngle;
  shirtPattern?: AutoDraftPreset["shirtPattern"];
  pose?: Partial<AdPoseState>;
  facing?: 1 | -1;
}) {
  if (species === "bird" || species === "dog" || species === "cat" || species === "rabbit" || species === "fox" || species === "bear" || species === "pig" || species === "panda" || species === "creature") {
    const dummyActor: Actor2D = {
      id: `ad_${species}_${pose ? "stage" : "card"}`,
      name: "Pet",
      app,
      species: species as Actor2D["species"],
      x: 0,
      facing,
      scale: 1,
      depth: 1,
    };
    return (
      <g transform={`scale(${0.45 * facing}, 0.45)`}>
        <Figure2D actor={dummyActor} selected={false} onDown={() => {}} />
      </g>
    );
  }

  const stance = pose?.stance ?? "stand";
  const gesture = pose?.gesture ?? "none";
  const wp = pose?.walkPhase ?? 0;
  const armR = pose?.armR ?? 8;
  const armL = pose?.armL ?? -8;
  const foreR = pose?.foreR ?? -6;
  const foreL = pose?.foreL ?? 6;
  const legR = pose?.legR ?? (stance === "walk" ? Math.sin(wp) * 24 : stance === "run" ? Math.sin(wp) * 38 : 4);
  const legL = pose?.legL ?? (stance === "walk" ? -Math.sin(wp) * 24 : stance === "run" ? -Math.sin(wp) * 38 : -4);
  const sitDrop = stance === "sit" ? 28 : 0;
  const lean = pose?.lean ?? (stance === "run" ? 10 : 0);
  const headTilt = pose?.headTilt ?? 0;
  const expression = pose?.expression ?? "neutral";
  const talkOpen = pose?.talkOpen ?? 0;
  const blink = pose?.blink ?? 0;

  const skinDark = shadeHex(app.skin, -18);
  const shirtDark = shadeHex(app.shirt, -22);
  const shirtLight = shadeHex(app.shirt, 14);
  const pantsDark = shadeHex(app.pants, -18);

  const isSide = angle === "side";
  const isFront = angle === "front";
  const isBack = angle === "back";
  const isBackQ = angle === "three_quarter_back";

  const bw = (app.build ?? 1) * (isSide ? 0.65 : isFront || isBack ? 1.04 : 0.96);
  const shoulderW = 24 * bw;
  const hipW = 16 * bw;
  const legSpread = isSide ? 2 : isFront || isBack ? 9 : 7.5;
  const shoulderOffset = isSide ? 1 : isFront || isBack ? 21 : 18;
  const isSuitOrTie = app.outfit === 4 || (app.neckwear ?? 0) === 1;
  const isDress = app.dress || app.outfit === 1 || app.outfit === 2;
  const isKurta = app.outfit === 7 || app.outfit === 6 || app.outfit === 9;

  return (
    <g transform={`scale(${facing}, 1) translate(0, ${sitDrop})`}>
      {/* Soft floor drop shadow */}
      <ellipse cx={0} cy={2 - sitDrop} rx={22 * bw} ry={5} fill="#000000" opacity={0.14} />

      {/* Far Arm (drawn behind torso) */}
      <g transform={`translate(${isSide ? -2 : -shoulderOffset}, -114) rotate(${armL})`}>
        <path
          d="M -6 0 L -7 33 Q -7 38 -2 38 L 3 38 L 5 0 Z"
          fill={shirtDark}
          stroke="#0f172a"
          strokeOpacity={0.28}
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
        <g transform={`translate(-1, 35) rotate(${foreL})`}>
          <path d="M -4.5 0 L -4 31 L 4 31 L 4.5 0 Z" fill={app.outfit === 5 || app.outfit === 9 ? shirtDark : skinDark} />
          <ellipse cx={0} cy={34} rx={4.8} ry={5.8} fill={skinDark} stroke="#0f172a" strokeOpacity={0.25} strokeWidth={1} />
        </g>
      </g>

      {/* Far Leg */}
      <g transform={`translate(${-legSpread}, -66) rotate(${stance === "sit" ? -78 : legL})`}>
        <path
          d="M -7 0 L -6 60 L 6 60 L 7 0 Z"
          fill={pantsDark}
          stroke="#0f172a"
          strokeOpacity={0.3}
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
        {/* Shoe */}
        <path d="M -7 58 L 10 58 Q 14 62 12 66 L -8 66 Z" fill={app.shoes} />
      </g>

      {/* Near Leg */}
      <g transform={`translate(${legSpread}, -66) rotate(${stance === "sit" ? -74 : legR})`}>
        <path
          d="M -7.5 0 L -6 60 L 6.5 60 L 8 0 Z"
          fill={app.pants}
          stroke="#0f172a"
          strokeOpacity={0.3}
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
        {/* Trouser crease highlight */}
        <line x1={0} y1={6} x2={0} y2={56} stroke="#ffffff" strokeOpacity={0.14} strokeWidth={1.3} />
        <path d="M -7 58 L 12 58 Q 16 62 13 66 L -8 66 Z" fill={app.shoes} />
        <path d="M -6 64 L 12 64" stroke="#ffffff" strokeOpacity={0.25} strokeWidth={1} />
      </g>

      {/* Torso + Hip/Skirt */}
      <g transform={`rotate(${lean})`}>
        {/* Neck */}
        <rect x={-5.5} y={-130} width={11} height={14} rx={4} fill={skinDark} />

        {/* Belt / Waistband */}
        {!isDress && !isKurta && (
          <rect x={-hipW} y={-70} width={hipW * 2} height={7} rx={2} fill="#18181b" />
        )}

        {/* Torso Shape */}
        <path
          d={`M ${-shoulderW} -118 Q 0 -124 ${shoulderW} -118 L ${hipW} -67 L ${-hipW} -67 Z`}
          fill={app.shirt}
          stroke="#0f172a"
          strokeOpacity={0.28}
          strokeWidth={1.2}
          strokeLinejoin="round"
        />

        {/* Subtle half-tone shading on left/far side */}
        <path
          d={`M ${-shoulderW} -118 Q ${-shoulderW * 0.3} -121 0 -121 L -2 -67 L ${-hipW} -67 Z`}
          fill={shirtDark}
          opacity={isFront || isBack ? 0.16 : 0.32}
        />
        <path
          d={`M 2 -119 L ${shoulderW * 0.7} -117 L ${hipW * 0.7} -69 L 2 -69 Z`}
          fill={shirtLight}
          opacity={0.16}
        />

        {/* Shirt Pattern / Costume Details */}
        {shirtPattern === "splatter" && (
          <g fill={app.accentColor || "#e11d48"} opacity={0.78}>
            <circle cx={-6} cy={-101} r={5} />
            <circle cx={8} cy={-90} r={6.5} />
            <circle cx={-2} cy={-80} r={3.5} />
            <circle cx={10} cy={-107} r={3} />
          </g>
        )}
        {shirtPattern === "stripes" && (
          <g fill={app.accentColor || "#facc15"} opacity={0.9}>
            <rect x={-hipW - 1} y={-105} width={(hipW + 1) * 2} height={4.5} />
            <rect x={-hipW} y={-92} width={hipW * 2} height={4.5} />
          </g>
        )}
        {(shirtPattern === "sash" || isKurta) && (
          <path
            d={`M ${-shoulderW + 4} -118 L ${hipW - 2} -66 L ${hipW - 9} -64 L ${-shoulderW - 2} -115 Z`}
            fill={app.accentColor || "#facc15"}
            opacity={0.85}
          />
        )}
        {isDress && (
          <path
            d={`M ${-hipW} -72 L ${-hipW - 11} -24 Q 0 -18 ${hipW + 11} -24 L ${hipW} -72 Z`}
            fill={app.dressColor || app.shirt}
            stroke="#0f172a"
            strokeOpacity={0.25}
            strokeWidth={1.1}
          />
        )}
        {isKurta && !isDress && (
          <path
            d={`M ${-hipW} -72 L ${-hipW - 3} -42 Q 0 -38 ${hipW + 3} -42 L ${hipW} -72 Z`}
            fill={app.shirt}
            stroke="#0f172a"
            strokeOpacity={0.2}
            strokeWidth={1}
          />
        )}

        {/* Collar + Tie (Front & 3/4 Front angles only!) */}
        {!isBack && !isBackQ && (
          <g transform={`translate(${isSide ? 7 : angle === "three_quarter_front" ? 4 : 0}, 0)`}>
            <path d="M -8 -120 L 0 -111 L 8 -120" fill="none" stroke={shadeHex(app.shirt, -35)} strokeWidth={1.5} />
            {isSuitOrTie && (
              <path
                d="M -2.5 -114 L 2.5 -114 L 4 -78 L 0 -72 L -4 -78 Z"
                fill={app.neckwearColor || app.accentColor || "#1e3a8a"}
              />
            )}
            {!isSuitOrTie && (
              <line x1={0} y1={-113} x2={0} y2={-72} stroke="#0f172a" strokeOpacity={0.22} strokeWidth={1.2} />
            )}
          </g>
        )}

        {/* Head */}
        <g transform={`translate(0, -124) rotate(${headTilt})`}>
          {/* Far/Side Ears */}
          {!isSide && <ellipse cx={-16} cy={-24} rx={3} ry={5} fill={skinDark} />}
          <ellipse cx={isSide ? -4 : 16} cy={-24} rx={3} ry={5} fill={app.skin} />

          {/* Head Silhouette */}
          <path
            d={
              isSide
                ? "M -13 -30 C -13 -45 14 -45 15 -28 L 15 -14 Q 15 -4 2 -4 C -10 -4 -14 -14 -13 -30 Z"
                : "M -16 -30 C -16 -46 16 -46 16 -30 C 16 -14 11 -3 0 -3 C -11 -3 -16 -14 -16 -30 Z"
            }
            fill={app.skin}
            stroke="#0f172a"
            strokeOpacity={0.24}
            strokeWidth={1.1}
          />

          {/* Face & Hair */}
          {renderFaceDetails(app, angle, expression, talkOpen, blink)}
          {renderHairAndHat(app, angle)}
        </g>

        {/* Near Arm (drawn in front of torso) */}
        <g transform={`translate(${isSide ? 1 : shoulderOffset}, -114) rotate(${armR})`}>
          <path
            d="M -5.5 0 L -5 33 Q -4 38 1 38 L 6 37 L 6 0 Z"
            fill={app.shirt}
            stroke="#0f172a"
            strokeOpacity={0.26}
            strokeWidth={1.1}
            strokeLinejoin="round"
          />
          <g transform={`translate(0, 35) rotate(${foreR})`}>
            <path
              d="M -4.5 0 L -4 31 L 4 31 L 4.5 0 Z"
              fill={app.outfit === 5 || app.outfit === 9 ? app.shirt : app.skin}
              stroke="#0f172a"
              strokeOpacity={0.2}
              strokeWidth={1}
            />
            <ellipse cx={0} cy={34} rx={5} ry={6} fill={app.skin} stroke="#0f172a" strokeOpacity={0.25} strokeWidth={1} />
            {gesture === "point" || gesture === "thumbs-up" ? (
              <rect x={-1.5} y={36} width={3} height={7} rx={1.5} fill={app.skin} />
            ) : null}
          </g>
        </g>
      </g>
    </g>
  );
}

/** Card thumbnail SVG used in the Characters Grid (Screenshot 2) and Selected Banner (Screenshot 3). */
export function AutoDraftCardPreview({
  preset,
  angle,
  className = "h-36 w-24",
}: {
  preset: AutoDraftPreset;
  angle: TurnaroundAngle;
  className?: string;
}) {
  return (
    <svg viewBox="-52 -182 104 196" className={className} aria-label={preset.name}>
      <AutoDraftIllustration
        app={preset.app}
        species={preset.species}
        angle={angle}
        shirtPattern={preset.shirtPattern}
      />
    </svg>
  );
}

/**
 * Interactive stage character wrapper that binds `actor` + `angle` + live refs
 * cleanly to the 60fps AutoDraft stage clock (`adClock`) and pointer dragging.
 */
export const AutoDraftStageCharacter = forwardRef<
  SVGGElement,
  {
    actor: Actor2D;
    angle: TurnaroundAngle;
    shirtPattern?: AutoDraftPreset["shirtPattern"];
    selected: boolean;
    talkText?: string;
    pose?: Partial<AdPoseState>;
    onDown: (e: RPointerEvent<SVGGElement>) => void;
  }
>(function AutoDraftStageCharacter({ actor, angle, shirtPattern, selected, talkText, pose, onDown }, ref) {
  const y = actor.y ?? 595;
  const x = pose?.x ?? actor.x;
  const facing = pose?.facing ?? actor.facing;
  const bob = (pose?.bob ?? 0) * 0.45;
  const stageScale = actor.scale * 2.15;

  return (
    <g
      ref={ref}
      transform={`translate(${x}, ${y + bob}) scale(${stageScale})`}
      onPointerDown={onDown}
      style={{ cursor: "grab" }}
    >
      {selected && (
        <>
          <rect
            x={-44}
            y={-182}
            width={88}
            height={190}
            rx={8}
            fill="#38bdf8"
            fillOpacity={0.07}
            stroke="#38bdf8"
            strokeWidth={1.2}
            strokeDasharray="4 3"
          />
          <circle cx={-44} cy={-182} r={2.5} fill="#38bdf8" />
          <circle cx={44} cy={-182} r={2.5} fill="#38bdf8" />
          <circle cx={-44} cy={8} r={2.5} fill="#38bdf8" />
          <circle cx={44} cy={8} r={2.5} fill="#38bdf8" />
        </>
      )}

      <AutoDraftIllustration
        app={actor.app}
        species={actor.species}
        angle={angle}
        shirtPattern={shirtPattern}
        pose={pose}
        facing={facing}
      />

      {/* Cartoon Speech Bubble */}
      {talkText && talkText.trim() && (
        <g transform="translate(0, -186) scale(0.55)">
          <rect
            x={-Math.min(180, Math.max(70, talkText.length * 4.4))}
            y={-42}
            width={Math.min(360, Math.max(140, talkText.length * 8.8))}
            height={36}
            rx={14}
            fill="#ffffff"
            stroke="#0f172a"
            strokeWidth={2.2}
          />
          <polygon points="-8,-6 8,-6 0,6" fill="#ffffff" stroke="#0f172a" strokeWidth={2} />
          <rect x={-10} y={-10} width={20} height={6} fill="#ffffff" />
          <text
            x={0}
            y={-20}
            textAnchor="middle"
            fill="#0f172a"
            fontSize={13}
            fontWeight="700"
            fontFamily="Inter, system-ui, sans-serif"
          >
            {talkText.length > 44 ? `${talkText.slice(0, 42)}…` : talkText}
          </text>
        </g>
      )}
    </g>
  );
});

/**
 * White high-contrast silhouette thumbnail card for Screenshot 3's Animations picker (`Walk`, `Run`, etc.).
 */
export function AnimationSilhouetteSvg({
  item,
  angle,
}: {
  item: AutoDraftAnimationItem;
  angle: TurnaroundAngle;
}) {
  const isSide = angle === "side" || item.poseKind === "move-right" || item.poseKind === "move-left";
  const flip = item.poseKind === "move-left" ? -1 : 1;

  // Pose preset angles for crisp white silhouette matching Screenshot 3
  let armL = -10;
  let armR = 14;
  let foreL = -14;
  let foreR = 20;
  let legL = -12;
  let legR = 14;
  let lean = 0;

  switch (item.poseKind) {
    case "walk":
    case "move-right":
    case "move-left":
      armL = 22;
      armR = -24;
      foreL = -20;
      foreR = -15;
      legL = -24;
      legR = 22;
      lean = 4;
      break;
    case "run":
      armL = 55;
      armR = -52;
      foreL = -65;
      foreR = -70;
      legL = -38;
      legR = 44;
      lean = 12;
      break;
    case "wave":
      armR = -135;
      foreR = -25;
      armL = 10;
      break;
    case "explain":
      armR = -58;
      foreR = -48;
      armL = 42;
      foreL = 45;
      break;
    case "point":
      armR = -85;
      foreR = -5;
      break;
    case "cheer":
    case "jump":
      armR = -145;
      armL = 145;
      legL = -18;
      legR = 18;
      break;
    case "clap":
      armR = -60;
      armL = 60;
      foreR = -65;
      foreL = 65;
      break;
    case "think":
      armR = -52;
      foreR = -95;
      lean = -3;
      break;
    case "dance":
      armR = -115;
      armL = 45;
      legL = -20;
      legR = 10;
      lean = 8;
      break;
    case "sit":
      legL = -78;
      legR = -74;
      armR = -25;
      foreR = -35;
      break;
    default:
      break;
  }

  return (
    <svg viewBox="-46 -155 92 164" className="h-24 w-20">
      {item.poseKind === "emotion" ? (
        <g>
          <circle cx={0} cy={-78} r={34} fill="#f8fafc" />
          <circle cx={-12} cy={-86} r={4.5} fill="#0f172a" />
          <circle cx={12} cy={-86} r={4.5} fill="#0f172a" />
          <text x={0} y={-22} textAnchor="middle" fontSize={28}>
            {item.emoji ?? "😊"}
          </text>
        </g>
      ) : (
        <g transform={`scale(${flip}, 1) rotate(${lean})`} fill="#f4f4f5">
          {/* Far arm */}
          <g transform={`translate(${isSide ? -2 : -15}, -100) rotate(${armL})`}>
            <rect x={-4} y={0} width={8} height={28} rx={4} fill="#d4d4d8" />
            <g transform={`translate(0, 25) rotate(${foreL})`}>
              <rect x={-3.5} y={0} width={7} height={26} rx={3.5} fill="#d4d4d8" />
            </g>
          </g>
          {/* Far leg */}
          <g transform={`translate(${isSide ? -2 : -6}, -58) rotate(${legL})`}>
            <rect x={-5.5} y={0} width={11} height={50} rx={4} fill="#d4d4d8" />
            <path d="M -5 47 L 10 47 Q 13 52 10 55 L -6 55 Z" fill="#d4d4d8" />
          </g>
          {/* Near leg */}
          <g transform={`translate(${isSide ? 2 : 6}, -58) rotate(${legR})`}>
            <rect x={-6} y={0} width={12} height={50} rx={4} fill="#ffffff" />
            <path d="M -5 47 L 12 47 Q 15 52 11 55 L -6 55 Z" fill="#ffffff" />
          </g>
          {/* Torso */}
          <path d={`M ${isSide ? -10 : -17} -103 Q 0 -108 ${isSide ? 10 : 17} -103 L ${isSide ? 8 : 13} -56 L ${isSide ? -8 : -13} -56 Z`} fill="#ffffff" />
          {/* Neck + Head */}
          <rect x={-4} y={-114} width={8} height={12} rx={3} fill="#ffffff" />
          <ellipse cx={isSide ? 2 : 0} cy={-126} rx={isSide ? 12 : 14} ry={16} fill="#ffffff" />
          {/* Near arm */}
          <g transform={`translate(${isSide ? 2 : 15}, -100) rotate(${armR})`}>
            <rect x={-4.5} y={0} width={9} height={28} rx={4.5} fill="#ffffff" />
            <g transform={`translate(0, 25) rotate(${foreR})`}>
              <rect x={-3.8} y={0} width={7.6} height={27} rx={3.8} fill="#ffffff" />
            </g>
          </g>

          {/* Direction arrow for Movements */}
          {(item.poseKind === "move-right" || item.poseKind === "move-left") && (
            <path d="M -20 -6 L 16 -6 L 10 -12 M 16 -6 L 10 0" stroke="#38bdf8" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </g>
      )}
    </svg>
  );
}
