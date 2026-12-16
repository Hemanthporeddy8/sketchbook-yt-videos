import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as RPointerEvent,
} from "react";
import {
  Activity,
  Camera,
  Copy,
  Download,
  Eraser,
  Film,
  Grid3X3,
  Layers,
  Mic,
  MousePointer2,
  Move,
  Orbit,
  Pause,
  PenTool,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SkipBack,
  Sliders,
  Sparkles,
  Trash2,
  Video,
  VideoOff,
  Volume2,
} from "lucide-react";
import {
  exportStudio2DVideo,
  setStudio2DCanvas,
  studio2dClock,
  useStudioPro2D,
} from "./studioStore";
import { evaluateCameraAt, evaluatePuppetAt } from "./mathAndPhysics";
import {
  PUPPET_TEMPLATES,
  SCENE_PRESETS,
  applyPostCompositor,
  computePuppetIK,
  draw25DBackground,
  renderDrawLayer,
  renderPuppet,
} from "./puppetRenderer";
import {
  getMocapPreviewVideo,
  liveMocap2DBuffer,
  startMocap2D,
  stopMocap2D,
  useMocap2D,
} from "./mocap2d";
import {
  createIdentityFFD,
  type DrawStroke,
  type EaseMode,
  type HandSwitch,
  type PuppetKeyframe,
  type StudioTool,
  type VisemeSwitch,
} from "./studioTypes";
import { dimsOf } from "../twod/anim2d";
import { fitAspect } from "../three/SceneView";
import { speakBrowser, stopSpeaking } from "../twod/speech2d";
import { fmtTime, uid } from "../lib/util";
import { cn } from "../utils/cn";

type RightInspectorTab = "rig" | "env" | "mocap" | "draw";

const HAND_POSES: HandSwitch[] = ["relaxed", "open", "point", "fist", "peace"];
const VISEME_LIST: VisemeSwitch[] = ["auto", "rest", "AI", "E", "O", "U", "FV", "MBP"];
const EASE_OPTIONS: { id: EaseMode; label: string }[] = [
  { id: "easeInOut", label: "Ease In/Out" },
  { id: "overshoot", label: "Disney Overshoot" },
  { id: "bounce", label: "Bounce" },
  { id: "linear", label: "Linear" },
  { id: "step", label: "Hold / Step" },
];
const BRUSH_SWATCHES = ["#fef08a", "#ffffff", "#38bdf8", "#f43f8e", "#22c55e", "#fb923c", "#ef4444", "#0f172a"];

