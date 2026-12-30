import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  MessageSquare,
  Play,
  Plus,
  Repeat,
  RotateCw,
  Search,
  Shuffle,
  Snowflake,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Video,
  Wrench,
} from 'lucide-react';
import { registerCustomGlbModel } from '../engine/characterBuilder';
import {
  ANIMAL_PRESETS,
  ARM_KEYS,
  BASE_PROP_NAMES,
  BASE_SHOTS,
  BODY_BASES,
  CHARACTER_PRESETS,
  DRESS_PATTERNS,
  EXTRA_SHOTS,
  FACE_KEYS,
  getDisplayName,
  HEAD_KEYS,
  INDIAN_DRESS_PRESETS,
  JEWELRY,
  LEG_KEYS,
  MOTION_MODES,
  OUTFITS,
  PROP_FORMS,
  PROP_SIZES,
  QUICK_ACTIONS,
  SET_IDS,
  SETS,
  SIZE_LABELS,
  SIZE_SCALES,
  SKIN_LABELS,
  SKIN_TONES,
  SPEED_VALUES,
} from '../engine/constants';
import type {
  ActionMode,
  InspectorTab,
  PropPartDef,
  PropShape,
  SceneData,
  SetId,
  StageObject,
} from '../types/studio';
import { SandboxPreview } from './SandboxPreview';

interface InspectorPanelProps {
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  scene: SceneData;
  selectedObj: StageObject | null;
  time: number;
  customProps: Record<string, PropPartDef[]>;
  allProps: Record<string, PropPartDef[]>;
  mocapLive: boolean;
  mocapArmed: boolean;
  mocapStatus: string;
  onAddCharacter: (typeName: string) => void;
  onAddNPCs: () => void;
  onAddProp: (typeName: string) => void;
  onDeleteCustomProp: (name: string) => void;
  onRotateSelected: () => void;
  onSetFacing: (angle: number) => void;
  onScaleSelected: (scale: number) => void;
  onRedressSelected?: (typeName: string) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onApplyAction: (
    action: string,
    opts?: { dur?: number; mode?: ActionMode; freezeAt?: number },
  ) => void;
  onWalkDirection: (dx: number, dz: number, run?: boolean) => void;
  onAddShot: (shot: string) => void;
  onSaveCamera: () => void;
  onSelectSet: (setId: SetId) => void;
  onToggleFaceSpeaker: () => void;
  onAddCaption: (text: string, who: number, dur: number) => void;
  onDeleteCaption: (index: number) => void;
  onUpdateCaption: (index: number, text: string) => void;
  onSeek: (t: number) => void;
  onStartMocap: (videoEl: HTMLVideoElement, fullBody: boolean) => void;
  onRecordMocapTake: () => void;
  onStopMocap: () => void;
  onClearMocapTake: () => void;
  onSaveCustomProp: (name: string, parts: PropPartDef[], addToStage?: boolean) => void;
}

const TABS: InspectorTab[] = ['Cast', 'Act', 'Camera', 'Words', 'Mocap', 'Build'];

const TOTAL_COMBOS =
  ARM_KEYS.length *
  LEG_KEYS.length *
  HEAD_KEYS.length *
  FACE_KEYS.length *
  SPEED_VALUES.length;

const MOVEMENT_PRESETS: { label: string; code: string }[] = [
  { label: 'March', code: 'swing|march|still|focus|1' },
  { label: 'Bhangra', code: 'up|bhangra|bob|happy|1.4' },
  { label: 'Kick', code: 'hips|kick|still|focus|1' },
  { label: 'Swim', code: 'swim|kick|left|focus|1' },
  { label: 'Fly', code: 'fly|hop|up|happy|1.4' },
  { label: 'Drum', code: 'drum|stand|bob|happy|1.4' },
  { label: 'Clap', code: 'clap|stand|nod|happy|1' },
  { label: 'Row', code: 'row|sit|nod|focus|1' },
  { label: 'Punch', code: 'punch|lunge|still|angry|1.4' },
  { label: 'Think', code: 'think|stand|tilt|focus|0.7' },
  { label: 'Salute', code: 'salute|stand|still|calm|1' },
  { label: 'Phone', code: 'phone|stand|tilt|happy|1' },
  { label: 'Kneel', code: 'namaste|kneel|down|calm|0.7' },
  { label: 'Tiptoe', code: 'rest|tiptoe|left|focus|1' },
  { label: 'Shuffle', code: 'swing|shuffle|bob|happy|1.4' },
  { label: 'Lunge', code: 'hips|lunge|still|focus|1' },
  { label: 'Squat', code: 'up|squat|still|focus|1' },
  { label: 'Hop', code: 'up|hop|bob|happy|1.4' },
  { label: 'Sprint', code: 'swing|run|still|focus|1.4' },
  { label: 'Cheer', code: 'up|hop|nod|happy|1' },
];

const labelCls = 'text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 tracking-tight';
const chipBtn =
  'h-8 px-2.5 rounded-lg text-xs font-medium bg-neutral-100 dark:bg-white/[0.06] text-neutral-800 dark:text-neutral-200 ' +
  'hover:bg-neutral-200 dark:hover:bg-white/12 transition-colors whitespace-nowrap cursor-pointer';
