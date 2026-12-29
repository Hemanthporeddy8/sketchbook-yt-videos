import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Copy,
  Diamond,
  Play,
  Repeat,
  Snowflake,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getDisplayName } from '../engine/constants';
import type {
  ActionKeyframe,
  ActionMode,
  BlockSelection,
  SceneData,
} from '../types/studio';

interface TimelineProps {
  scene: SceneData;
  time: number;
  playing: boolean;
  selectedObjId: number | null;
  selectedBlock: BlockSelection | null;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSeek: (t: number) => void;
  onSelectObject: (id: number) => void;
  onDeleteObject: (id: number) => void;
  onSelectBlock: (block: BlockSelection | null) => void;
  onMoveBlockTime: (block: BlockSelection, newTime: number, commit: boolean) => void;
  onUpdateActionBlock: (
    objId: number,
    index: number,
    patch: Partial<ActionKeyframe>,
    commit?: boolean,
  ) => void;
  onResizeCaption: (index: number, newT: number, newDur: number, commit: boolean) => void;
  onDeleteBlock: (block: BlockSelection) => void;
  onDuplicateBlock: (block: BlockSelection) => void;
  onAddMoveKeyframe: () => void;
  onSaveCameraShot: () => void;
  onToggleFreezeChar: (objId: number) => void;
  onContextMenuItem: (
    target:
      | { kind: 'char'; objId: number }
      | { kind: 'act'; objId: number; index: number }
      | { kind: 'cap'; index: number },
    clientX: number,
    clientY: number,
  ) => void;
  onChangeDuration: (seconds: number) => void;
}

const HEADER_W = 128;
const MIN_DUR = 0.4;

type DragMode = 'move' | 'resize-l' | 'resize-r';

interface DragState {
  mode: DragMode;
  block: BlockSelection;
  startX: number;
  origT: number;
  origDur: number;
  curT: number;
  curDur: number;
  moved: boolean;
}

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function blocksEqual(a: BlockSelection | null, b: BlockSelection): boolean {
  if (!a || a.kind !== b.kind || a.index !== b.index) return false;
  if (b.kind === 'act' || b.kind === 'move') {
    return (a as typeof b).objId === b.objId;
  }
  return true;
}