export function Studio2DWorkspace() {
  const [rightTab, setRightTab] = useState<RightInspectorTab>("rig");
  const tool = useStudioPro2D((s) => s.tool);
  const setTool = useStudioPro2D((s) => s.setTool);
  const puppets = useStudioPro2D((s) => s.puppets);
  const selectedPuppetId = useStudioPro2D((s) => s.selectedPuppetId);

  const selectedPuppet = useMemo(
    () => puppets.find((p) => p.id === selectedPuppetId) ?? puppets[0] ?? null,
    [puppets, selectedPuppetId],
  );

  // Clean up mocap camera if user switches tabs away
  useEffect(() => {
    return () => {
      stopMocap2D();
      stopSpeaking();
    };
  }, []);

  // Spacebar play/pause
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      const st = useStudioPro2D.getState();
      if (e.key === " ") {
        e.preventDefault();
        if (st.playing) {
          st.setPlaying(false);
          stopSpeaking();
        } else {
          if (studio2dClock.t >= st.duration) st.setTime(0);
          st.setPlaying(true);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toolItems: { id: StudioTool; label: string; icon: typeof MousePointer2; tab?: RightInspectorTab }[] = [
    { id: "select", label: "Move", icon: MousePointer2, tab: "rig" },
    { id: "ik", label: "2-Bone IK", icon: Move, tab: "rig" },
    { id: "ffd", label: "FFD Warp", icon: Grid3X3, tab: "rig" },
    { id: "smartbone", label: "Smart Dials", icon: Orbit, tab: "rig" },
    { id: "draw", label: "Draw Cel", icon: PenTool, tab: "draw" },
    { id: "erase", label: "Eraser", icon: Eraser, tab: "draw" },
    { id: "camera", label: "2.5D Cam", icon: Camera, tab: "env" },
  ];

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-[#0b0d13] text-slate-200 select-none">
      {/* LEFT TOOL DOCK */}
      <nav className="flex w-[66px] shrink-0 flex-col items-center gap-1 border-r border-white/10 bg-[#11141c] py-2.5 z-20">
        {toolItems.map((it) => {
          const Icon = it.icon;
          const active = tool === it.id;
          return (
            <button
              key={it.id}
              onClick={() => {
                setTool(it.id);
                if (it.tab) setRightTab(it.tab);
              }}
              className={cn(
                "flex w-[56px] flex-col items-center justify-center gap-1 rounded-lg py-2 text-[9.5px] font-semibold transition",
                active
                  ? "bg-gradient-to-br from-amber-400 to-orange-500 text-black shadow-lg"
                  : "text-slate-400 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{it.label}</span>
            </button>
          );
        })}

        <div className="mt-auto w-full px-1">
          <button
            onClick={() => setRightTab("mocap")}
            className={cn(
              "flex w-full flex-col items-center gap-1 rounded-lg border py-2 text-[9px] font-bold transition",
              rightTab === "mocap"
                ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10",
            )}
          >
            <Video className="h-4 w-4" />
            <span>Mocap</span>
          </button>
        </div>
      </nav>

      {/* CENTER VIEWPORT + TIMELINE */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Studio2DViewport selectedPuppetId={selectedPuppet?.id ?? null} />
        <Studio2DTimeline selectedPuppetId={selectedPuppet?.id ?? null} />
      </div>

      {/* RIGHT PRO INSPECTOR */}
      <aside className="flex w-[320px] shrink-0 flex-col border-l border-white/10 bg-[#12151e]">
        <div className="grid grid-cols-4 border-b border-white/10 bg-[#0e1017] p-1 gap-1">
          {(
            [
              { id: "rig", label: "Rig / IK" },
              { id: "env", label: "2.5D FX" },
              { id: "draw", label: "Draw" },
              { id: "mocap", label: "Mocap" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setRightTab(t.id)}
              className={cn(
                "rounded-md py-1.5 text-[10.5px] font-bold transition",
                rightTab === t.id ? "bg-amber-400 text-black" : "text-slate-400 hover:text-white",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3.5 space-y-4">
          {rightTab === "rig" && <RigInspector puppet={selectedPuppet} />}
          {rightTab === "env" && <EnvironmentInspector />}
          {rightTab === "draw" && <DrawInspector />}
          {rightTab === "mocap" && <MocapVoiceInspector puppet={selectedPuppet} />}
        </div>
      </aside>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Interactive 2.5D Canvas + IK / FFD / Smart Bone / Draw Overlay             */
/* -------------------------------------------------------------------------- */

function Studio2DViewport({ selectedPuppetId }: { selectedPuppetId: string | null }) {
  const aspect = useStudioPro2D((s) => s.aspect);
  const fps = useStudioPro2D((s) => s.fps);
  const tool = useStudioPro2D((s) => s.tool);
  const brushColor = useStudioPro2D((s) => s.brushColor);
  const brushWidth = useStudioPro2D((s) => s.brushWidth);

  const selectPuppet = useStudioPro2D((s) => s.selectPuppet);
  const upsertPuppetKeyframeAt = useStudioPro2D((s) => s.upsertPuppetKeyframeAt);
  const upsertCameraKeyframeAt = useStudioPro2D((s) => s.upsertCameraKeyframeAt);
  const addDrawStroke = useStudioPro2D((s) => s.addDrawStroke);

  const mocapActive = useMocap2D((s) => s.active);
  const mocapRecording = useMocap2D((s) => s.recording);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pipVideoRef = useRef<HTMLVideoElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [overlayPose, setOverlayPose] = useState<{ puppetId: string; pose: PuppetKeyframe } | null>(null);
  const activeStrokeRef = useRef<DrawStroke | null>(null);

  const dragRef = useRef<{
    mode: "move" | "ik-handL" | "ik-handR" | "ik-footL" | "ik-footR" | "ffd" | "camera";
    puppetId?: string;
    ffdIndex?: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const spokenRef = useRef(new Set<string>());

  useEffect(() => {
    setStudio2DCanvas(canvasRef.current);
    return () => setStudio2DCanvas(null);
  }, []);

  // Attach live webcam preview stream to PIP video element
  useEffect(() => {
    const pv = pipVideoRef.current;
    const src = getMocapPreviewVideo();
    if (pv && src && src.srcObject && mocapActive) {
      pv.srcObject = src.srcObject;
      void pv.play().catch(() => {});
    } else if (pv) {
      pv.srcObject = null;
    }
  }, [mocapActive]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [W, H] = dimsOf(aspect);

  // Main real-time 60fps Canvas2D render & playback/mocap loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let syncAccum = 0;
    let mocapRecAccum = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const st = useStudioPro2D.getState();

      if (st.playing) {
        let nextT = studio2dClock.t + dt;
        if (nextT >= st.duration) {
          spokenRef.current.clear();
          stopSpeaking();
          if (st.loop && st.rec !== "recording") {
            nextT = 0;
          } else {
            nextT = st.duration;
            st.setPlaying(false);
          }
        }
        studio2dClock.t = nextT;
        syncAccum += dt;
        if (syncAccum >= 0.06 || !st.playing) {
          syncAccum = 0;
          st.setTime(nextT);
        }

        // Trigger speech bubbles during playback
        for (const p of st.puppets) {
          for (const kf of p.keyframes) {
            if (kf.say && kf.say.trim() && Math.abs(nextT - kf.time) < 0.08 && !spokenRef.current.has(kf.id)) {
              spokenRef.current.add(kf.id);
              speakBrowser(kf.say, { preset: p.kind === "luna" || p.kind === "pepper" ? "female" : "male" });
            }
          }
        }
      } else {
        spokenRef.current.clear();
      }

      const t = studio2dClock.t;
      const curFrame = Math.round(t * st.fps);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");

      if (canvas && ctx) {
        const cam = evaluateCameraAt(st.cameraKeyframes, t);
        ctx.clearRect(0, 0, W, H);
        ctx.filter = `brightness(${st.lighting.exposure})`;
        draw25DBackground(ctx, W, H, st.sceneEnv, cam, t, st.lighting);
        ctx.filter = "none";

        // Apply 2.5D foreground camera matrix to puppets + draw cel layer
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(cam.zoom, cam.zoom);
        ctx.rotate((cam.tilt * Math.PI) / 180);
        ctx.translate(-W / 2 - cam.x * cam.parallax, -H / 2 - cam.y * cam.parallax);

        const sortedPuppets = [...st.puppets].sort((a, b) => a.zOrder - b.zOrder);
        let activeSelPose: PuppetKeyframe | null = null;

        for (const p of sortedPuppets) {
          let pose = evaluatePuppetAt(p.keyframes, t);

          // Apply live Character-Animator webcam/mic override on selected puppet!
          if (liveMocap2DBuffer.smart && p.id === st.selectedPuppetId) {
            pose = {
              ...pose,
              smart: { ...pose.smart, ...liveMocap2DBuffer.smart },
              ik: liveMocap2DBuffer.ik ? { ...pose.ik, ...liveMocap2DBuffer.ik } : pose.ik,
            };
          }

          if (p.id === st.selectedPuppetId) activeSelPose = pose;
          renderPuppet(ctx, p, pose, dt, st.lighting);
        }

        // Frame-by-frame hand drawings + Red/Green Onion Skinning!
        renderDrawLayer(ctx, st.drawFrames, curFrame, st.onionSkin, activeStrokeRef.current);

        // Interactive Canvas Tool Gizmos (IK bones / FFD 4x4 cage) — hidden during video recording
        if (st.rec !== "recording" && activeSelPose && st.selectedPuppetId) {
          const selPuppet = st.puppets.find((p) => p.id === st.selectedPuppetId);
          if (selPuppet) {
            if (st.tool === "ik") {
              const ik = computePuppetIK(selPuppet, activeSelPose);
              const px = activeSelPose.x;
              const py = activeSelPose.y;
              const sc = activeSelPose.scale;
              const f = activeSelPose.facing;

              const drawBoneGuide = (pts: [number, number][], color: string) => {
                ctx.save();
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                pts.forEach((pt, idx) => {
                  const wx = px + pt[0] * f * sc;
                  const wy = py + pt[1] * sc;
                  if (idx === 0) ctx.moveTo(wx, wy);
                  else ctx.lineTo(wx, wy);
                });
                ctx.stroke();
                ctx.restore();
              };

              drawBoneGuide([ik.armL.root, ik.armL.mid, ik.armL.end], "#38bdf8");
              drawBoneGuide([ik.armR.root, ik.armR.mid, ik.armR.end], "#fbbf24");
              drawBoneGuide([ik.legL.root, ik.legL.mid, ik.legL.end], "#34d399");
              drawBoneGuide([ik.legR.root, ik.legR.mid, ik.legR.end], "#f472b6");

              (
                [
                  { pt: activeSelPose.ik.handL, col: "#38bdf8", lbl: "L Hand" },
                  { pt: activeSelPose.ik.handR, col: "#fbbf24", lbl: "R Hand" },
                  { pt: activeSelPose.ik.footL, col: "#34d399", lbl: "L Foot" },
                  { pt: activeSelPose.ik.footR, col: "#f472b6", lbl: "R Foot" },
                ] as const
              ).forEach((h) => {
                const wx = px + h.pt[0] * f * sc;
                const wy = py + h.pt[1] * sc;
                ctx.fillStyle = h.col;
                ctx.strokeStyle = "#09090b";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(wx, wy, 8, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
              });
            } else if (st.tool === "ffd") {
              // Draw 4x4 Free-Form Deformation Lattice Cage (00:30 Cartoon Animator style)
              const boxW = 480 * activeSelPose.scale;
              const boxH = 520 * activeSelPose.scale;
              const ox = activeSelPose.x - 240 * activeSelPose.scale;
              const oy = activeSelPose.y - 270 * activeSelPose.scale;

              const nodeAt = (row: number, col: number): [number, number] => {
                const idx = row * 4 + col;
                const off = activeSelPose!.ffd[idx] ?? [0, 0];
                return [
                  ox + (col / 3) * boxW + off[0] * activeSelPose!.scale,
                  oy + (row / 3) * boxH + off[1] * activeSelPose!.scale,
                ];
              };

              ctx.save();
              ctx.strokeStyle = "#38bdf8";
              ctx.lineWidth = 1.6;
              for (let r = 0; r < 4; r++) {
                ctx.beginPath();
                for (let c = 0; c < 4; c++) {
                  const [nx, ny] = nodeAt(r, c);
                  if (c === 0) ctx.moveTo(nx, ny);
                  else ctx.lineTo(nx, ny);
                }
                ctx.stroke();
              }
              for (let c = 0; c < 4; c++) {
                ctx.beginPath();
                for (let r = 0; r < 4; r++) {
                  const [nx, ny] = nodeAt(r, c);
                  if (r === 0) ctx.moveTo(nx, ny);
                  else ctx.lineTo(nx, ny);
                }
                ctx.stroke();
              }
              for (let r = 0; r < 4; r++) {
                for (let c = 0; c < 4; c++) {
                  const [nx, ny] = nodeAt(r, c);
                  ctx.fillStyle = "#facc15";
                  ctx.strokeStyle = "#09090b";
                  ctx.lineWidth = 2;
                  ctx.beginPath();
                  ctx.rect(nx - 6, ny - 6, 12, 12);
                  ctx.fill();
                  ctx.stroke();
                }
              }
              ctx.restore();
            }
          }
        }

        ctx.restore(); // end camera transform
        applyPostCompositor(ctx, W, H, st.lighting);

        if (st.tool === "smartbone" && activeSelPose && st.selectedPuppetId) {
          setOverlayPose((prev) =>
            prev &&
            prev.puppetId === st.selectedPuppetId &&
            Math.abs(prev.pose.time - activeSelPose!.time) < 0.02 &&
            Math.abs(prev.pose.smart.headTurn - activeSelPose!.smart.headTurn) < 0.005
              ? prev
              : { puppetId: st.selectedPuppetId!, pose: activeSelPose! },
          );
        }
      }

      // Live Mocap Recording into Timeline Keyframes (~10 samples/sec while playing)
      if (st.playing && useMocap2D.getState().recording && st.selectedPuppetId && liveMocap2DBuffer.smart) {
        mocapRecAccum += dt;
        if (mocapRecAccum >= 0.1) {
          mocapRecAccum = 0;
          st.upsertPuppetKeyframeAt(st.selectedPuppetId, studio2dClock.t, {
            smart: liveMocap2DBuffer.smart,
            ik: liveMocap2DBuffer.ik
              ? { ...evaluatePuppetAt(st.puppets.find((p) => p.id === st.selectedPuppetId)!.keyframes, studio2dClock.t).ik, ...liveMocap2DBuffer.ik }
              : undefined,
          });
        }
      }

      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, [W, H]);

  const toStageSpace = (clientX: number, clientY: number): [number, number] => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return [640, 360];
    const sx = ((clientX - rect.left) / rect.width) * W;
    const sy = ((clientY - rect.top) / rect.height) * H;
    const cam = evaluateCameraAt(useStudioPro2D.getState().cameraKeyframes, studio2dClock.t);
    const rad = (-cam.tilt * Math.PI) / 180;
    const cx = (sx - W / 2) / cam.zoom;
    const cy = (sy - H / 2) / cam.zoom;
    const rx = cx * Math.cos(rad) - cy * Math.sin(rad);
    const ry = cx * Math.sin(rad) + cy * Math.cos(rad);
    return [rx + W / 2 + cam.x * cam.parallax, ry + H / 2 + cam.y * cam.parallax];
  };

  const onPointerDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    const st = useStudioPro2D.getState();
    const [wx, wy] = toStageSpace(e.clientX, e.clientY);

    if (st.tool === "draw" || st.tool === "erase") {
      activeStrokeRef.current = {
        id: uid(),
        tool: st.tool === "erase" ? "eraser" : "pen",
        color: brushColor,
        width: st.tool === "erase" ? brushWidth * 2.5 : brushWidth,
        opacity: 1,
        points: [[wx, wy]],
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (st.tool === "camera") {
      const cam = evaluateCameraAt(st.cameraKeyframes, studio2dClock.t);
      dragRef.current = {
        mode: "camera",
        startX: e.clientX,
        startY: e.clientY,
        origX: cam.x,
        origY: cam.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const sel = st.puppets.find((p) => p.id === st.selectedPuppetId) ?? st.puppets[0];
    if (!sel) return;
    const pose = evaluatePuppetAt(sel.keyframes, studio2dClock.t);

    if (st.tool === "ik") {
      const handles: { mode: "ik-handL" | "ik-handR" | "ik-footL" | "ik-footR"; pt: [number, number] }[] = [
        { mode: "ik-handL", pt: pose.ik.handL },
        { mode: "ik-handR", pt: pose.ik.handR },
        { mode: "ik-footL", pt: pose.ik.footL },
        { mode: "ik-footR", pt: pose.ik.footR },
      ];
      for (const h of handles) {
        const hx = pose.x + h.pt[0] * pose.facing * pose.scale;
        const hy = pose.y + h.pt[1] * pose.scale;
        if (Math.hypot(wx - hx, wy - hy) < 28) {
          dragRef.current = {
            mode: h.mode,
            puppetId: sel.id,
            startX: wx,
            startY: wy,
            origX: h.pt[0],
            origY: h.pt[1],
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }
    }

    if (st.tool === "ffd") {
      const boxW = 480 * pose.scale;
      const boxH = 520 * pose.scale;
      const ox = pose.x - 240 * pose.scale;
      const oy = pose.y - 270 * pose.scale;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const idx = r * 4 + c;
          const off = pose.ffd[idx] ?? [0, 0];
          const nx = ox + (c / 3) * boxW + off[0] * pose.scale;
          const ny = oy + (r / 3) * boxH + off[1] * pose.scale;
          if (Math.hypot(wx - nx, wy - ny) < 26) {
            dragRef.current = {
              mode: "ffd",
              puppetId: sel.id,
              ffdIndex: idx,
              startX: wx,
              startY: wy,
              origX: off[0],
              origY: off[1],
            };
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }
      }
    }

    // Hit-test puppets to select & drag root transform
    for (let i = st.puppets.length - 1; i >= 0; i--) {
      const p = st.puppets[i];
      const pp = evaluatePuppetAt(p.keyframes, studio2dClock.t);
      if (Math.abs(wx - pp.x) < 110 * pp.scale && wy > pp.y - 230 * pp.scale && wy < pp.y + 160 * pp.scale) {
        selectPuppet(p.id);
        dragRef.current = {
          mode: "move",
          puppetId: p.id,
          startX: wx,
          startY: wy,
          origX: pp.x,
          origY: pp.y,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
  };

  const onPointerMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    const [wx, wy] = toStageSpace(e.clientX, e.clientY);
    if (activeStrokeRef.current) {
      activeStrokeRef.current.points.push([wx, wy]);
      return;
    }

    const d = dragRef.current;
    if (!d) return;

    if (d.mode === "camera") {
      upsertCameraKeyframeAt(studio2dClock.t, {
        x: Math.round(d.origX - (e.clientX - d.startX) * 0.9),
        y: Math.round(d.origY - (e.clientY - d.startY) * 0.9),
      });
      return;
    }

    if (!d.puppetId) return;
    const p = useStudioPro2D.getState().puppets.find((x) => x.id === d.puppetId);
    if (!p) return;
    const cur = evaluatePuppetAt(p.keyframes, studio2dClock.t);

    if (d.mode === "move") {
      upsertPuppetKeyframeAt(d.puppetId, studio2dClock.t, {
        x: Math.round(d.origX + (wx - d.startX)),
        y: Math.round(d.origY + (wy - d.startY)),
      });
    } else if (d.mode.startsWith("ik-")) {
      const dx = (wx - d.startX) / (cur.facing * cur.scale);
      const dy = (wy - d.startY) / cur.scale;
      const nextPt: [number, number] = [Math.round(d.origX + dx), Math.round(d.origY + dy)];
      const key = d.mode.replace("ik-", "") as "handL" | "handR" | "footL" | "footR";
      upsertPuppetKeyframeAt(d.puppetId, studio2dClock.t, {
        ik: { ...cur.ik, [key]: nextPt },
      });
    } else if (d.mode === "ffd" && d.ffdIndex !== undefined) {
      const dx = (wx - d.startX) / cur.scale;
      const dy = (wy - d.startY) / cur.scale;
      const nextFfd = cur.ffd.map((pt, idx) =>
        idx === d.ffdIndex ? ([Math.round(d.origX + dx), Math.round(d.origY + dy)] as [number, number]) : pt,
      );
      upsertPuppetKeyframeAt(d.puppetId, studio2dClock.t, { ffd: nextFfd });
    }
  };

  const onPointerUp = () => {
    if (activeStrokeRef.current) {
      const frame = Math.round(studio2dClock.t * fps);
      addDrawStroke(frame, activeStrokeRef.current);
      activeStrokeRef.current = null;
    }
    dragRef.current = null;
  };

  const ratio = W / H;
  const { w, h } = fitAspect(Math.max(200, box.w - 28), Math.max(160, box.h - 24), ratio);

  const curSmart = overlayPose?.pose.smart;

  return (
    <div ref={wrapRef} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#080a0f] p-3">
      {/* Top Left Mode Badge + FFD Quick Warp Strip when FFD tool is active */}
      <div className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1.5">
        <span className="rounded-md bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-1 text-[10px] font-black tracking-wide text-black shadow">
          STUDIO · 2D PRO
        </span>
        <span className="rounded-md bg-black/65 px-2 py-1 text-[10px] font-mono text-slate-300 border border-white/10">
          {tool.toUpperCase()}
        </span>
        {tool === "ffd" && selectedPuppetId && (
          <div className="flex items-center gap-1 rounded-lg border border-sky-400/40 bg-black/80 px-2 py-1 text-[10px]">
            <button
              onClick={() => {
                const next = createIdentityFFD();
                for (let r = 0; r < 4; r++) {
                  for (let c = 0; c < 4; c++) {
                    next[r * 4 + c] = [(c - 1.5) * 14, (3 - r) * 18];
                  }
                }
                upsertPuppetKeyframeAt(selectedPuppetId, studio2dClock.t, { ffd: next, squashX: 1.15, squashY: 0.85 });
              }}
              className="rounded bg-sky-500/20 px-2 py-0.5 font-bold text-sky-200 hover:bg-sky-500/35"
            >
              Squash
            </button>
            <button
              onClick={() => {
                const next = createIdentityFFD();
                for (let r = 0; r < 4; r++) {
                  for (let c = 0; c < 4; c++) {
                    next[r * 4 + c] = [(1.5 - c) * 10, (r - 1.5) * -22];
                  }
                }
                upsertPuppetKeyframeAt(selectedPuppetId, studio2dClock.t, { ffd: next, squashX: 0.86, squashY: 1.18 });
              }}
              className="rounded bg-amber-500/20 px-2 py-0.5 font-bold text-amber-200 hover:bg-amber-500/35"
            >
              Stretch
            </button>
            <button
              onClick={() =>
                upsertPuppetKeyframeAt(selectedPuppetId, studio2dClock.t, { ffd: createIdentityFFD(), squashX: 1, squashY: 1 })
              }
              className="rounded bg-white/10 px-2 py-0.5 font-semibold text-slate-200 hover:bg-white/20"
            >
              Reset Cage
            </button>
          </div>
        )}
      </div>

      {/* Live Webcam PIP (Character Animator style) */}
      {mocapActive && (
        <div className="absolute right-3 top-3 z-20 overflow-hidden rounded-xl border-2 border-emerald-400/70 bg-black shadow-2xl">
          <video ref={pipVideoRef} muted playsInline className="h-24 w-32 -scale-x-100 object-cover" />
          <div className="flex items-center justify-between bg-black/80 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
            <span>{mocapRecording ? "● REC LIVE" : "LIVE CAM"}</span>
            <span>{Math.round(liveMocap2DBuffer.micLevel * 100)}% MIC</span>
          </div>
        </div>
      )}

      {/* Moho-Style Floating On-Canvas Smart Bone Dials (01:43 in video!) */}
      {tool === "smartbone" && curSmart && selectedPuppetId && (
        <div className="pointer-events-auto absolute bottom-4 left-4 z-20 w-56 rounded-xl border border-amber-400/40 bg-[#10131b]/90 p-3 backdrop-blur shadow-2xl space-y-2 text-[10px]">
          <div className="flex items-center justify-between font-bold text-amber-300">
            <span>SMART BONE DIALS</span>
            <Orbit className="h-3.5 w-3.5" />
          </div>
          {(
            [
              { key: "headTurn", label: "Head Turn (2.5D)", min: -1, max: 1, step: 0.05 },
              { key: "bodyTurn", label: "Body Turn", min: -1, max: 1, step: 0.05 },
              { key: "headTilt", label: "Head Tilt °", min: -25, max: 25, step: 1 },
              { key: "browMood", label: "Eyebrows", min: -1, max: 1, step: 0.05 },
              { key: "smile", label: "Smile / Frown", min: -1, max: 1, step: 0.05 },
              { key: "mouthOpen", label: "Mouth Open", min: 0, max: 1, step: 0.05 },
            ] as const
          ).map((sl) => (
            <div key={sl.key}>
              <div className="flex justify-between text-slate-300">
                <span>{sl.label}</span>
                <span className="font-mono text-amber-200">{Number(curSmart[sl.key]).toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={sl.min}
                max={sl.max}
                step={sl.step}
                value={curSmart[sl.key]}
                onChange={(e) =>
                  upsertPuppetKeyframeAt(selectedPuppetId, studio2dClock.t, {
                    smart: { ...curSmart, [sl.key]: parseFloat(e.target.value) },
                  })
                }
                className="w-full accent-amber-400"
              />
            </div>
          ))}
        </div>
      )}

      {/* Stage Canvas */}
      <div
        className="relative overflow-hidden rounded-md shadow-2xl ring-1 ring-white/15"
        style={{ width: w || "100%", height: h || "100%" }}
      >
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
          className={cn(
            "h-full w-full block touch-none",
            tool === "draw" || tool === "erase" ? "cursor-crosshair" : tool === "camera" ? "cursor-move" : "cursor-grab",
          )}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Right Inspectors: Rig/Smart, 2.5D FX, Draw/Onion, Mocap & Voice            */
/* -------------------------------------------------------------------------- */

function RigInspector({ puppet }: { puppet: ReturnType<typeof useStudioPro2D.getState>["puppets"][number] | null }) {
  const time = useStudioPro2D((s) => s.time);
  const addPuppet = useStudioPro2D((s) => s.addPuppet);
  const removePuppet = useStudioPro2D((s) => s.removePuppet);
  const patchPuppetColors = useStudioPro2D((s) => s.patchPuppetColors);
  const patchPuppetSprings = useStudioPro2D((s) => s.patchPuppetSprings);
  const upsertPuppetKeyframeAt = useStudioPro2D((s) => s.upsertPuppetKeyframeAt);

  const curPose = useMemo(() => (puppet ? evaluatePuppetAt(puppet.keyframes, time) : null), [puppet, time]);

  return (
    <div className="space-y-4 text-xs">
      <div>
        <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Add Pro Puppet Rig
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {PUPPET_TEMPLATES.map((tpl) => (
            <button
              key={tpl.kind}
              onClick={() => addPuppet(tpl.kind)}
              className="rounded-lg border border-white/10 bg-[#1a1e2a] p-2 text-left hover:border-amber-400/60"
            >
              <div className="font-bold text-white">{tpl.name}</div>
              <div className="truncate text-[9.5px] text-slate-400">{tpl.tagline}</div>
            </button>
          ))}
        </div>
      </div>

      {puppet && curPose && (
        <>
          <div className="flex items-center justify-between border-t border-white/10 pt-3">
            <div>
              <div className="font-bold text-amber-300">{puppet.name}</div>
              <div className="text-[10px] text-slate-400">Switch Layers, Springs & Smart Bones</div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() =>
                  upsertPuppetKeyframeAt(puppet.id, time, { facing: curPose.facing === 1 ? -1 : 1 })
                }
                className="rounded bg-white/10 px-2 py-1 text-[10px] font-bold hover:bg-white/20"
              >
                Flip ↔
              </button>
              <button
                onClick={() => removePuppet(puppet.id)}
                className="rounded bg-rose-500/20 p-1.5 text-rose-300 hover:bg-rose-500/35"
                title="Delete puppet"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Switch Layers: Hands & Mouth Visemes */}
          <div className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
            <div className="text-[10px] font-bold uppercase text-sky-300">Switch Layers (Hands & Visemes)</div>
            <div>
              <span className="text-[10px] text-slate-400">Left Hand Pose</span>
              <div className="mt-1 flex flex-wrap gap-1">
                {HAND_POSES.map((hp) => (
                  <button
                    key={hp}
                    onClick={() => upsertPuppetKeyframeAt(puppet.id, time, { handL: hp })}
                    className={cn(
                      "rounded px-2 py-0.5 text-[10px] font-semibold capitalize",
                      curPose.handL === hp ? "bg-sky-500 text-black" : "bg-white/10 text-slate-300",
                    )}
                  >
                    {hp}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="text-[10px] text-slate-400">Right Hand Pose</span>
              <div className="mt-1 flex flex-wrap gap-1">
                {HAND_POSES.map((hp) => (
                  <button
                    key={hp}
                    onClick={() => upsertPuppetKeyframeAt(puppet.id, time, { handR: hp })}
                    className={cn(
                      "rounded px-2 py-0.5 text-[10px] font-semibold capitalize",
                      curPose.handR === hp ? "bg-amber-400 text-black" : "bg-white/10 text-slate-300",
                    )}
                  >
                    {hp}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="text-[10px] text-slate-400">Mouth Viseme Switch</span>
              <div className="mt-1 flex flex-wrap gap-1">
                {VISEME_LIST.map((v) => (
                  <button
                    key={v}
                    onClick={() => upsertPuppetKeyframeAt(puppet.id, time, { viseme: v })}
                    className={cn(
                      "rounded px-2 py-0.5 text-[10px] font-bold",
                      curPose.viseme === v ? "bg-pink-500 text-white" : "bg-white/10 text-slate-300",
                    )}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Smart Bone Quick Sliders */}
          <div className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-amber-300">
              <span>Smart Bones</span>
              <Sliders className="h-3 w-3" />
            </div>
            <label className="block text-[10px] text-slate-400">
              2.5D Head Turn ({curPose.smart.headTurn.toFixed(2)})
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={curPose.smart.headTurn}
                onChange={(e) =>
                  upsertPuppetKeyframeAt(puppet.id, time, {
                    smart: { ...curPose.smart, headTurn: parseFloat(e.target.value) },
                  })
                }
                className="mt-1 w-full accent-amber-400"
              />
            </label>
            <label className="block text-[10px] text-slate-400">
              Squash & Stretch ({curPose.squashY.toFixed(2)})
              <input
                type="range"
                min={0.75}
                max={1.25}
                step={0.02}
                value={curPose.squashY}
                onChange={(e) => {
                  const sy = parseFloat(e.target.value);
                  const sx = Number((2 - sy).toFixed(2));
                  upsertPuppetKeyframeAt(puppet.id, time, { squashX: sx, squashY: sy });
                }}
                className="mt-1 w-full accent-amber-400"
              />
            </label>
          </div>

          {/* Spring Physics (Cartoon Animator 00:37) */}
          <div className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
            <div className="text-[10px] font-bold uppercase text-emerald-300">Spring Hair / Hat / Scarf Physics</div>
            <label className="block text-[10px] text-slate-400">
              Hair / Scarf Bounce ({puppet.springs.hairBounce.toFixed(1)}x)
              <input
                type="range"
                min={0}
                max={2.2}
                step={0.1}
                value={puppet.springs.hairBounce}
                onChange={(e) =>
                  patchPuppetSprings(puppet.id, {
                    hairBounce: parseFloat(e.target.value),
                    hatBounce: parseFloat(e.target.value),
                    scarfBounce: parseFloat(e.target.value),
                  })
                }
                className="mt-1 w-full accent-emerald-400"
              />
            </label>
            <label className="block text-[10px] text-slate-400">
              Spring Stiffness ({puppet.springs.stiffness})
              <input
                type="range"
                min={60}
                max={260}
                step={10}
                value={puppet.springs.stiffness}
                onChange={(e) => patchPuppetSprings(puppet.id, { stiffness: parseFloat(e.target.value) })}
                className="mt-1 w-full accent-emerald-400"
              />
            </label>
          </div>

          {/* Colors */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { k: "skin", label: "Skin" },
                { k: "hair", label: "Hair" },
                { k: "primary", label: "Top" },
              ] as const
            ).map((item) => (
              <label key={item.k} className="text-[10px] text-slate-400">
                {item.label}
                <input
                  type="color"
                  value={puppet.colors[item.k]}
                  onChange={(e) => patchPuppetColors(puppet.id, { [item.k]: e.target.value })}
                  className="mt-1 h-7 w-full cursor-pointer rounded bg-transparent"
                />
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function EnvironmentInspector() {
  const sceneEnv = useStudioPro2D((s) => s.sceneEnv);
  const setSceneEnv = useStudioPro2D((s) => s.setSceneEnv);
  const lighting = useStudioPro2D((s) => s.lighting);
  const setLighting = useStudioPro2D((s) => s.setLighting);
  const time = useStudioPro2D((s) => s.time);
  const cameraKeyframes = useStudioPro2D((s) => s.cameraKeyframes);
  const upsertCameraKeyframeAt = useStudioPro2D((s) => s.upsertCameraKeyframeAt);
  const cam = evaluateCameraAt(cameraKeyframes, time);

  return (
    <div className="space-y-4 text-xs">
      <div>
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <Layers className="h-3.5 w-3.5 text-amber-400" /> 2.5D Parallax Worlds
        </div>
        <div className="space-y-1.5">
          {SCENE_PRESETS.map((sc) => (
            <button
              key={sc.id}
              onClick={() => setSceneEnv(sc.id)}
              className={cn(
                "w-full rounded-lg border px-3 py-2 text-left transition",
                sceneEnv === sc.id ? "border-amber-400 bg-amber-500/15 text-white" : "border-white/10 bg-[#1a1e2a] text-slate-300",
              )}
            >
              <div className="font-bold">{sc.name}</div>
              <div className="text-[10px] text-slate-400">{sc.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
        <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-amber-300">
          <Sparkles className="h-3 w-3" /> Cinema Lighting & Bloom
        </div>
        <label className="block text-[10px] text-slate-400">
          Glow / Bloom ({lighting.bloom.toFixed(2)})
          <input
            type="range"
            min={0}
            max={1.5}
            step={0.05}
            value={lighting.bloom}
            onChange={(e) => setLighting({ bloom: parseFloat(e.target.value) })}
            className="mt-1 w-full accent-amber-400"
          />
        </label>
        <label className="block text-[10px] text-slate-400">
          Rim Light Intensity ({lighting.rimLight.toFixed(2)})
          <input
            type="range"
            min={0}
            max={1.2}
            step={0.05}
            value={lighting.rimLight}
            onChange={(e) => setLighting({ rimLight: parseFloat(e.target.value) })}
            className="mt-1 w-full accent-amber-400"
          />
        </label>
        <label className="block text-[10px] text-slate-400">
          Vignette ({lighting.vignette.toFixed(2)})
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={lighting.vignette}
            onChange={(e) => setLighting({ vignette: parseFloat(e.target.value) })}
            className="mt-1 w-full accent-amber-400"
          />
        </label>
        <label className="flex items-center gap-2 pt-1 text-[11px] text-slate-300">
          <input type="checkbox" checked={lighting.dust} onChange={(e) => setLighting({ dust: e.target.checked })} />
          Floating Dust Motes
        </label>
      </div>

      <div className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
        <div className="text-[10px] font-bold uppercase text-sky-300">2.5D Camera Controls</div>
        <label className="block text-[10px] text-slate-400">
          Zoom ({cam.zoom.toFixed(2)}x)
          <input
            type="range"
            min={0.7}
            max={2.0}
            step={0.05}
            value={cam.zoom}
            onChange={(e) => upsertCameraKeyframeAt(time, { zoom: parseFloat(e.target.value) })}
            className="mt-1 w-full accent-sky-400"
          />
        </label>
        <label className="block text-[10px] text-slate-400">
          Parallax Strength ({cam.parallax.toFixed(2)})
          <input
            type="range"
            min={0}
            max={2}
            step={0.1}
            value={cam.parallax}
            onChange={(e) => upsertCameraKeyframeAt(time, { parallax: parseFloat(e.target.value) })}
            className="mt-1 w-full accent-sky-400"
          />
        </label>
      </div>
    </div>
  );
}

function DrawInspector() {
  const fps = useStudioPro2D((s) => s.fps);
  const time = useStudioPro2D((s) => s.time);
  const onionSkin = useStudioPro2D((s) => s.onionSkin);
  const brushColor = useStudioPro2D((s) => s.brushColor);
  const brushWidth = useStudioPro2D((s) => s.brushWidth);
  const drawFrames = useStudioPro2D((s) => s.drawFrames);

  const setOnionSkin = useStudioPro2D((s) => s.setOnionSkin);
  const setBrushColor = useStudioPro2D((s) => s.setBrushColor);
  const setBrushWidth = useStudioPro2D((s) => s.setBrushWidth);
  const clearDrawFrame = useStudioPro2D((s) => s.clearDrawFrame);
  const copyPrevDrawFrame = useStudioPro2D((s) => s.copyPrevDrawFrame);
  const setTool = useStudioPro2D((s) => s.setTool);

  const frame = Math.round(time * fps);
  const strokeCount = drawFrames[frame]?.length ?? 0;

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-white/10 bg-black/25 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white">Cel Frame #{frame}</span>
          <span className="text-[10px] text-slate-400">{strokeCount} strokes</span>
        </div>
        <div className="flex gap-1.5">
          <button
            onClick={() => setTool("draw")}
            className="flex-1 rounded-lg bg-amber-400 py-1.5 text-[11px] font-bold text-black hover:bg-amber-300"
          >
            ✏ Pen
          </button>
          <button
            onClick={() => setTool("erase")}
            className="flex-1 rounded-lg bg-white/10 py-1.5 text-[11px] font-bold text-white hover:bg-white/20"
          >
            ⌫ Eraser
          </button>
        </div>

        <div>
          <div className="mb-1 text-[10px] text-slate-400">Stroke Color</div>
          <div className="flex flex-wrap gap-1.5">
            {BRUSH_SWATCHES.map((hex) => (
              <button
                key={hex}
                onClick={() => setBrushColor(hex)}
                className={cn(
                  "h-6 w-6 rounded-full border-2",
                  brushColor === hex ? "border-white scale-110" : "border-white/20",
                )}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>

        <label className="block text-[10px] text-slate-400">
          Brush Size ({brushWidth}px)
          <input
            type="range"
            min={2}
            max={28}
            step={1}
            value={brushWidth}
            onChange={(e) => setBrushWidth(parseInt(e.target.value, 10))}
            className="mt-1 w-full accent-amber-400"
          />
        </label>

        <div className="flex gap-1.5 pt-1">
          <button
            onClick={() => copyPrevDrawFrame(frame)}
            className="flex flex-1 items-center justify-center gap-1 rounded bg-white/10 py-1.5 text-[10px] font-semibold hover:bg-white/20"
          >
            <Copy className="h-3 w-3" /> Duplicate Prev
          </button>
          <button
            onClick={() => clearDrawFrame(frame)}
            className="flex flex-1 items-center justify-center gap-1 rounded bg-rose-500/20 py-1.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/35"
          >
            <Trash2 className="h-3 w-3" /> Clear Frame
          </button>
        </div>
      </div>

      {/* Onion Skinning Controls */}
      <div className="rounded-xl border border-white/10 bg-black/25 p-3 space-y-2">
        <label className="flex items-center justify-between font-bold text-slate-200">
          <span>Onion Skinning (Red / Green)</span>
          <input
            type="checkbox"
            checked={onionSkin.enabled}
            onChange={(e) => setOnionSkin({ enabled: e.target.checked })}
          />
        </label>
        <label className="block text-[10px] text-slate-400">
          Ghost Opacity ({Math.round(onionSkin.opacity * 100)}%)
          <input
            type="range"
            min={0.1}
            max={0.8}
            step={0.05}
            value={onionSkin.opacity}
            onChange={(e) => setOnionSkin({ opacity: parseFloat(e.target.value) })}
            className="mt-1 w-full accent-sky-400"
          />
        </label>
        <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
          <div>
            Prev (Red): {onionSkin.prevCount}
            <input
              type="range"
              min={0}
              max={4}
              value={onionSkin.prevCount}
              onChange={(e) => setOnionSkin({ prevCount: parseInt(e.target.value, 10) })}
              className="w-full accent-rose-400"
            />
          </div>
          <div>
            Next (Green): {onionSkin.nextCount}
            <input
              type="range"
              min={0}
              max={4}
              value={onionSkin.nextCount}
              onChange={(e) => setOnionSkin({ nextCount: parseInt(e.target.value, 10) })}
              className="w-full accent-emerald-400"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function MocapVoiceInspector({ puppet }: { puppet: ReturnType<typeof useStudioPro2D.getState>["puppets"][number] | null }) {
  const active = useMocap2D((s) => s.active);
  const loading = useMocap2D((s) => s.loading);
  const recording = useMocap2D((s) => s.recording);
  const error = useMocap2D((s) => s.error);
  const time = useStudioPro2D((s) => s.time);
  const setPlaying = useStudioPro2D((s) => s.setPlaying);
  const upsertPuppetKeyframeAt = useStudioPro2D((s) => s.upsertPuppetKeyframeAt);
  const [dialogue, setDialogue] = useState("Watch me act live with webcam & voice!");

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 font-bold text-emerald-200">
          <Activity className="h-4 w-4" /> Live Webcam + Mic Puppet Capture
        </div>
        <p className="text-[11px] text-slate-300">
          Drives head turn, eye gaze, blinks, eyebrows, arms & lip-sync live on the selected puppet (Adobe Character Animator style).
        </p>

        {error && <div className="rounded bg-rose-500/20 p-2 text-[11px] text-rose-200">{error}</div>}

        {!active ? (
          <div className="flex flex-col gap-1.5">
            <button
              disabled={loading}
              onClick={() => void startMocap2D({ webcam: true, mic: true })}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-400 py-2 font-bold text-black hover:bg-emerald-300 disabled:opacity-50"
            >
              <Video className="h-4 w-4" /> {loading ? "Loading AI Models..." : "Start Webcam + Mic"}
            </button>
            <button
              disabled={loading}
              onClick={() => void startMocap2D({ webcam: false, mic: true })}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
            >
              <Mic className="h-3.5 w-3.5" /> Mic Lip-Sync Only
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <button
              onClick={() => {
                const nextRec = !recording;
                useMocap2D.setState({ recording: nextRec });
                setPlaying(nextRec);
              }}
              className={cn(
                "rounded-lg py-2 font-bold transition",
                recording ? "bg-red-500 text-white animate-pulse" : "bg-amber-400 text-black hover:bg-amber-300",
              )}
            >
              {recording ? "■ Stop Recording Take" : "● Record Live Performance"}
            </button>
            <button
              onClick={() => stopMocap2D()}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/20"
            >
              <VideoOff className="h-3.5 w-3.5" /> Stop Capture
            </button>
          </div>
        )}
      </div>

      {puppet && (
        <div className="rounded-xl border border-white/10 bg-black/25 p-3 space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-sky-300">
            <Volume2 className="h-4 w-4" /> Keyframe Speech & Dialogue
          </div>
          <input
            value={dialogue}
            onChange={(e) => setDialogue(e.target.value)}
            className="w-full rounded border border-white/10 bg-black/40 px-2.5 py-1.5 text-white outline-none focus:border-sky-400"
          />
          <button
            onClick={() => {
              upsertPuppetKeyframeAt(puppet.id, time, { say: dialogue, viseme: "AI" });
              speakBrowser(dialogue, { preset: puppet.kind === "luna" || puppet.kind === "pepper" ? "female" : "male" });
            }}
            className="w-full rounded-lg bg-sky-500 py-1.5 font-bold text-black hover:bg-sky-400"
          >
            Set Speech Keyframe @ {time.toFixed(1)}s
          </button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Bottom Pro Multi-Track Keyframe Timeline & Curve Easing Bar                */
/* -------------------------------------------------------------------------- */

function Studio2DTimeline({ selectedPuppetId }: { selectedPuppetId: string | null }) {
  const fps = useStudioPro2D((s) => s.fps);
  const duration = useStudioPro2D((s) => s.duration);
  const time = useStudioPro2D((s) => s.time);
  const playing = useStudioPro2D((s) => s.playing);
  const loop = useStudioPro2D((s) => s.loop);
  const puppets = useStudioPro2D((s) => s.puppets);
  const cameraKeyframes = useStudioPro2D((s) => s.cameraKeyframes);
  const drawFrames = useStudioPro2D((s) => s.drawFrames);
  const rec = useStudioPro2D((s) => s.rec);

  const setTime = useStudioPro2D((s) => s.setTime);
  const setPlaying = useStudioPro2D((s) => s.setPlaying);
  const setLoop = useStudioPro2D((s) => s.setLoop);
  const upsertPuppetKeyframeAt = useStudioPro2D((s) => s.upsertPuppetKeyframeAt);
  const upsertCameraKeyframeAt = useStudioPro2D((s) => s.upsertCameraKeyframeAt);
  const deletePuppetKeyframe = useStudioPro2D((s) => s.deletePuppetKeyframe);
  const reset = useStudioPro2D((s) => s.reset);

  const [ease, setEase] = useState<EaseMode>("easeInOut");
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => {
    if (!confirmReset) return;
    const t = window.setTimeout(() => setConfirmReset(false), 3500);
    return () => window.clearTimeout(t);
  }, [confirmReset]);
  const pxPerSec = 95;
  const selPuppet = puppets.find((p) => p.id === selectedPuppetId) ?? puppets[0] ?? null;
  const curFrame = Math.round(time * fps);
  const totalFrames = Math.round(duration * fps);
  const drawFrameNums = useMemo(
    () =>
      Object.keys(drawFrames)
        .map((n) => parseInt(n, 10))
        .filter((n) => (drawFrames[n]?.length ?? 0) > 0),
    [drawFrames],
  );

  const scrub = (e: RPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    setTime(Math.min(duration, x / pxPerSec));
  };

  return (
    <section className="flex h-[220px] shrink-0 flex-col border-t border-white/10 bg-[#10131a]">
      {/* Transport & Keyframe Easing Bar */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/10 px-3 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setTime(0)}
            className="rounded p-1.5 text-slate-300 hover:bg-white/10"
            title="Go to start"
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            onClick={() => setTime(Math.max(0, (curFrame - 1) / fps))}
            className="rounded bg-white/5 px-2 py-1 font-mono text-[10px] text-slate-200 hover:bg-white/15"
            title="Prev frame"
          >
            -1f
          </button>
          <button
            onClick={() => {
              if (playing) {
                setPlaying(false);
                stopSpeaking();
              } else {
                if (time >= duration) setTime(0);
                setPlaying(true);
              }
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-400 text-black shadow hover:scale-105 transition"
          >
            {playing ? <Pause className="h-4 w-4 fill-black" /> : <Play className="h-4 w-4 fill-black ml-0.5" />}
          </button>
          <button
            onClick={() => setTime(Math.min(duration, (curFrame + 1) / fps))}
            className="rounded bg-white/5 px-2 py-1 font-mono text-[10px] text-slate-200 hover:bg-white/15"
            title="Next frame"
          >
            +1f
          </button>
          <span className="ml-2 font-mono text-[11px] text-slate-300">
            {fmtTime(time)} · <span className="text-amber-300">F{String(curFrame).padStart(3, "0")}</span>/{totalFrames}
          </span>
          <button
            onClick={() => setLoop(!loop)}
            className={cn("rounded p-1.5", loop ? "text-amber-400" : "text-slate-500")}
            title="Loop"
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={ease}
            onChange={(e) => {
              const next = e.target.value as EaseMode;
              setEase(next);
              if (selPuppet) upsertPuppetKeyframeAt(selPuppet.id, time, { ease: next });
            }}
            className="rounded border border-white/10 bg-[#181c26] px-2 py-1 text-[11px] text-slate-200 outline-none"
            title="Curve Easing for Keyframe"
          >
            {EASE_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>

          {selPuppet && (
            <button
              onClick={() => upsertPuppetKeyframeAt(selPuppet.id, time, { ease })}
              className="flex items-center gap-1 rounded-md bg-sky-500/20 border border-sky-400/40 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/35"
            >
              <Plus className="h-3 w-3" /> Key Rig
            </button>
          )}
          <button
            onClick={() => upsertCameraKeyframeAt(time, { ease })}
            className="flex items-center gap-1 rounded-md bg-indigo-500/20 border border-indigo-400/40 px-2.5 py-1 text-[11px] font-bold text-indigo-200 hover:bg-indigo-500/35"
          >
            <Camera className="h-3 w-3" /> + Cam Key
          </button>
          <button
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true);
                return;
              }
              setConfirmReset(false);
              reset();
            }}
            className={cn(
              "flex items-center gap-1 rounded px-1.5 py-1.5 text-[11px] font-bold transition",
              confirmReset
                ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50"
                : "text-slate-400 hover:bg-white/10 hover:text-white",
            )}
            title="Reset Studio 2D"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {confirmReset && <span>Confirm?</span>}
          </button>
          <button
            onClick={() => exportStudio2DVideo("studio-2d")}
            disabled={rec === "recording"}
            className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-1.5 text-[11px] font-black text-black hover:brightness-110 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> {rec === "recording" ? "Rendering..." : "Export WebM"}
          </button>
        </div>
      </div>

      {/* Track Sheet */}
      <div className="flex min-h-0 flex-1 overflow-auto">
        <div className="sticky left-0 z-10 flex w-[142px] shrink-0 flex-col border-r border-white/10 bg-[#10131a] text-[11px] font-semibold">
          <div className="h-6 border-b border-white/10 px-2 flex items-center text-[10px] text-slate-500">24 FPS</div>
          <div className="h-9 border-b border-white/10 px-2.5 flex items-center gap-1.5 text-indigo-300">
            <Camera className="h-3 w-3" /> 2.5D Camera
          </div>
          <div className="h-9 border-b border-white/10 px-2.5 flex items-center gap-1.5 text-amber-300 truncate">
            <Film className="h-3 w-3" /> {selPuppet?.name ?? "Puppet"} Keys
          </div>
          <div className="h-9 border-b border-white/10 px-2.5 flex items-center gap-1.5 text-sky-300">
            <PenTool className="h-3 w-3" /> Draw / Onion Cel
          </div>
        </div>

        <div className="relative flex-1" style={{ minWidth: duration * pxPerSec + 80 }}>
          {/* Ruler */}
          <div
            onPointerDown={scrub}
            className="relative flex h-6 cursor-pointer items-end border-b border-white/10 bg-[#151822]"
          >
            {Array.from({ length: Math.ceil(duration) + 1 }, (_, i) => (
              <div key={i} style={{ left: i * pxPerSec }} className="absolute bottom-0 text-[10px] text-slate-400 pl-1">
                {i}s
              </div>
            ))}
          </div>

          {/* Playhead */}
          <div
            style={{ left: time * pxPerSec }}
            className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
          />

          {/* 2.5D Camera Keyframe Track */}
          <div className="relative h-9 border-b border-white/10 bg-[#0d1017]">
            {cameraKeyframes.map((ck) => (
              <button
                key={ck.id}
                onClick={() => setTime(ck.time)}
                style={{ left: ck.time * pxPerSec - 6 }}
                title={`Camera Key @ ${ck.time.toFixed(2)}s (Zoom ${ck.zoom.toFixed(2)}x)`}
                className="absolute top-2.5 h-3.5 w-3.5 rotate-45 border border-white/70 bg-indigo-500 hover:scale-125 transition"
              />
            ))}
          </div>

          {/* Puppet Keyframe Diamonds (Right-click or Alt-click deletes) */}
          <div className="relative h-9 border-b border-white/10 bg-[#11141c]">
            {selPuppet?.keyframes.map((kf) => (
              <button
                key={kf.id}
                onClick={(e) => {
                  if (e.altKey) deletePuppetKeyframe(selPuppet.id, kf.id);
                  else setTime(kf.time);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  deletePuppetKeyframe(selPuppet.id, kf.id);
                }}
                style={{ left: kf.time * pxPerSec - 7 }}
                title={`Rig Key @ ${kf.time.toFixed(2)}s (${kf.ease}) · Right-click to delete`}
                className="absolute top-2.5 h-4 w-4 rotate-45 border border-black bg-amber-400 shadow hover:scale-125 transition"
              />
            ))}
          </div>

          {/* Hand-Drawn Frame-by-Frame Cells */}
          <div className="relative h-9 border-b border-white/10 bg-[#0d1017]">
            {drawFrameNums.map((fNum) => {
              const sec = fNum / fps;
              return (
                <button
                  key={fNum}
                  onClick={() => setTime(sec)}
                  style={{ left: sec * pxPerSec, width: Math.max(5, pxPerSec / fps) }}
                  title={`Drawn Cel Frame #${fNum}`}
                  className="absolute top-1.5 h-6 rounded-sm border border-sky-300/60 bg-sky-500/40 hover:bg-sky-400/70"
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