const inputCls =
  'h-8 px-2.5 rounded-lg text-xs bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200 dark:border-white/10 ' +
  'text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-amber-500';
const selectCls =
  'h-8 px-2 rounded-lg text-xs bg-neutral-100 dark:bg-[#232630] border border-neutral-200 dark:border-white/10 ' +
  'text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500';

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  tab,
  onTabChange,
  scene,
  selectedObj,
  time,
  customProps,
  allProps,
  mocapLive,
  mocapArmed,
  mocapStatus,
  onAddCharacter,
  onAddNPCs,
  onAddProp,
  onDeleteCustomProp,
  onRotateSelected,
  onSetFacing,
  onScaleSelected,
  onRedressSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onApplyAction,
  onWalkDirection,
  onAddShot,
  onSaveCamera,
  onSelectSet,
  onToggleFaceSpeaker,
  onAddCaption,
  onDeleteCaption,
  onUpdateCaption,
  onSeek,
  onStartMocap,
  onRecordMocapTake,
  onStopMocap,
  onClearMocapTake,
  onSaveCustomProp,
}) => {
  // Cast / Custom Character state
  const [propSearch, setPropSearch] = useState('');
  const [charName, setCharName] = useState('');
  const [skinIdx, setSkinIdx] = useState(1);
  const [outfitIdx, setOutfitIdx] = useState(0);
  const [bodyIdx, setBodyIdx] = useState(1);
  const [patternIdx, setPatternIdx] = useState(1);
  const [c1, setC1] = useState('#dc2626');
  const [c2, setC2] = useState('#f59e0b');
  const [hairColor, setHairColor] = useState('#1c1512');
  const [sizeIdx, setSizeIdx] = useState(1);
  const [jwSelected, setJwSelected] = useState<number[]>([]);

  // Prop variation maker state
  const [varBase, setVarBase] = useState(0);
  const [varHue, setVarHue] = useState(0);
  const [varSize, setVarSize] = useState(2);
  const [varForm, setVarForm] = useState(0);

  // Action Mixer + Loop/Freeze/Once state
  const [mixArm, setMixArm] = useState(0);
  const [mixLeg, setMixLeg] = useState(0);
  const [mixHead, setMixHead] = useState(0);
  const [mixFace, setMixFace] = useState(0);
  const [mixSpeed, setMixSpeed] = useState(2);
  const [actMode, setActMode] = useState<ActionMode>('loop');
  const [actDur, setActDur] = useState(3.0);
  const [actFreezeAt, setActFreezeAt] = useState(0.35);
  const [runMode, setRunMode] = useState(false);

  // Words / Caption state
  const [captionText, setCaptionText] = useState('');
  const [captionDur, setCaptionDur] = useState(2.6);
  const [captionSpeaker, setCaptionSpeaker] = useState<number>(0);

  // Build / Prop Sandbox state (strictly isolated in SandboxPreview!)
  const [draftParts, setDraftParts] = useState<PropPartDef[]>([]);
  const [shape, setShape] = useState<PropShape>('box');
  const [partColor, setPartColor] = useState('#f59e0b');
  const [partMotion, setPartMotion] = useState(0);
  const [dimW, setDimW] = useState(1);
  const [dimH, setDimH] = useState(1);
  const [dimD, setDimD] = useState(1);
  const [posX, setPosX] = useState(0);
  const [posY, setPosY] = useState(0.5);
  const [posZ, setPosZ] = useState(0);
  const [propName, setPropName] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);

  const charactersInScene = useMemo(
    () => scene.objs.filter((o) => o.char),
    [scene.objs],
  );

  useEffect(() => {
    if (selectedObj?.char) {
      setCaptionSpeaker(selectedObj.id);
    } else if (charactersInScene.length > 0 && !charactersInScene.some((c) => c.id === captionSpeaker)) {
      setCaptionSpeaker(charactersInScene[0].id);
    }
  }, [selectedObj, charactersInScene, captionSpeaker]);

  const livePiece = useMemo<PropPartDef>(
    () => [shape, dimW, dimH, dimD, posX, posY, posZ, partColor, partMotion],
    [shape, dimW, dimH, dimD, posX, posY, posZ, partColor, partMotion],
  );

  const filteredProps = useMemo(() => {
    const q = propSearch.trim().toLowerCase();
    return Object.keys(allProps).filter(
      (k) => !k.includes('~') && (!q || k.toLowerCase().includes(q)),
    );
  }, [allProps, propSearch]);

  const customPropNames = useMemo(() => Object.keys(customProps), [customProps]);

  const buildCustomCharCode = () => {
    const nm = (charName.trim().replace(/~/g, '') || OUTFITS[outfitIdx]).slice(0, 18);
    return [
      nm,
      skinIdx,
      outfitIdx,
      c1,
      c2,
      jwSelected.join('.'),
      SIZE_SCALES[sizeIdx],
      bodyIdx,
      patternIdx,
      hairColor,
    ].join('~');
  };

  const handleCreateCustomChar = () => {
    onAddCharacter(buildCustomCharCode());
    setCharName('');
  };

  const handleToggleJw = (idx: number) => {
    setJwSelected((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx],
    );
  };

  const applyWithOpts = (code: string) => {
    onApplyAction(code, {
      dur: actDur,
      mode: actMode,
      freezeAt: actMode === 'freeze' ? actFreezeAt : undefined,
    });
  };

  const handleApplyMix = (override?: [number, number, number, number, number]) => {
    const [a, l, h, f, s] = override ?? [mixArm, mixLeg, mixHead, mixFace, mixSpeed];
    const code = [
      ARM_KEYS[a],
      LEG_KEYS[l],
      HEAD_KEYS[h],
      FACE_KEYS[f],
      SPEED_VALUES[s],
    ].join('|');
    applyWithOpts(code);
  };

  const handleSurpriseMix = () => {
    const a = Math.floor(Math.random() * ARM_KEYS.length);
    const l = Math.floor(Math.random() * LEG_KEYS.length);
    const h = Math.floor(Math.random() * HEAD_KEYS.length);
    const f = Math.floor(Math.random() * FACE_KEYS.length);
    const s = Math.floor(Math.random() * SPEED_VALUES.length);
    setMixArm(a);
    setMixLeg(l);
    setMixHead(h);
    setMixFace(f);
    setMixSpeed(s);
    handleApplyMix([a, l, h, f, s]);
  };

  const handleSubmitCaption = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = captionText.trim();
    if (!txt) return;
    onAddCaption(txt, captionSpeaker, captionDur);
    setCaptionText('');
  };

  const handleSavePropToLibrary = (addToStage = false) => {
    const parts = draftParts.length > 0 ? draftParts : [livePiece];
    onSaveCustomProp(propName.trim() || 'My Prop', parts, addToStage);
    setDraftParts([]);
    setPropName('');
  };

  return (
    <aside className="w-full md:w-[300px] lg:w-[320px] shrink-0 border-t md:border-t-0 md:border-l border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#171920] flex flex-col min-h-0 max-h-[38vh] md:max-h-none">
      {/* Tab Bar */}
      <div className="p-2 border-b border-neutral-200 dark:border-white/[0.08] shrink-0">
        <div className="grid grid-cols-6 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/[0.05]">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onTabChange(t)}
              className={`h-7 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === t
                  ? 'bg-white dark:bg-[#2a2e3a] text-neutral-900 dark:text-white shadow-sm'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Object Quick Bar */}
      {selectedObj && (
        <div className="px-3.5 py-2 border-b border-neutral-200 dark:border-white/[0.07] bg-amber-500/[0.07] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                {getDisplayName(selectedObj.type)}
              </div>
              <div className="font-mono-num text-[10px] text-neutral-500 dark:text-neutral-400">
                {selectedObj.char ? 'Character' : 'Prop'} · x:{selectedObj.x.toFixed(1)} z:{selectedObj.z.toFixed(1)}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onRotateSelected}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-white dark:bg-white/10 text-neutral-700 dark:text-neutral-200 hover:bg-amber-500 hover:text-neutral-950 transition-colors cursor-pointer"
                title="Turn 45°"
                aria-label="Turn 45 degrees"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onDuplicateSelected}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-white dark:bg-white/10 text-neutral-700 dark:text-neutral-200 hover:bg-amber-500 hover:text-neutral-950 transition-colors cursor-pointer"
                title="Duplicate"
                aria-label="Duplicate selected"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onDeleteSelected}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-white dark:bg-white/10 text-rose-500 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                title="Remove from stage"
                aria-label="Remove selected"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          {!selectedObj.char && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">Size</span>
              <input
                type="range"
                min={0.4}
                max={2.4}
                step={0.05}
                value={selectedObj.scale ?? 1}
                onChange={(e) => onScaleSelected(Number(e.target.value))}
                className="studio-slider flex-1"
              />
              <span className="font-mono-num text-[11px] text-neutral-600 dark:text-neutral-300 w-9 text-right">
                {(selectedObj.scale ?? 1).toFixed(2)}×
              </span>
            </div>
          )}
        </div>
      )}

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto studio-scroll p-3.5 space-y-4">
        {/* === CAST TAB === */}
        {tab === 'Cast' && (
          <>
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className={labelCls}>Characters</h3>
                <div className="flex items-center gap-2.5">
                  <label className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer">
                    <Upload className="w-3 h-3" />
                    Import .GLB
                    <input
                      type="file"
                      accept=".glb,.gltf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const url = URL.createObjectURL(file);
                        const label = file.name.replace(/\.(glb|gltf)$/i, '');
                        const typeKey = registerCustomGlbModel(label, url);
                        onAddCharacter(typeKey);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={onAddNPCs}
                    className="text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    + Add 5 NPCs
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {Object.entries(CHARACTER_PRESETS).map(([name, p]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => onAddCharacter(name)}
                    className="flex items-center gap-2 h-9 px-2.5 rounded-lg bg-neutral-100 dark:bg-white/[0.06] hover:bg-neutral-200 dark:hover:bg-white/12 text-xs font-medium text-neutral-800 dark:text-neutral-100 transition-colors cursor-pointer"
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-black/15"
                      style={{ backgroundColor: p.shirt }}
                    />
                    <span className="truncate">{name}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2 pt-3 border-t border-neutral-200 dark:border-white/[0.07]">
              <h3 className={labelCls}>Rigged Animals</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {Object.entries(ANIMAL_PRESETS).map(([name, a]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => onAddCharacter(name)}
                    className="flex items-center gap-2 h-8 px-2.5 rounded-lg bg-neutral-100 dark:bg-white/[0.06] hover:bg-neutral-200 dark:hover:bg-white/12 text-xs font-medium text-neutral-800 dark:text-neutral-100 transition-colors cursor-pointer"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                      style={{ backgroundColor: a.color }}
                    />
                    <span className="truncate">{name}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2.5 pt-3.5 border-t border-neutral-200 dark:border-white/[0.07]">
              <h3 className={labelCls}>Indian Traditional & Custom Dress</h3>
              <div className="flex flex-wrap gap-1">
                {INDIAN_DRESS_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setOutfitIdx(p.outfitIdx);
                      setBodyIdx(p.bodyIdx);
                      setPatternIdx(p.patternIdx);
                      setC1(p.c1);
                      setC2(p.c2);
                      setJwSelected(p.jw);
                    }}
                    className="h-6 px-2 rounded-md text-[10px] font-medium bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-colors cursor-pointer"
                    title={`Load ${p.label} dress style`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={charName}
                  onChange={(e) => setCharName(e.target.value)}
                  placeholder="Name (optional)"
                  className={inputCls}
                />
                <select
                  value={bodyIdx}
                  onChange={(e) => setBodyIdx(Number(e.target.value))}
                  className={selectCls}
                  title="Base 3D body silhouette"
                >
                  {BODY_BASES.map((b, i) => (
                    <option key={b} value={i}>
                      Body: {b}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={outfitIdx}
                  onChange={(e) => setOutfitIdx(Number(e.target.value))}
                  className={selectCls}
                  title="3D Dress silhouette"
                >
                  {OUTFITS.map((o, i) => (
                    <option key={o} value={i}>
                      Dress: {o}
                    </option>
                  ))}
                </select>
                <select
                  value={patternIdx}
                  onChange={(e) => setPatternIdx(Number(e.target.value))}
                  className={selectCls}
                  title="Fabric weave & pattern"
                >
                  {DRESS_PATTERNS.map((p, i) => (
                    <option key={p} value={i}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {SKIN_TONES.map((hex, i) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setSkinIdx(i)}
                      title={SKIN_LABELS[i]}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        skinIdx === i ? 'ring-2 ring-amber-500 scale-110' : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={c1}
                    onChange={(e) => setC1(e.target.value)}
                    title="Primary Dress Color"
                    className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                  />
                  <input
                    type="color"
                    value={c2}
                    onChange={(e) => setC2(e.target.value)}
                    title="Secondary Dress / Trim Color"
                    className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                  />
                  <input
                    type="color"
                    value={hairColor}
                    onChange={(e) => setHairColor(e.target.value)}
                    title="Hair / Beard Color"
                    className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                  />
                  <select
                    value={sizeIdx}
                    onChange={(e) => setSizeIdx(Number(e.target.value))}
                    className={selectCls}
                  >
                    {SIZE_LABELS.map((l, i) => (
                      <option key={l} value={i}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {JEWELRY.map((j, i) => {
                  const active = jwSelected.includes(i);
                  return (
                    <button
                      key={j}
                      type="button"
                      onClick={() => handleToggleJw(i)}
                      className={`h-6 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-500 text-neutral-950'
                          : 'bg-neutral-100 dark:bg-white/[0.06] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/12'
                      }`}
                    >
                      {j}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCreateCustomChar}
                  className="h-8 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-neutral-950 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Character
                </button>
                <button
                  type="button"
                  disabled={!selectedObj?.char || !onRedressSelected}
                  onClick={() => onRedressSelected?.(buildCustomCharCode())}
                  className="h-8 rounded-lg text-xs font-semibold bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="Re-dress the currently selected character with this custom outfit & pattern"
                >
                  Apply to Selected
                </button>
              </div>
            </section>

            <section className="space-y-2 pt-3.5 border-t border-neutral-200 dark:border-white/[0.07]">
              <div className="flex items-center justify-between gap-2">
                <h3 className={labelCls}>Props</h3>
                <div className="relative w-36">
                  <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input
                    value={propSearch}
                    onChange={(e) => setPropSearch(e.target.value)}
                    placeholder="Filter props..."
                    className="w-full h-7 pl-6 pr-2 rounded-md text-[11px] bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200 dark:border-white/10 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {filteredProps.map((name) => {
                  const isCustom = Boolean(customProps[name]);
                  return (
                    <div key={name} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => onAddProp(name)}
                        className={`h-7 px-2.5 text-[11px] font-medium bg-neutral-100 dark:bg-white/[0.06] text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-white/12 transition-colors cursor-pointer ${
                          isCustom ? 'rounded-l-md' : 'rounded-md'
                        }`}
                      >
                        {name}
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomProp(name)}
                          className="h-7 px-1.5 rounded-r-md bg-rose-500/15 text-rose-500 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                          title={`Delete custom prop ${name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2 pt-3.5 border-t border-neutral-200 dark:border-white/[0.07]">
              <h3 className={labelCls}>Prop Variant Generator</h3>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={varBase}
                  onChange={(e) => setVarBase(Number(e.target.value))}
                  className={selectCls}
                >
                  {BASE_PROP_NAMES.map((b, i) => (
                    <option key={b} value={i}>
                      {b}
                    </option>
                  ))}
                </select>
                <select
                  value={varHue}
                  onChange={(e) => setVarHue(Number(e.target.value))}
                  className={selectCls}
                >
                  <option value={0}>Original colour</option>
                  {Array.from({ length: 19 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      Colour {i + 1}
                    </option>
                  ))}
                </select>
                <select
                  value={varSize}
                  onChange={(e) => setVarSize(Number(e.target.value))}
                  className={selectCls}
                >
                  {PROP_SIZES.map((s, i) => (
                    <option key={s} value={i}>
                      Size {s}
                    </option>
                  ))}
                </select>
                <select
                  value={varForm}
                  onChange={(e) => setVarForm(Number(e.target.value))}
                  className={selectCls}
                >
                  {PROP_FORMS.map((f, i) => (
                    <option key={f} value={i}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  onAddProp(`${BASE_PROP_NAMES[varBase]}~${varHue}~${varSize}~${varForm}`)
                }
                className="w-full h-8 rounded-lg text-xs font-medium bg-neutral-100 dark:bg-white/[0.08] hover:bg-neutral-200 dark:hover:bg-white/15 text-neutral-900 dark:text-white transition-colors cursor-pointer"
              >
                Add Variant
              </button>
            </section>
          </>
        )}

        {/* === ACT TAB === */}
        {tab === 'Act' && (
          <>
            {/* 107,520+ Action Mixer right at the top */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className={labelCls}>Action Mixer</h3>
                <span className="font-mono-num text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                  {TOTAL_COMBOS.toLocaleString()} combos
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-neutral-400">Arms ({ARM_KEYS.length})</span>
                  <select value={mixArm} onChange={(e) => setMixArm(Number(e.target.value))} className={`${selectCls} w-full`}>
                    {ARM_KEYS.map((k, i) => (
                      <option key={k} value={i}>{k}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-neutral-400">Legs ({LEG_KEYS.length})</span>
                  <select value={mixLeg} onChange={(e) => setMixLeg(Number(e.target.value))} className={`${selectCls} w-full`}>
                    {LEG_KEYS.map((k, i) => (
                      <option key={k} value={i}>{k}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-neutral-400">Head ({HEAD_KEYS.length})</span>
                  <select value={mixHead} onChange={(e) => setMixHead(Number(e.target.value))} className={`${selectCls} w-full`}>
                    {HEAD_KEYS.map((k, i) => (
                      <option key={k} value={i}>{k}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-neutral-400">Face ({FACE_KEYS.length})</span>
                  <select value={mixFace} onChange={(e) => setMixFace(Number(e.target.value))} className={`${selectCls} w-full`}>
                    {FACE_KEYS.map((k, i) => (
                      <option key={k} value={i}>{k}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <label className="flex-1 flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                  <span>Speed</span>
                  <select value={mixSpeed} onChange={(e) => setMixSpeed(Number(e.target.value))} className={`${selectCls} flex-1`}>
                    {SPEED_VALUES.map((v, i) => (
                      <option key={v} value={i}>{v}×</option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400 shrink-0">
                  <span>Len</span>
                  <input
                    type="number"
                    min={0.4}
                    max={60}
                    step={0.2}
                    value={actDur}
                    onChange={(e) => setActDur(Math.max(0.4, Number(e.target.value) || 2))}
                    className="w-12 h-8 px-1.5 rounded-lg bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200 dark:border-white/10 font-mono-num text-xs text-center"
                  />
                  <span>s</span>
                </label>
              </div>

              {/* Loop / Freeze / Once selector */}
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-neutral-100 dark:bg-white/[0.06]">
                {(
                  [
                    { id: 'loop', label: 'Loop', icon: Repeat },
                    { id: 'freeze', label: 'Freeze', icon: Snowflake },
                    { id: 'once', label: 'Once', icon: Play },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = actMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActMode(id)}
                      className={`h-7 rounded-md text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        active
                          ? id === 'freeze'
                            ? 'bg-sky-500 text-white shadow-sm'
                            : id === 'once'
                              ? 'bg-emerald-500 text-neutral-950 shadow-sm'
                              : 'bg-indigo-500 text-white shadow-sm'
                          : 'text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      {label}
                    </button>
                  );
                })}
              </div>

              {actMode === 'freeze' && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-sky-600 dark:text-sky-300 whitespace-nowrap">
                    Freeze Pose
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={actFreezeAt}
                    onChange={(e) => setActFreezeAt(Number(e.target.value))}
                    className="studio-slider flex-1"
                  />
                  <span className="font-mono-num text-[11px] text-neutral-600 dark:text-neutral-300 w-9 text-right">
                    {actFreezeAt.toFixed(2)}s
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleApplyMix()}
                  className="h-8 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-neutral-950 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Apply @ {time.toFixed(1)}s
                </button>
                <button
                  type="button"
                  onClick={handleSurpriseMix}
                  className={`${chipBtn} flex items-center justify-center gap-1.5`}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Surprise Me
                </button>
              </div>
            </section>

            {/* Quick Actions */}
            <section className="space-y-2 pt-3.5 border-t border-neutral-200 dark:border-white/[0.07]">
              <h3 className={labelCls}>Classic Actions ({QUICK_ACTIONS.length})</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {QUICK_ACTIONS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => applyWithOpts(a)}
                    className={`${chipBtn} capitalize`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </section>

            {/* Curated Movement Presets */}
            <section className="space-y-2 pt-3.5 border-t border-neutral-200 dark:border-white/[0.07]">
              <h3 className={labelCls}>Movements ({MOVEMENT_PRESETS.length})</h3>
              <div className="grid grid-cols-4 gap-1.5">
                {MOVEMENT_PRESETS.map((m) => (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => applyWithOpts(m.code)}
                    className="h-7 px-1.5 rounded-md text-[11px] font-medium bg-neutral-100 dark:bg-white/[0.06] text-neutral-800 dark:text-neutral-200 hover:bg-indigo-500/20 dark:hover:bg-indigo-500/30 transition-colors truncate cursor-pointer"
                    title={m.code}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Walk / Run Direction & Facing */}
            <section className="space-y-2 pt-3.5 border-t border-neutral-200 dark:border-white/[0.07]">
              <div className="flex items-center justify-between">
                <h3 className={labelCls}>Move & Face</h3>
                <div className="inline-flex rounded-md p-0.5 bg-neutral-100 dark:bg-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setRunMode(false)}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                      !runMode
                        ? 'bg-white dark:bg-[#2a2e3a] text-neutral-900 dark:text-white shadow-sm'
                        : 'text-neutral-500'
                    }`}
                  >
                    Walk
                  </button>
                  <button
                    type="button"
                    onClick={() => setRunMode(true)}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                      runMode
                        ? 'bg-orange-500 text-white shadow-sm'
                        : 'text-neutral-500'
                    }`}
                  >
                    Run
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onWalkDirection(runMode ? -3.4 : -1.6, 0, runMode)}
                  className={chipBtn}
                >
                  {runMode ? 'Run Left' : 'Walk Left'}
                </button>
                <button
                  type="button"
                  onClick={() => onWalkDirection(runMode ? 3.4 : 1.6, 0, runMode)}
                  className={chipBtn}
                >
                  {runMode ? 'Run Right' : 'Walk Right'}
                </button>
                <button
                  type="button"
                  onClick={() => onWalkDirection(0, runMode ? 3.4 : 1.6, runMode)}
                  className={chipBtn}
                >
                  {runMode ? 'Run Closer' : 'Walk Closer'}
                </button>
                <button
                  type="button"
                  onClick={() => onWalkDirection(0, runMode ? -3.4 : -1.6, runMode)}
                  className={chipBtn}
                >
                  {runMode ? 'Run Back' : 'Walk Back'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                <button type="button" onClick={() => onSetFacing(0)} className={chipBtn}>
                  Front
                </button>
                <button type="button" onClick={() => onSetFacing(-Math.PI / 2)} className={chipBtn}>
                  Left
                </button>
                <button type="button" onClick={() => onSetFacing(Math.PI / 2)} className={chipBtn}>
                  Right
                </button>
                <button type="button" onClick={() => onSetFacing(Math.PI)} className={chipBtn}>
                  Away
                </button>
              </div>
            </section>
          </>
        )}

        {/* === CAMERA TAB === */}
        {tab === 'Camera' && (
          <>
            <section className="space-y-2">
              <h3 className={labelCls}>Stage Set</h3>
              <div className="grid grid-cols-2 gap-2">
                {SET_IDS.map((id) => {
                  const s = SETS[id];
                  const active = scene.set === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectSet(id)}
                      className={`group overflow-hidden rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-500 ring-1 ring-amber-500'
                          : 'border-neutral-200 dark:border-white/10 hover:border-neutral-400 dark:hover:border-white/25'
                      }`}
                    >
                      <div className="h-10 w-full" style={{ background: s.preview }} />
                      <div className="px-2 py-1 text-[11px] font-medium bg-neutral-50 dark:bg-white/[0.04] text-neutral-800 dark:text-neutral-200">
                        {s.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2 pt-3.5 border-t border-neutral-200 dark:border-white/[0.07]">
              <div className="flex items-center justify-between">
                <h3 className={labelCls}>Camera Shots</h3>
                <button
                  type="button"
                  onClick={onSaveCamera}
                  className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3 h-3" />
                  Save Angle
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {BASE_SHOTS.map((s) => (
                  <button key={s} type="button" onClick={() => onAddShot(s)} className={chipBtn}>
                    {s}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {EXTRA_SHOTS.map((s) => (
                  <button key={s} type="button" onClick={() => onAddShot(s)} className={chipBtn}>
                    {s}
                  </button>
                ))}
              </div>
            </section>

            <section className="pt-3.5 border-t border-neutral-200 dark:border-white/[0.07]">
              <button
                type="button"
                onClick={onToggleFaceSpeaker}
                className={`w-full h-9 px-3 rounded-lg text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                  !scene.noFace
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    : 'bg-neutral-100 dark:bg-white/[0.06] text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <span>Characters face speaker</span>
                <span className="font-mono-num text-[11px] font-semibold">
                  {scene.noFace ? 'OFF' : 'ON'}
                </span>
              </button>
            </section>
          </>
        )}

        {/* === WORDS TAB === */}
        {tab === 'Words' && (
          <>
            <form onSubmit={handleSubmitCaption} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className={labelCls}>Add Caption Line</h3>
                <span className="font-mono-num text-[10px] text-neutral-400">
                  @ {time.toFixed(1)}s
                </span>
              </div>
              <textarea
                value={captionText}
                onChange={(e) => setCaptionText(e.target.value)}
                rows={2}
                placeholder="What do they say?"
                className="w-full p-2.5 rounded-lg text-xs bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200 dark:border-white/10 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-amber-500 resize-none"
              />
              <div className="flex items-center gap-2">
                <select
                  value={captionSpeaker}
                  onChange={(e) => setCaptionSpeaker(Number(e.target.value))}
                  className={`${selectCls} flex-1`}
                >
                  <option value={0}>Narrator</option>
                  {charactersInScene.map((c) => (
                    <option key={c.id} value={c.id}>
                      {getDisplayName(c.type)}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400 shrink-0">
                  <input
                    type="number"
                    min={0.8}
                    max={12}
                    step={0.2}
                    value={captionDur}
                    onChange={(e) => setCaptionDur(Math.max(0.8, Number(e.target.value) || 2.6))}
                    className="w-12 h-8 px-1.5 rounded-lg bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200 dark:border-white/10 font-mono-num text-xs text-center"
                  />
                  <span>s</span>
                </label>
              </div>
              <button
                type="submit"
                className="w-full h-8 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-neutral-950 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Add Line
              </button>
            </form>

            <section className="space-y-2 pt-3.5 border-t border-neutral-200 dark:border-white/[0.07]">
              <h3 className={labelCls}>Script ({scene.caps.length})</h3>
              {scene.caps.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  No dialogue lines yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {scene.caps
                    .map((c, idx) => ({ c, idx }))
                    .sort((a, b) => a.c.t - b.c.t)
                    .map(({ c, idx }) => {
                      const who = scene.objs.find((o) => o.id === c.who);
                      return (
                        <div
                          key={idx}
                          className="p-2 rounded-lg bg-neutral-50 dark:bg-white/[0.04] border border-neutral-200 dark:border-white/[0.06] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSeek(c.t)}
                              className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer font-mono-num"
                            >
                              {c.t.toFixed(1)}s · {who ? getDisplayName(who.type) : 'Narrator'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCaption(idx)}
                              className="text-neutral-400 hover:text-rose-500 cursor-pointer"
                              aria-label="Delete line"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <input
                            value={c.text}
                            onChange={(e) => onUpdateCaption(idx, e.target.value)}
                            className="w-full text-xs bg-transparent text-neutral-900 dark:text-neutral-100 focus:outline-none border-b border-transparent focus:border-amber-500"
                          />
                        </div>
                      );
                    })}
                </div>
              )}
            </section>
          </>
        )}

        {/* === MOCAP TAB === */}
        {tab === 'Mocap' && (
          <section className="space-y-3">
            <h3 className={labelCls}>Live Motion Capture</h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Use your webcam to drive the selected character&apos;s face, expressions, or full body in real time.
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => videoRef.current && onStartMocap(videoRef.current, false)}
                className={chipBtn}
              >
                Face Only
              </button>
              <button
                type="button"
                onClick={() => videoRef.current && onStartMocap(videoRef.current, true)}
                className={chipBtn}
              >
                Full Body
              </button>
              <button
                type="button"
                onClick={onRecordMocapTake}
                disabled={!mocapLive}
                className="h-8 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-neutral-950 disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1"
              >
                <Video className="w-3.5 h-3.5" />
                {mocapArmed ? 'Recording...' : 'Record Take'}
              </button>
              <button
                type="button"
                onClick={onStopMocap}
                className={chipBtn}
              >
                Stop Cam
              </button>
            </div>
            <button
              type="button"
              onClick={onClearMocapTake}
              className="w-full h-8 rounded-lg text-xs font-medium text-rose-500 bg-rose-500/10 hover:bg-rose-500/20 cursor-pointer"
            >
              Clear Take on Selected
            </button>

            <div className="rounded-lg overflow-hidden bg-neutral-900 border border-neutral-200 dark:border-white/10 aspect-video flex items-center justify-center relative">
              <video
                ref={videoRef}
                muted
                playsInline
                className={`w-full h-full object-cover scale-x-[-1] ${mocapLive ? 'block' : 'hidden'}`}
              />
              {!mocapLive && (
                <span className="text-[11px] text-neutral-500 px-3 text-center">
                  Webcam preview appears here when started.
                </span>
              )}
            </div>

            {mocapStatus && (
              <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-snug">
                {mocapStatus}
              </p>
            )}
          </section>
        )}

        {/* === BUILD TAB (STANDALONE SANDBOX ONLY) === */}
        {tab === 'Build' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className={labelCls}>Prop Sandbox</h3>
              <span className="text-[10px] text-neutral-400">
                Main stage stays untouched
              </span>
            </div>

            {/* Dedicated standalone 3D Sandbox viewport */}
            <SandboxPreview parts={draftParts} livePiece={livePiece} />

            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={shape}
                onChange={(e) => setShape(e.target.value as PropShape)}
                className={selectCls}
              >
                <option value="box">box</option>
                <option value="ball">ball</option>
                <option value="tube">tube</option>
                <option value="cone">cone</option>
                <option value="gear">gear</option>
              </select>
              <select
                value={partMotion}
                onChange={(e) => setPartMotion(Number(e.target.value))}
                className={selectCls}
              >
                {MOTION_MODES.map((m, i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                type="color"
                value={partColor}
                onChange={(e) => setPartColor(e.target.value)}
                className="w-full h-8 rounded-lg cursor-pointer bg-transparent border border-neutral-200 dark:border-white/10"
              />
            </div>

            <div className="space-y-1.5">
              {[
                { label: 'W', min: 0.1, max: 3, value: dimW, set: setDimW },
                { label: 'H', min: 0.1, max: 3, value: dimH, set: setDimH },
                { label: 'D', min: 0.1, max: 3, value: dimD, set: setDimD },
                { label: 'X', min: -2, max: 2, value: posX, set: setPosX },
                { label: 'Y', min: 0, max: 4, value: posY, set: setPosY },
                { label: 'Z', min: -2, max: 2, value: posZ, set: setPosZ },
              ].map((s) => (
                <div key={s.label} className="flex items-center gap-2">
                  <span className="w-4 font-mono-num text-[11px] text-neutral-500 dark:text-neutral-400">
                    {s.label}
                  </span>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={0.05}
                    value={s.value}
                    onChange={(e) => s.set(Number(e.target.value))}
                    className="studio-slider flex-1"
                  />
                  <span className="w-10 text-right font-mono-num text-[11px] text-neutral-700 dark:text-neutral-300">
                    {s.value.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setDraftParts((prev) => [...prev, livePiece])}
                className={`${chipBtn} flex items-center justify-center gap-1`}
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
              <button
                type="button"
                onClick={() => setDraftParts((prev) => prev.slice(0, -1))}
                disabled={draftParts.length === 0}
                className={`${chipBtn} flex items-center justify-center gap-1 disabled:opacity-40`}
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo
              </button>
              <button
                type="button"
                onClick={() => setDraftParts([])}
                disabled={draftParts.length === 0}
                className={`${chipBtn} text-rose-500 flex items-center justify-center gap-1 disabled:opacity-40`}
              >
                Clear
              </button>
            </div>

            {/* Locked Parts List */}
            {draftParts.length > 0 && (
              <div className="space-y-1 max-h-24 overflow-y-auto studio-scroll pr-1">
                {draftParts.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-neutral-100 dark:bg-white/[0.05] text-[11px]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                        style={{ backgroundColor: p[7] }}
                      />
                      <span className="truncate font-medium">
                        {idx + 1}. {p[0]}
                        {Number(p[8]) > 0 ? ` · ${MOTION_MODES[Number(p[8])]}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftParts((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-neutral-400 hover:text-rose-500 cursor-pointer"
                      aria-label={`Remove part ${idx + 1}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-neutral-200 dark:border-white/[0.07] space-y-2">
              <input
                value={propName}
                onChange={(e) => setPropName(e.target.value)}
                placeholder="Item name (e.g. Windmill)"
                className={`${inputCls} w-full`}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSavePropToLibrary(false)}
                  className="h-9 rounded-lg text-xs font-semibold bg-neutral-200 dark:bg-white/10 hover:bg-neutral-300 dark:hover:bg-white/18 text-neutral-900 dark:text-white flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Save Library
                </button>
                <button
                  type="button"
                  onClick={() => handleSavePropToLibrary(true)}
                  className="h-9 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-neutral-950 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save & Add
                </button>
              </div>
            </div>

            {customPropNames.length > 0 && (
              <div className="pt-3 border-t border-neutral-200 dark:border-white/[0.07] space-y-1.5">
                <h3 className={labelCls}>Saved Items ({customPropNames.length})</h3>
                <div className="space-y-1">
                  {customPropNames.map((name) => (
                    <div
                      key={name}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-white/[0.04] border border-neutral-200 dark:border-white/[0.06]"
                    >
                      <span className="text-xs font-medium truncate">{name}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onAddProp(name)}
                          className="h-6 px-2 rounded bg-amber-500/20 text-amber-600 dark:text-amber-300 hover:bg-amber-500 hover:text-neutral-950 text-[10px] font-semibold cursor-pointer"
                        >
                          Add to Stage
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCustomProp(name)}
                          className="w-6 h-6 inline-flex items-center justify-center rounded text-neutral-400 hover:text-rose-500 cursor-pointer"
                          title={`Delete ${name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
};