export const Timeline: React.FC<TimelineProps> = ({
  scene,
  time,
  playing,
  selectedObjId,
  selectedBlock,
  collapsed,
  onToggleCollapsed,
  onSeek,
  onSelectObject,
  onDeleteObject,
  onSelectBlock,
  onMoveBlockTime,
  onUpdateActionBlock,
  onResizeCaption,
  onDeleteBlock,
  onDuplicateBlock,
  onAddMoveKeyframe,
  onSaveCameraShot,
  onToggleFreezeChar,
  onContextMenuItem,
  onChangeDuration,
}) => {
  const [pps, setPps] = useState(34);
  const [dragPreview, setDragPreview] = useState<{
    block: BlockSelection;
    t: number;
    dur: number;
  } | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const scrubRef = useRef(false);

  const duration = scene.len || 30;
  const latestRef = useRef({
    pps,
    duration,
    onMoveBlockTime,
    onUpdateActionBlock,
    onResizeCaption,
    onSeek,
  });
  latestRef.current = {
    pps,
    duration,
    onMoveBlockTime,
    onUpdateActionBlock,
    onResizeCaption,
    onSeek,
  };

  // Global window listeners so dragging/resizing never stalls or drops pointer capture
  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const { pps: curPps, duration: durLimit } = latestRef.current;
      const dx = e.clientX - d.startX;
      if (Math.abs(dx) > 2) d.moved = true;
      const dt = dx / curPps;

      let nextT = d.origT;
      let nextDur = d.origDur;

      if (d.mode === 'move') {
        nextT = Math.max(0, Math.min(durLimit - (d.origDur > 0 ? 0.2 : 0), Math.round((d.origT + dt) * 10) / 10));
      } else if (d.mode === 'resize-r') {
        nextDur = Math.max(
          MIN_DUR,
          Math.min(durLimit - d.origT, Math.round((d.origDur + dt) * 10) / 10),
        );
      } else if (d.mode === 'resize-l') {
        const endT = d.origT + d.origDur;
        const clampedT = Math.max(0, Math.min(endT - MIN_DUR, Math.round((d.origT + dt) * 10) / 10));
        nextT = clampedT;
        nextDur = Math.max(MIN_DUR, Math.round((endT - clampedT) * 10) / 10);
      }

      d.curT = nextT;
      d.curDur = nextDur;
      setDragPreview({ block: d.block, t: nextT, dur: nextDur });
    };

    const onWinUp = () => {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      setDragPreview(null);

      if (!d.moved) return;
      const cb = latestRef.current;
      if (d.block.kind === 'act') {
        if (d.mode === 'move') {
          cb.onUpdateActionBlock(d.block.objId, d.block.index, { t: d.curT }, true);
          cb.onSeek(d.curT);
        } else {
          cb.onUpdateActionBlock(
            d.block.objId,
            d.block.index,
            { t: d.curT, dur: d.curDur },
            true,
          );
          if (d.mode === 'resize-l') cb.onSeek(d.curT);
        }
      } else if (d.block.kind === 'cap') {
        if (d.mode === 'move') {
          cb.onMoveBlockTime(d.block, d.curT, true);
          cb.onSeek(d.curT);
        } else {
          cb.onResizeCaption(d.block.index, d.curT, d.curDur, true);
        }
      } else {
        cb.onMoveBlockTime(d.block, d.curT, true);
        cb.onSeek(d.curT);
      }
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  }, []);

  // Auto-follow playhead while playing
  useEffect(() => {
    if (!playing || collapsed || !scrollRef.current) return;
    const el = scrollRef.current;
    const px = HEADER_W + time * pps;
    if (px < el.scrollLeft + HEADER_W + 40 || px > el.scrollLeft + el.clientWidth - 60) {
      el.scrollLeft = Math.max(0, px - el.clientWidth * 0.45);
    }
  }, [playing, time, pps, collapsed]);

  const totalWidth = HEADER_W + Math.max(duration + 2, 10) * pps;
  const tickStep = pps < 18 ? 10 : pps < 28 ? 5 : 2;
  const ticks: number[] = [];
  for (let t = 0; t <= duration; t += tickStep) ticks.push(t);

  const clientXToTime = (clientX: number): number => {
    const el = scrollRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft - HEADER_W;
    return Math.max(0, Math.min(duration, Math.round((x / pps) * 10) / 10));
  };

  const handleRulerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubRef.current = true;
    onSeek(clientXToTime(e.clientX));
  };

  const handleRulerMove = (e: React.PointerEvent) => {
    if (!scrubRef.current) return;
    onSeek(clientXToTime(e.clientX));
  };

  const handleRulerUp = () => {
    scrubRef.current = false;
  };

  const startDrag = (
    e: React.PointerEvent,
    mode: DragMode,
    block: BlockSelection,
    origT: number,
    origDur = 0,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectBlock(block);
    if (block.kind === 'act' || block.kind === 'move') {
      onSelectObject(block.objId);
    }
    dragRef.current = {
      mode,
      block,
      startX: e.clientX,
      origT,
      origDur,
      curT: origT,
      curDur: origDur,
      moved: false,
    };
    setDragPreview({ block, t: origT, dur: origDur });
  };

  const getSelectedAction = (): {
    objId: number;
    index: number;
    act: ActionKeyframe;
    effectiveDur: number;
  } | null => {
    if (!selectedBlock || selectedBlock.kind !== 'act') return null;
    const obj = scene.objs.find((o) => o.id === selectedBlock.objId);
    const act = obj?.acts[selectedBlock.index];
    if (!obj || !act) return null;
    let effectiveDur = act.dur;
    if (effectiveDur == null) {
      const next = obj.acts
        .filter((_, idx) => idx !== selectedBlock.index)
        .filter((k) => k.t > act.t)
        .sort((a, b) => a.t - b.t)[0];
      effectiveDur = Math.max(MIN_DUR, Math.round(((next?.t ?? duration) - act.t) * 10) / 10);
    }
    return { objId: obj.id, index: selectedBlock.index, act, effectiveDur };
  };

  const selActInfo = getSelectedAction();
  const selActMode: ActionMode = selActInfo?.act.mode ?? 'loop';
  const selChar = scene.objs.find((o) => o.id === selectedObjId && o.char) ?? null;

  const toolBtn =
    'inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ' +
    'text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-white/[0.06] hover:bg-neutral-200 dark:hover:bg-white/12 cursor-pointer';

  return (
    <section className="shrink-0 border-t border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#171920] flex flex-col z-20">
      {/* Timeline Toolbar */}
      <div className="min-h-10 py-1 px-3 flex items-center justify-between gap-2 border-b border-neutral-200 dark:border-white/[0.07]">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={onToggleCollapsed}
            className={toolBtn}
            title={collapsed ? 'Expand timeline' : 'Collapse timeline'}
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>Timeline</span>
          </button>

          {!collapsed && (
            <>
              <span className="h-4 w-px bg-neutral-200 dark:bg-white/10 shrink-0" />
              <button
                type="button"
                onClick={onAddMoveKeyframe}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 bg-amber-500 hover:bg-amber-400 text-neutral-950 shadow-sm cursor-pointer"
                title="Drop a move keyframe at the current time"
              >
                <Diamond className="w-3 h-3 fill-current" />
                <span>Add Keyframe</span>
              </button>
              <button
                type="button"
                onClick={onSaveCameraShot}
                className={toolBtn}
                title="Save the current camera angle as a keyframe"
              >
                <Camera className="w-3 h-3 text-sky-400" />
                <span>Save Shot</span>
              </button>

              {selChar && (
                <button
                  type="button"
                  onClick={() => onToggleFreezeChar(selChar.id)}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selChar.frozen
                      ? 'bg-sky-500 text-white hover:bg-sky-400'
                      : 'text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-white/[0.06] hover:bg-sky-500/20 hover:text-sky-600 dark:hover:text-sky-300'
                  }`}
                  title={
                    selChar.frozen
                      ? 'Release character from freeze (or right-click character)'
                      : 'Freeze character at current pose (or right-click character)'
                  }
                >
                  <Snowflake className="w-3 h-3" />
                  <span>{selChar.frozen ? 'Release' : 'Freeze'}</span>
                </button>
              )}

              {/* Inline Loop / Freeze / Once + Duration controls for selected action block */}
              {selActInfo && (
                <>
                  <span className="h-4 w-px bg-neutral-200 dark:bg-white/10 shrink-0" />
                  <div
                    className="inline-flex items-center p-0.5 rounded-md bg-neutral-100 dark:bg-white/[0.06] shrink-0"
                    title="Action playback mode"
                  >
                    {(
                      [
                        { id: 'loop', label: 'Loop', icon: Repeat },
                        { id: 'freeze', label: 'Freeze', icon: Snowflake },
                        { id: 'once', label: 'Once', icon: Play },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => {
                      const active = selActMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() =>
                            onUpdateActionBlock(
                              selActInfo.objId,
                              selActInfo.index,
                              {
                                mode: id,
                                freezeAt:
                                  id === 'freeze'
                                    ? (selActInfo.act.freezeAt ?? 0.35)
                                    : selActInfo.act.freezeAt,
                              },
                              true,
                            )
                          }
                          className={`inline-flex items-center gap-1 h-6 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? id === 'freeze'
                                ? 'bg-sky-500 text-white'
                                : id === 'once'
                                  ? 'bg-emerald-500 text-neutral-950'
                                  : 'bg-indigo-500 text-white'
                              : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {selActMode === 'freeze' && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-sky-600 dark:text-sky-300 shrink-0 px-1">
                      <span>Pose</span>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={selActInfo.act.freezeAt ?? 0.35}
                        onChange={(e) =>
                          onUpdateActionBlock(
                            selActInfo.objId,
                            selActInfo.index,
                            { freezeAt: Number(e.target.value) },
                            false,
                          )
                        }
                        className="studio-slider w-16"
                      />
                      <span className="font-mono-num text-[10px] w-7">
                        {(selActInfo.act.freezeAt ?? 0.35).toFixed(2)}s
                      </span>
                    </label>
                  )}

                  <label className="inline-flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400 shrink-0">
                    <span>Start</span>
                    <input
                      type="number"
                      min={0}
                      max={duration}
                      step={0.1}
                      value={selActInfo.act.t}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(duration, Number(e.target.value) || 0));
                        onUpdateActionBlock(selActInfo.objId, selActInfo.index, { t: Math.round(v * 10) / 10 }, true);
                      }}
                      className="w-12 h-6 px-1 rounded bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200 dark:border-white/10 font-mono-num text-[11px] text-neutral-900 dark:text-neutral-100"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400 shrink-0">
                    <span>Len</span>
                    <input
                      type="number"
                      min={MIN_DUR}
                      max={duration}
                      step={0.2}
                      value={selActInfo.effectiveDur}
                      onChange={(e) => {
                        const v = Math.max(MIN_DUR, Math.min(duration, Number(e.target.value) || MIN_DUR));
                        onUpdateActionBlock(selActInfo.objId, selActInfo.index, { dur: Math.round(v * 10) / 10 }, true);
                      }}
                      className="w-12 h-6 px-1 rounded bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200 dark:border-white/10 font-mono-num text-[11px] text-neutral-900 dark:text-neutral-100"
                    />
                    <span>s</span>
                  </label>
                </>
              )}

              {selectedBlock && (
                <>
                  <span className="h-4 w-px bg-neutral-200 dark:bg-white/10 shrink-0" />
                  <button
                    type="button"
                    onClick={() => onDuplicateBlock(selectedBlock)}
                    className={toolBtn}
                    title="Duplicate selected block (+1s)"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteBlock(selectedBlock)}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    title="Delete selected block (Delete)"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label className="hidden sm:flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
            <span>Length</span>
            <input
              type="number"
              min={10}
              max={1800}
              step={5}
              value={duration}
              onChange={(e) => {
                const v = Math.max(10, Math.min(1800, Number(e.target.value) || 30));
                onChangeDuration(v);
              }}
              className="w-14 h-6 px-1.5 rounded bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200 dark:border-white/10 font-mono-num text-[11px] text-neutral-900 dark:text-neutral-100"
            />
            <span>s</span>
          </label>
          {!collapsed && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPps((v) => Math.max(10, Math.round(v / 1.35)))}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md text-neutral-500 dark:text-neutral-400 hover:bg-neutral-200/70 dark:hover:bg-white/10 cursor-pointer"
                title="Zoom out timeline"
                aria-label="Zoom out timeline"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPps((v) => Math.min(96, Math.round(v * 1.35)))}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md text-neutral-500 dark:text-neutral-400 hover:bg-neutral-200/70 dark:hover:bg-white/10 cursor-pointer"
                title="Zoom in timeline"
                aria-label="Zoom in timeline"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Tracks */}
      {!collapsed && (
        <div
          ref={scrollRef}
          className="h-[148px] overflow-auto studio-scroll relative select-none"
          onClick={() => onSelectBlock(null)}
        >
          <div className="relative min-h-full" style={{ width: totalWidth }}>
            {/* Time Ruler Row */}
            <div
              className="sticky top-0 z-20 h-7 flex items-center bg-neutral-50 dark:bg-[#1b1d25] border-b border-neutral-200 dark:border-white/[0.08] cursor-ew-resize"
              onPointerDown={handleRulerDown}
              onPointerMove={handleRulerMove}
              onPointerUp={handleRulerUp}
            >
              <div
                className="sticky left-0 z-30 h-full px-3 flex items-center text-[11px] font-medium text-neutral-500 dark:text-neutral-400 bg-neutral-50 dark:bg-[#1b1d25] border-r border-neutral-200 dark:border-white/[0.08] shrink-0"
                style={{ width: HEADER_W }}
              >
                Tracks
              </div>
              <div className="relative flex-1 h-full">
                {ticks.map((t) => (
                  <div
                    key={t}
                    className="absolute top-0 bottom-0 flex flex-col justify-between"
                    style={{ left: t * pps }}
                  >
                    <span className="font-mono-num text-[10px] text-neutral-500 dark:text-neutral-400 pl-1 leading-none pt-1">
                      {fmtTime(t)}
                    </span>
                    <span className="w-px h-2 bg-neutral-300 dark:bg-white/20" />
                  </div>
                ))}
              </div>
            </div>

            {/* Object Tracks */}
            {scene.objs.map((obj) => {
              const isObjSel = obj.id === selectedObjId;
              const sortedActs = obj.acts
                .map((k, idx) => ({ k, idx }))
                .sort((a, b) => a.k.t - b.k.t);
              const firstMocap = obj.take ? obj.take.findIndex((f) => Boolean(f)) : -1;

              return (
                <div
                  key={obj.id}
                  className="relative h-8 flex items-center border-b border-neutral-100 dark:border-white/[0.05] hover:bg-neutral-50/70 dark:hover:bg-white/[0.02]"
                >
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectObject(obj.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onSelectObject(obj.id);
                      if (obj.char) {
                        onContextMenuItem({ kind: 'char', objId: obj.id }, e.clientX, e.clientY);
                      }
                    }}
                    className={`sticky left-0 z-10 h-full px-2.5 flex items-center justify-between gap-1 border-r border-neutral-200 dark:border-white/[0.08] shrink-0 cursor-pointer transition-colors ${
                      obj.frozen
                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : isObjSel
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : 'bg-white dark:bg-[#171920] text-neutral-700 dark:text-neutral-300'
                    }`}
                    style={{ width: HEADER_W }}
                    title={obj.char ? 'Right-click to Freeze / Release character' : undefined}
                  >
                    <span className="text-xs font-medium truncate flex items-center gap-1 min-w-0">
                      {obj.frozen && <Snowflake className="w-3 h-3 shrink-0 text-sky-500" />}
                      <span className="truncate">{getDisplayName(obj.type)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteObject(obj.id);
                      }}
                      className="opacity-40 hover:opacity-100 hover:text-rose-500 p-0.5 cursor-pointer"
                      aria-label={`Remove ${getDisplayName(obj.type)}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="relative flex-1 h-full">
                    {sortedActs.map((entry, sIdx) => {
                      const nextT = sortedActs[sIdx + 1]?.k.t ?? duration;
                      const baseDur =
                        entry.k.dur != null
                          ? Math.max(MIN_DUR, entry.k.dur)
                          : Math.max(MIN_DUR, nextT - entry.k.t);
                      const block: BlockSelection = {
                        kind: 'act',
                        objId: obj.id,
                        index: entry.idx,
                      };
                      const isDraggingThis =
                        dragPreview !== null && blocksEqual(dragPreview.block, block);
                      const dispT = isDraggingThis ? dragPreview.t : entry.k.t;
                      const dispDur = isDraggingThis ? dragPreview.dur : baseDur;
                      const width = Math.max(24, dispDur * pps - 2);
                      const sel = blocksEqual(selectedBlock, block);
                      const mode: ActionMode = entry.k.mode ?? 'loop';
                      const label = entry.k.a.includes('|')
                        ? entry.k.a.split('|')[0] + '+'
                        : entry.k.a;

                      const colorCls = sel
                        ? mode === 'freeze'
                          ? 'bg-sky-500 text-white ring-2 ring-amber-400 z-10'
                          : mode === 'once'
                            ? 'bg-emerald-500 text-neutral-950 ring-2 ring-amber-400 z-10'
                            : 'bg-indigo-500 text-white ring-2 ring-amber-400 z-10'
                        : mode === 'freeze'
                          ? 'bg-sky-500/25 dark:bg-sky-500/35 text-sky-900 dark:text-sky-100 hover:bg-sky-500/45'
                          : mode === 'once'
                            ? 'bg-emerald-500/25 dark:bg-emerald-500/35 text-emerald-900 dark:text-emerald-100 hover:bg-emerald-500/45'
                            : 'bg-indigo-500/25 dark:bg-indigo-500/35 text-indigo-900 dark:text-indigo-100 hover:bg-indigo-500/40';

                      return (
                        <div
                          key={`act-${entry.idx}`}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            startDrag(e, 'move', block, entry.k.t, baseDur);
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onSelectObject(obj.id);
                            onSelectBlock(block);
                            onContextMenuItem(
                              { kind: 'act', objId: obj.id, index: entry.idx },
                              e.clientX,
                              e.clientY,
                            );
                          }}
                          style={{ left: dispT * pps, width }}
                          className={`group absolute top-1 h-6 rounded text-[11px] font-medium flex items-center cursor-grab active:cursor-grabbing touch-none ${colorCls} ${isDraggingThis ? 'opacity-90 shadow-lg z-20' : ''}`}
                          title={`${entry.k.a} (${mode}) · ${dispT.toFixed(1)}s → ${(dispT + dispDur).toFixed(1)}s — drag edges to resize · right-click to Freeze/Release`}
                        >
                          {/* Left resize handle */}
                          <div
                            onPointerDown={(e) => startDrag(e, 'resize-l', block, entry.k.t, baseDur)}
                            className="w-2 h-full shrink-0 rounded-l cursor-ew-resize flex items-center justify-center hover:bg-white/30"
                            title="Drag to change start & length"
                          >
                            <span className="w-0.5 h-3 rounded-full bg-current opacity-40 group-hover:opacity-90" />
                          </div>

                          <div className="flex-1 min-w-0 px-1 flex items-center gap-1 overflow-hidden">
                            {mode === 'freeze' && <Snowflake className="w-2.5 h-2.5 shrink-0 opacity-90" />}
                            {mode === 'once' && <span className="text-[9px] font-mono-num shrink-0 opacity-85">1×</span>}
                            <span className="truncate">{label}</span>
                          </div>

                          {/* Right resize handle */}
                          <div
                            onPointerDown={(e) => startDrag(e, 'resize-r', block, entry.k.t, baseDur)}
                            className="w-2 h-full shrink-0 rounded-r cursor-ew-resize flex items-center justify-center hover:bg-white/30"
                            title="Drag to expand or shorten duration"
                          >
                            <span className="w-0.5 h-3 rounded-full bg-current opacity-40 group-hover:opacity-90" />
                          </div>
                        </div>
                      );
                    })}

                    {obj.moves.map((mv, mIdx) => {
                      const block: BlockSelection = {
                        kind: 'move',
                        objId: obj.id,
                        index: mIdx,
                      };
                      const isDraggingThis =
                        dragPreview !== null && blocksEqual(dragPreview.block, block);
                      const dispT = isDraggingThis ? dragPreview.t : mv.t;
                      const sel = blocksEqual(selectedBlock, block);
                      return (
                        <div
                          key={`mv-${mIdx}`}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => startDrag(e, 'move', block, mv.t, 0)}
                          style={{ left: dispT * pps - 8 }}
                          className={`absolute top-1.5 w-4 h-4 rotate-45 rounded-[2px] cursor-grab active:cursor-grabbing touch-none z-[12] ${
                            sel
                              ? 'bg-amber-300 ring-2 ring-rose-500'
                              : mv.run
                                ? 'bg-orange-500 hover:bg-orange-400'
                                : 'bg-amber-500 hover:bg-amber-400'
                          }`}
                          title={`Move keyframe @ ${dispT.toFixed(1)}s (${mv.x.toFixed(1)}, ${mv.z.toFixed(1)})${mv.run ? ' [run]' : ''}`}
                        />
                      );
                    })}

                    {obj.take && firstMocap >= 0 && (
                      <div
                        style={{
                          left: (firstMocap / 20) * pps,
                          width: Math.max(8, ((obj.take.length - firstMocap) / 20) * pps),
                        }}
                        className="absolute bottom-0.5 h-1 rounded-full bg-rose-500 pointer-events-none"
                        title="Recorded mocap take"
                      />
                    )}
                  </div>
                </div>
              );
            })}

            {/* Camera Shots Track */}
            <div className="relative h-8 flex items-center border-b border-neutral-100 dark:border-white/[0.05]">
              <div
                className="sticky left-0 z-10 h-full px-2.5 flex items-center text-xs font-medium text-sky-600 dark:text-sky-400 bg-white dark:bg-[#171920] border-r border-neutral-200 dark:border-white/[0.08] shrink-0"
                style={{ width: HEADER_W }}
              >
                Camera
              </div>
              <div className="relative flex-1 h-full">
                {scene.shots.map((shot, sIdx) => {
                  const block: BlockSelection = { kind: 'shot', index: sIdx };
                  const isDraggingThis =
                    dragPreview !== null && blocksEqual(dragPreview.block, block);
                  const dispT = isDraggingThis ? dragPreview.t : shot.t;
                  const sel = blocksEqual(selectedBlock, block);
                  return (
                    <div
                      key={`shot-${sIdx}`}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => startDrag(e, 'move', block, shot.t, 0)}
                      style={{ left: dispT * pps }}
                      className={`absolute top-1 h-6 px-2 rounded text-[11px] font-medium flex items-center whitespace-nowrap cursor-grab active:cursor-grabbing touch-none ${
                        sel
                          ? 'bg-sky-500 text-white ring-2 ring-amber-400 z-10'
                          : 'bg-sky-500/25 dark:bg-sky-500/35 text-sky-900 dark:text-sky-100 hover:bg-sky-500/45'
                      }`}
                      title={`Shot: ${shot.s} @ ${dispT.toFixed(1)}s`}
                    >
                      {shot.s}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Captions / Dialogue Track */}
            <div className="relative h-8 flex items-center border-b border-neutral-100 dark:border-white/[0.05]">
              <div
                className="sticky left-0 z-10 h-full px-2.5 flex items-center text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#171920] border-r border-neutral-200 dark:border-white/[0.08] shrink-0"
                style={{ width: HEADER_W }}
              >
                Captions
              </div>
              <div className="relative flex-1 h-full">
                {scene.caps.map((cap, cIdx) => {
                  const block: BlockSelection = { kind: 'cap', index: cIdx };
                  const baseDur = cap.dur ?? 2.6;
                  const isDraggingThis =
                    dragPreview !== null && blocksEqual(dragPreview.block, block);
                  const dispT = isDraggingThis ? dragPreview.t : cap.t;
                  const dispDur = isDraggingThis ? dragPreview.dur : baseDur;
                  const sel = blocksEqual(selectedBlock, block);
                  return (
                    <div
                      key={`cap-${cIdx}`}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        startDrag(e, 'move', block, cap.t, baseDur);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onSelectBlock(block);
                        onContextMenuItem({ kind: 'cap', index: cIdx }, e.clientX, e.clientY);
                      }}
                      style={{ left: dispT * pps, width: Math.max(28, dispDur * pps - 2) }}
                      className={`group absolute top-1 h-6 rounded text-[11px] font-medium flex items-center cursor-grab active:cursor-grabbing touch-none ${
                        sel
                          ? 'bg-emerald-500 text-neutral-950 ring-2 ring-amber-400 z-10'
                          : 'bg-emerald-500/25 dark:bg-emerald-500/35 text-emerald-900 dark:text-emerald-100 hover:bg-emerald-500/45'
                      }`}
                      title={`${cap.text} · ${dispT.toFixed(1)}s → ${(dispT + dispDur).toFixed(1)}s`}
                    >
                      <div
                        onPointerDown={(e) => startDrag(e, 'resize-l', block, cap.t, baseDur)}
                        className="w-2 h-full shrink-0 rounded-l cursor-ew-resize flex items-center justify-center hover:bg-black/15"
                      >
                        <span className="w-0.5 h-3 rounded-full bg-current opacity-35 group-hover:opacity-80" />
                      </div>
                      <span className="flex-1 min-w-0 px-1 truncate">{cap.text}</span>
                      <div
                        onPointerDown={(e) => startDrag(e, 'resize-r', block, cap.t, baseDur)}
                        className="w-2 h-full shrink-0 rounded-r cursor-ew-resize flex items-center justify-center hover:bg-black/15"
                      >
                        <span className="w-0.5 h-3 rounded-full bg-current opacity-35 group-hover:opacity-80" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Playhead Indicator */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-rose-500 pointer-events-none z-30"
              style={{ left: HEADER_W + time * pps }}
            >
              <div className="w-2.5 h-2.5 -ml-1 rounded-b-sm bg-rose-500" />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
