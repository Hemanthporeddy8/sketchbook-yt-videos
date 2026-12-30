import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  Film,
  Grid3x3,
  MapPin,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  Snowflake,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ExportModal } from './components/ExportModal';
import { InspectorPanel } from './components/InspectorPanel';
import { Timeline } from './components/Timeline';
import { TopBar } from './components/TopBar';
import {
  BUILTIN_PROPS,
  createAllCastStoryScene,
  createCauliflowerFarmScene,
  createDemoScene,
  createEmptyScene,
  createPaddyDemoScene,
  getDisplayName,
  makeStageObject,
  OUTFITS,
} from './engine/constants';
import { posAt } from './engine/animation';
import { ToonStageEngine } from './engine/renderer';
import {
  loadCustomProps,
  loadSavedScene,
  loadTallMode,
  loadTheme,
  saveCustomProps,
  saveScene,
  saveTallMode,
  saveTheme,
} from './engine/storage';
import type {
  ActionKeyframe,
  ActionMode,
  BlockSelection,
  ExportState,
  InspectorTab,
  PropPartDef,
  SceneData,
  SetId,
} from './types/studio';

function cloneScene(s: SceneData): SceneData {
  return JSON.parse(JSON.stringify(s)) as SceneData;
}

function fmtClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

export default function App() {
  const [scene, setScene] = useState<SceneData>(() => loadSavedScene() ?? createDemoScene());
  const [customProps, setCustomProps] = useState<Record<string, PropPartDef[]>>(() =>
    loadCustomProps(),
  );
  const [tall, setTall] = useState<boolean>(() => loadTallMode());
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadTheme());
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const init = loadSavedScene() ?? createDemoScene();
    return init.objs[0]?.id ?? null;
  });
  const [selectedBlock, setSelectedBlock] = useState<BlockSelection | null>(null);
  const [tab, setTab] = useState<InspectorTab>('Cast');
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [muted, setMuted] = useState(false);
  const [aiVoice, setAiVoice] = useState(false);
  const [gridOn, setGridOn] = useState(true);
  const [pinMode, setPinMode] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [timelineCollapsed, setTimelineCollapsed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [mocapLive, setMocapLive] = useState(false);
  const [mocapArmed, setMocapArmed] = useState(false);
  const [mocapStatus, setMocapStatus] = useState('');
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    target:
      | { kind: 'char'; objId: number }
      | { kind: 'act'; objId: number; index: number }
      | { kind: 'cap'; index: number };
  } | null>(null);

  const [exportState, setExportState] = useState<ExportState>({
    active: false,
    elapsed: 0,
    total: 30,
    format: 'video/webm',
    statusText: '',
  });

  // Undo / Redo stacks
  const undoStack = useRef<SceneData[]>([]);
  const redoStack = useRef<SceneData[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageWrapRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ToonStageEngine | null>(null);
  const toastTimer = useRef<number | null>(null);
  const sceneRef = useRef<SceneData>(scene);
  sceneRef.current = scene;
  const [stageBox, setStageBox] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = stageWrapRef.current;
    if (!el) return;
    const ratio = tall ? 9 / 16 : 16 / 9;
    const compute = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw <= 0 || ch <= 0) return;
      let w = cw;
      let h = cw / ratio;
      if (h > ch) {
        h = ch;
        w = ch * ratio;
      }
      setStageBox({ w: Math.floor(w), h: Math.floor(h) });
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tall, zenMode, timelineCollapsed]);

  const allProps = useMemo(
    () => ({ ...BUILTIN_PROPS, ...customProps }),
    [customProps],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const commitScene = useCallback(
    (
      next: SceneData,
      pushUndo = true,
      rebuildMeshes = false,
      overrideSelectedId?: number | null,
    ) => {
      if (pushUndo) {
        undoStack.current.push(cloneScene(scene));
        if (undoStack.current.length > 40) undoStack.current.shift();
        redoStack.current = [];
        setHistoryVersion((v) => v + 1);
      }
      const finalSel = overrideSelectedId !== undefined ? overrideSelectedId : selectedId;
      saveScene(next);
      setScene(next);
      engineRef.current?.syncState(next, allProps, finalSel, rebuildMeshes);
    },
    [scene, allProps, selectedId],
  );

  // Sync light/dark theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  // Mount Three.js engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new ToonStageEngine(canvas, scene, allProps, tall, {
      onTimeUpdate: (t) => setTime(t),
      onPlayStateChange: (p) => setPlaying(p),
      onSelectObject: (id) => setSelectedId(id),
      onContextMenuObject: (id, clientX, clientY) => {
        const obj = sceneRef.current.objs.find((o) => o.id === id);
        if (obj?.char) {
          setCtxMenu({ x: clientX, y: clientY, target: { kind: 'char', objId: id } });
        }
      },
      onSceneMutated: (next, pushUndo) => {
        if (pushUndo) {
          undoStack.current.push(cloneScene(sceneRef.current));
          if (undoStack.current.length > 40) undoStack.current.shift();
          redoStack.current = [];
          setHistoryVersion((v) => v + 1);
        }
        saveScene(next);
        setScene({ ...next });
      },
      onExportUpdate: (info) => setExportState(info),
      onToast: (m) => showToast(m),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep engine selection synced
  useEffect(() => {
    engineRef.current?.syncState(scene, allProps, selectedId, false);
  }, [selectedId, scene, allProps]);

  const handleUndo = useCallback(() => {
    const prev = undoStack.current.pop();
    if (!prev) return;
    redoStack.current.push(cloneScene(scene));
    setHistoryVersion((v) => v + 1);
    saveScene(prev);
    setScene(prev);
    engineRef.current?.syncState(prev, allProps, selectedId, true);
    showToast('Undid last change.');
  }, [scene, allProps, selectedId, showToast]);

  const handleRedo = useCallback(() => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(cloneScene(scene));
    setHistoryVersion((v) => v + 1);
    saveScene(next);
    setScene(next);
    engineRef.current?.syncState(next, allProps, selectedId, true);
    showToast('Redid change.');
  }, [scene, allProps, selectedId, showToast]);

  const selectedObj = useMemo(
    () => scene.objs.find((o) => o.id === selectedId) ?? null,
    [scene.objs, selectedId],
  );

  const nowRounded = () => Math.round(time * 10) / 10;

  const upsertByTime = <T extends { t: number }>(arr: T[], item: T): T[] => {
    const copy = [...arr];
    const idx = copy.findIndex((x) => Math.abs(x.t - item.t) < 0.2);
    if (idx >= 0) copy[idx] = item;
    else copy.push(item);
    return copy;
  };

  // === Handlers ===
  const handleTogglePlay = () => {
    engineRef.current?.setPlaying(!playing);
  };

  const handleSeek = (t: number) => {
    engineRef.current?.setTime(t);
    setTime(t);
  };

  const handleToggleAspect = () => {
    const next = !tall;
    setTall(next);
    saveTallMode(next);
    engineRef.current?.setAspect(next);
  };

  const findFreeStageSpot = (objs: SceneData['objs']): [number, number] => {
    const slots: [number, number][] = [
      [0, 0.8],
      [-2.1, 0.6],
      [2.1, 0.6],
      [-4.1, -0.2],
      [4.1, -0.2],
      [-1.1, -1.1],
      [1.1, -1.1],
      [-3.1, -1.3],
      [3.1, -1.3],
      [-5.2, -1.6],
      [5.2, -1.6],
      [0, -2.2],
    ];
    for (const [cx, cz] of slots) {
      if (objs.every((o) => Math.hypot(o.x - cx, o.z - cz) >= 1.25)) {
        return [cx, cz];
      }
    }
    const extraX = Math.round(((objs.length % 2 === 0 ? 1 : -1) * (2.5 + (objs.length % 4))) * 10) / 10;
    const extraZ = Math.round((-2.4 + (objs.length % 3) * 0.9) * 10) / 10;
    return [extraX, extraZ];
  };

  const handleAddObject = (typeName: string, isChar: 0 | 1) => {
    const id = Date.now() + Math.floor(Math.random() * 999);
    const next = cloneScene(scene);
    const [x, z] = findFreeStageSpot(next.objs);
    const obj = makeStageObject(id, typeName, isChar, x, z);
    next.objs.push(obj);
    setSelectedId(id);
    commitScene(next, true, true, id);
    showToast(`Added ${getDisplayName(typeName)}.`);
  };

  const handleAddNPCs = () => {
    const next = cloneScene(scene);
    const randHex = () =>
      '#' +
      Math.floor(Math.random() * 0xffffff)
        .toString(16)
        .padStart(6, '0');
    for (let i = 0; i < 5; i++) {
      const [x, z] = findFreeStageSpot(next.objs);
      const bodyIdx = i % 2;
      const outfitIdx = Math.floor(Math.random() * OUTFITS.length);
      const patIdx = Math.floor(Math.random() * 7);
      const code = [
        'Villager',
        Math.floor(Math.random() * 4),
        outfitIdx,
        randHex(),
        randHex(),
        String(Math.floor(Math.random() * 7)),
        1,
        bodyIdx,
        patIdx,
        '#1c1512',
      ].join('~');
      const npc = makeStageObject(Date.now() + i * 17, code, 1, x, z);
      for (let t = Math.floor(Math.random() * 3); t < 20; t += 6) {
        npc.moves.push({ t, x: Math.floor(Math.random() * 9) - 4, z: -Math.floor(Math.random() * 5) });
      }
      next.objs.push(npc);
    }
    commitScene(next, true, true);
    showToast('Added 5 Indian village NPCs.');
  };

  const handleDeleteObject = (id: number) => {
    const next = cloneScene(scene);
    next.objs = next.objs.filter((o) => o.id !== id);
    next.caps = next.caps.map((c) => (c.who === id ? { ...c, who: 0 } : c));
    next.shots = next.shots.map((s) => (s.id === id ? { ...s, id: undefined } : s));
    const nextSel = selectedId === id ? (next.objs[0]?.id ?? null) : selectedId;
    setSelectedId(nextSel);
    setSelectedBlock(null);
    commitScene(next, true, true, nextSel);
  };

  const handleDuplicateSelected = () => {
    if (!selectedObj) return;
    const next = cloneScene(scene);
    const copy = JSON.parse(JSON.stringify(selectedObj)) as typeof selectedObj;
    copy.id = Date.now() + Math.floor(Math.random() * 999);
    const [fx, fz] = findFreeStageSpot(next.objs);
    copy.x = fx;
    copy.z = fz;
    next.objs.push(copy);
    setSelectedId(copy.id);
    commitScene(next, true, true, copy.id);
    showToast(`Duplicated ${getDisplayName(selectedObj.type)}.`);
  };

  const handleRotateSelected = () => {
    if (!selectedObj) return;
    const next = cloneScene(scene);
    const target = next.objs.find((o) => o.id === selectedObj.id);
    if (!target) return;
    target.rot += Math.PI / 4;
    commitScene(next, true, false);
  };

  const handleSetFacing = (angle: number) => {
    if (!selectedObj) return;
    const next = cloneScene(scene);
    const target = next.objs.find((o) => o.id === selectedObj.id);
    if (!target) return;
    target.rot = angle;
    commitScene(next, true, false);
  };

  const handleScaleSelected = (scale: number) => {
    if (!selectedObj) return;
    const next = cloneScene(scene);
    const target = next.objs.find((o) => o.id === selectedObj.id);
    if (!target) return;
    target.scale = scale;
    commitScene(next, false, false);
  };

  const handleRedressSelected = (typeName: string) => {
    if (!selectedObj || !selectedObj.char) {
      showToast('Select a character on stage first.');
      return;
    }
    const next = cloneScene(scene);
    const target = next.objs.find((o) => o.id === selectedObj.id);
    if (!target) return;
    target.type = typeName;
    commitScene(next, true, true);
    showToast(`Applied custom look to ${target.type.split('~')[0]}.`);
  };

  const handleApplyAction = (
    action: string,
    opts?: { dur?: number; mode?: ActionMode; freezeAt?: number },
  ) => {
    if (!selectedObj || !selectedObj.char) {
      showToast('Select a character first.');
      return;
    }
    const next = cloneScene(scene);
    const target = next.objs.find((o) => o.id === selectedObj.id);
    if (!target) return;
    const tNow = nowRounded();
    const item: ActionKeyframe = {
      t: tNow,
      a: action,
      dur: opts?.dur,
      mode: opts?.mode ?? 'loop',
      freezeAt: opts?.mode === 'freeze' ? (opts.freezeAt ?? 0.35) : undefined,
    };
    const idx = target.acts.findIndex((x) => Math.abs(x.t - item.t) < 0.2);
    let finalIdx: number;
    if (idx >= 0) {
      target.acts[idx] = item;
      finalIdx = idx;
    } else {
      target.acts.push(item);
      finalIdx = target.acts.length - 1;
    }
    if ((next.len || 30) < tNow + (opts?.dur ?? 1) + 0.5) {
      next.len = Math.ceil(tNow + (opts?.dur ?? 1) + 0.5);
    }
    setSelectedBlock({ kind: 'act', objId: target.id, index: finalIdx });
    commitScene(next, true, false);
    if (tNow > time) {
      handleSeek(tNow);
    }
    showToast(
      `${getDisplayName(target.type)} → ${action.split('|')[0]}${item.mode === 'freeze' ? ' (frozen)' : item.mode === 'once' ? ' (once)' : ''}`,
    );
  };

  const handleWalkDirection = (dx: number, dz: number, run = false) => {
    if (!selectedObj || !selectedObj.char) {
      showToast('Select a character first.');
      return;
    }
    const next = cloneScene(scene);
    const target = next.objs.find((o) => o.id === selectedObj.id);
    if (!target) return;
    const curPos = posAt(target, time);
    const t0 = nowRounded();
    const span = run ? 1.1 : 2.0;
    target.moves = upsertByTime(target.moves, { t: t0, x: curPos.x, z: curPos.z, run });
    target.moves = upsertByTime(target.moves, {
      t: Math.round((t0 + span) * 10) / 10,
      x: curPos.x + dx,
      z: curPos.z + dz,
      run,
    });
    if ((next.len || 30) < t0 + span + 1) next.len = Math.ceil(t0 + span + 1);
    commitScene(next, true, false);
  };

  const handleAddMoveKeyframe = () => {
    if (!selectedObj || !selectedObj.char) {
      showToast('Select a character first.');
      return;
    }
    const next = cloneScene(scene);
    const target = next.objs.find((o) => o.id === selectedObj.id);
    if (!target) return;
    const tNow = nowRounded();
    const p = posAt(target, time);
    const existingIdx = target.moves.findIndex((m) => Math.abs(m.t - tNow) < 0.2);
    let finalIdx: number;
    if (existingIdx >= 0) {
      target.moves[existingIdx] = { t: tNow, x: p.x, z: p.z };
      finalIdx = existingIdx;
    } else {
      target.moves.push({ t: tNow, x: p.x, z: p.z });
      finalIdx = target.moves.length - 1;
    }
    setSelectedBlock({ kind: 'move', objId: target.id, index: finalIdx });
    commitScene(next, true, false);
    showToast(`${getDisplayName(target.type)} ◆ keyframe @ ${tNow.toFixed(1)}s`);
  };

  const handleAddShot = (shot: string) => {
    const next = cloneScene(scene);
    next.shots = upsertByTime(next.shots, {
      t: nowRounded(),
      s: shot,
      id: selectedObj?.char ? selectedObj.id : undefined,
    });
    engineRef.current?.resetFreeCam();
    commitScene(next, true, false);
    showToast(`Shot: ${shot} @ ${nowRounded().toFixed(1)}s`);
  };

  const handleSaveCamera = () => {
    const camVec = engineRef.current?.getCurrentCamera();
    if (!camVec) return;
    const next = cloneScene(scene);
    next.shots = upsertByTime(next.shots, { t: nowRounded(), s: 'Key', v: camVec });
    engineRef.current?.resetFreeCam();
    commitScene(next, true, false);
    showToast('Camera angle saved to timeline.');
  };

  const handleSelectSet = (setId: SetId) => {
    const next = cloneScene(scene);
    next.set = setId;
    commitScene(next, true, false);
  };

  const handleToggleFaceSpeaker = () => {
    const next = cloneScene(scene);
    next.noFace = !next.noFace;
    next.noFaceV2 = true;
    commitScene(next, true, false);
  };

  const handleToggleFreezeChar = useCallback(
    (objId: number) => {
      const next = cloneScene(sceneRef.current);
      const target = next.objs.find((o) => o.id === objId && o.char);
      if (!target) return;
      const nowFrozen = !target.frozen;
      target.frozen = nowFrozen;
      target.frozenAt = nowFrozen ? Math.round(time * 10) / 10 : undefined;
      commitScene(next, true, false);
      showToast(
        nowFrozen
          ? `${getDisplayName(target.type)} frozen @ ${time.toFixed(1)}s — right-click to release.`
          : `${getDisplayName(target.type)} released.`,
      );
    },
    [time, commitScene, showToast],
  );

  // Close right-click menu on outside click / Escape / scroll
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
    };
  }, [ctxMenu]);

  const handleAddCaption = (text: string, who: number, dur: number) => {
    const next = cloneScene(scene);
    next.caps = upsertByTime(next.caps, { t: nowRounded(), who, text, dur });
    commitScene(next, true, false);
    showToast('Caption added.');
  };

  const handleDeleteCaption = (index: number) => {
    const next = cloneScene(scene);
    next.caps.splice(index, 1);
    commitScene(next, true, false);
  };

  const handleUpdateCaption = (index: number, text: string) => {
    const next = cloneScene(scene);
    if (!next.caps[index]) return;
    next.caps[index].text = text;
    commitScene(next, false, false);
  };

  const handleMoveBlockTime = (block: BlockSelection, newTime: number, commit: boolean) => {
    const next = cloneScene(sceneRef.current);
    if (block.kind === 'act') {
      const o = next.objs.find((q) => q.id === block.objId);
      if (o?.acts[block.index]) o.acts[block.index].t = newTime;
    } else if (block.kind === 'move') {
      const o = next.objs.find((q) => q.id === block.objId);
      if (o?.moves[block.index]) o.moves[block.index].t = newTime;
    } else if (block.kind === 'shot') {
      if (next.shots[block.index]) next.shots[block.index].t = newTime;
    } else if (block.kind === 'cap') {
      if (next.caps[block.index]) next.caps[block.index].t = newTime;
    }
    commitScene(next, commit, false);
  };

  const handleUpdateActionBlock = (
    objId: number,
    index: number,
    patch: Partial<ActionKeyframe>,
    commit = true,
  ) => {
    const next = cloneScene(sceneRef.current);
    const o = next.objs.find((q) => q.id === objId);
    if (!o?.acts[index]) return;
    o.acts[index] = { ...o.acts[index], ...patch };
    commitScene(next, commit, false);
  };

  const handleResizeCaption = (index: number, newT: number, newDur: number, commit: boolean) => {
    const next = cloneScene(sceneRef.current);
    if (!next.caps[index]) return;
    next.caps[index].t = newT;
    next.caps[index].dur = newDur;
    commitScene(next, commit, false);
  };

  const handleDeleteBlock = useCallback(
    (block: BlockSelection) => {
      const next = cloneScene(scene);
      if (block.kind === 'act') {
        const o = next.objs.find((q) => q.id === block.objId);
        o?.acts.splice(block.index, 1);
      } else if (block.kind === 'move') {
        const o = next.objs.find((q) => q.id === block.objId);
        o?.moves.splice(block.index, 1);
      } else if (block.kind === 'shot') {
        next.shots.splice(block.index, 1);
      } else if (block.kind === 'cap') {
        next.caps.splice(block.index, 1);
      }
      setSelectedBlock(null);
      commitScene(next, true, false);
    },
    [scene, commitScene],
  );

  const handleDuplicateBlock = (block: BlockSelection) => {
    const next = cloneScene(scene);
    const dur = next.len || 30;
    if (block.kind === 'act') {
      const o = next.objs.find((q) => q.id === block.objId);
      const src = o?.acts[block.index];
      if (o && src) o.acts.push({ ...src, t: Math.min(dur, src.t + 1) });
    } else if (block.kind === 'move') {
      const o = next.objs.find((q) => q.id === block.objId);
      const src = o?.moves[block.index];
      if (o && src) o.moves.push({ ...src, t: Math.min(dur, src.t + 1) });
    } else if (block.kind === 'shot') {
      const src = next.shots[block.index];
      if (src) next.shots.push({ ...src, t: Math.min(dur, src.t + 1) });
    } else if (block.kind === 'cap') {
      const src = next.caps[block.index];
      if (src) next.caps.push({ ...src, t: Math.min(dur, src.t + 1) });
    }
    commitScene(next, true, false);
  };

  const handleSaveCustomProp = (name: string, parts: PropPartDef[], addToStage = false) => {
    let finalName = name;
    while (BUILTIN_PROPS[finalName] || customProps[finalName]) {
      finalName = `${finalName} 2`;
    }
    const updatedCustom = { ...customProps, [finalName]: parts };
    saveCustomProps(updatedCustom);
    setCustomProps(updatedCustom);

    if (addToStage) {
      const id = Date.now() + Math.floor(Math.random() * 999);
      const obj = makeStageObject(id, finalName, 0, 0, 1.5);
      const next = cloneScene(scene);
      next.objs.push(obj);
      setSelectedId(id);
      saveScene(next);
      setScene(next);
      engineRef.current?.syncState(next, { ...BUILTIN_PROPS, ...updatedCustom }, id, true);
      showToast(`Saved "${finalName}" and added to stage.`);
    } else {
      engineRef.current?.syncState(scene, { ...BUILTIN_PROPS, ...updatedCustom }, selectedId, false);
      showToast(`Saved "${finalName}" to Sandbox Library.`);
    }
  };

  const handleDeleteCustomProp = (name: string) => {
    const updated = { ...customProps };
    delete updated[name];
    saveCustomProps(updated);
    setCustomProps(updated);
    showToast(`Removed custom prop "${name}".`);
  };

  const handleTogglePinPath = () => {
    if (!pinMode) {
      const ok = engineRef.current?.startPinPath();
      if (ok) setPinMode(true);
    } else {
      engineRef.current?.finishPinPath();
      setPinMode(false);
    }
  };

  const handleStartMocap = async (videoEl: HTMLVideoElement, fullBody: boolean) => {
    if (!engineRef.current) return;
    if (!selectedObj?.char) {
      const firstChar = scene.objs.find((o) => o.char);
      if (firstChar) setSelectedId(firstChar.id);
      else {
        showToast('Add a character first.');
        return;
      }
    }
    const ok = await engineRef.current.mocap.start(
      videoEl,
      fullBody,
      (msg) => setMocapStatus(msg),
      (stream) => engineRef.current?.connectMicStream(stream),
    );
    setMocapLive(ok);
  };

  const handleRecordMocapTake = () => {
    if (!mocapLive) return;
    const nextArmed = !mocapArmed;
    setMocapArmed(nextArmed);
    engineRef.current?.setMocapArmed(nextArmed);
    engineRef.current?.setPlaying(nextArmed);
    setMocapStatus(nextArmed ? 'Recording mocap take...' : 'Mocap recording paused.');
  };

  const handleStopMocap = () => {
    engineRef.current?.mocap.stop();
    engineRef.current?.setMocapArmed(false);
    engineRef.current?.setPlaying(false);
    setMocapLive(false);
    setMocapArmed(false);
    setMocapStatus('Webcam stopped.');
  };

  const handleClearMocapTake = () => {
    if (!selectedObj) return;
    const next = cloneScene(scene);
    const target = next.objs.find((o) => o.id === selectedObj.id);
    if (target) delete target.take;
    commitScene(next, true, false);
    showToast('Cleared mocap take.');
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        engineRef.current?.setPlaying(!playing);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.metaKey || e.ctrlKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBlock) {
        e.preventDefault();
        handleDeleteBlock(selectedBlock);
      } else if (e.key.toLowerCase() === 'h') {
        setZenMode((z) => !z);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playing, selectedBlock, handleUndo, handleRedo, handleDeleteBlock]);

  const duration = scene.len || 30;
  // Touch historyVersion so memoized booleans update cleanly
  const canUndo = historyVersion >= 0 && undoStack.current.length > 0;
  const canRedo = historyVersion >= 0 && redoStack.current.length > 0;

  return (
    <div className="flex-1 min-h-0 w-full overflow-hidden flex flex-col bg-[#f4f5f7] dark:bg-[#111216] text-neutral-900 dark:text-neutral-100">
      <TopBar
        canUndo={canUndo}
        canRedo={canRedo}
        tall={tall}
        theme={theme}
        isExporting={exportState.active}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onToggleAspect={handleToggleAspect}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onNewScene={() => {
          const empty = createEmptyScene(scene.set);
          setSelectedId(null);
          setSelectedBlock(null);
          handleSeek(0);
          commitScene(empty, true, true, null);
          showToast('Started blank stage.');
        }}
        onReloadDemo={() => {
          const demo = createDemoScene();
          setSelectedId(demo.objs[0]?.id ?? null);
          setSelectedBlock(null);
          handleSeek(0);
          commitScene(demo, true, true, demo.objs[0]?.id ?? null);
          showToast('Demo scene loaded.');
        }}
        onSnapshot={() => engineRef.current?.captureSnapshot()}
        onExport={() => engineRef.current?.startExport()}
      />

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
        {/* Stage Viewport Center */}
        <main className="flex-1 min-w-0 min-h-[260px] md:min-h-0 relative flex flex-col items-center justify-center p-1.5 sm:p-2 bg-[#e8eaef] dark:bg-[#0e0f13]">
          {/* Slim top viewport overlay bar */}
          <div className="w-full flex items-center justify-between gap-2 mb-1 px-1 shrink-0">
            <div className="text-xs text-neutral-600 dark:text-neutral-400 truncate">
              <span className="font-semibold text-neutral-900 dark:text-neutral-200">{scene.set}</span>
              {selectedObj && (
                <>
                  <span className="mx-1.5 opacity-40">·</span>
                  <span>{getDisplayName(selectedObj.type)}</span>
                </>
              )}
              <span className="hidden md:inline mx-1.5 opacity-40">·</span>
              <span className="hidden md:inline text-[11px] opacity-75">
                Drag cast to move · Left-drag orbit · Right/Shift-drag pan · Wheel zoom
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const story = createAllCastStoryScene();
                  setSelectedId(story.objs[0]?.id ?? null);
                  setSelectedBlock(null);
                  handleSeek(0);
                  commitScene(story, true, true, story.objs[0]?.id ?? null);
                  showToast('Loaded All-Cast Harvest Storyline (10 characters & animals)!');
                }}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold bg-indigo-500/15 border border-indigo-500/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/25 transition-colors cursor-pointer"
                title="Load full 26s storyline movie with all characters, Indian dresses, animals & Soil Cutaway"
              >
                <Film className="w-3 h-3" />
                <span>Full Story</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const paddy = createPaddyDemoScene();
                  setSelectedId(paddy.objs[0]?.id ?? null);
                  setSelectedBlock(null);
                  handleSeek(0);
                  commitScene(paddy, true, true, paddy.objs[0]?.id ?? null);
                  showToast('Paddy Field movie demo loaded!');
                }}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer"
                title="Load Village Paddy Field multi-angle demo"
              >
                <Sparkles className="w-3 h-3" />
                <span>Paddy Movie</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const farm = createCauliflowerFarmScene();
                  setSelectedId(farm.objs[0]?.id ?? null);
                  setSelectedBlock(null);
                  handleSeek(0);
                  commitScene(farm, true, true, farm.objs[0]?.id ?? null);
                  showToast('Cauliflower 3D Farm Short loaded!');
                }}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold bg-lime-500/15 border border-lime-500/40 text-lime-700 dark:text-lime-300 hover:bg-lime-500/25 transition-colors cursor-pointer"
                title="Load Cauliflower 3D Farm Short (drip lines, cauliflower rows, profit cash fan)"
              >
                <Sparkles className="w-3 h-3" />
                <span>Farm 3D</span>
              </button>
              <button
                type="button"
                onClick={handleSaveCamera}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-colors cursor-pointer"
                title="Save current free camera angle onto the Camera timeline track"
              >
                <Camera className="w-3 h-3" />
                <span>Save Cam</span>
              </button>
              <button
                type="button"
                onClick={handleTogglePinPath}
                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  pinMode
                    ? 'bg-rose-500 text-white'
                    : 'bg-white dark:bg-[#1b1d24] text-neutral-700 dark:text-neutral-200 border border-neutral-200 dark:border-white/10 hover:border-amber-500'
                }`}
              >
                <MapPin className="w-3 h-3" />
                <span>{pinMode ? 'Finish Path' : 'Pin Path'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !gridOn;
                  setGridOn(next);
                  engineRef.current?.setGrid(next);
                }}
                className={`inline-flex items-center justify-center w-7 h-7 rounded-md border transition-colors cursor-pointer ${
                  gridOn
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300'
                    : 'bg-white dark:bg-[#1b1d24] border-neutral-200 dark:border-white/10 text-neutral-500'
                }`}
                title="Toggle stage grid"
                aria-label="Toggle grid"
              >
                <Grid3x3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.zoomCamera(0.86)}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-white dark:bg-[#1b1d24] border border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-300 hover:border-amber-500 cursor-pointer"
                title="Zoom in"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.zoomCamera(1.16)}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-white dark:bg-[#1b1d24] border border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-300 hover:border-amber-500 cursor-pointer"
                title="Zoom out"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.resetFreeCam()}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-white dark:bg-[#1b1d24] border border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-300 hover:border-amber-500 cursor-pointer"
                title="Reset camera angle"
                aria-label="Reset camera"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZenMode((z) => !z)}
                className="hidden lg:inline-flex w-7 h-7 items-center justify-center rounded-md bg-white dark:bg-[#1b1d24] border border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-300 hover:border-amber-500 cursor-pointer"
                title="Focus stage mode (H)"
                aria-label="Focus mode"
              >
                {zenMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* 3D Canvas Container — fills maximum space cleanly with exact aspect ratio */}
          <div
            ref={stageWrapRef}
            className="flex-1 min-h-[210px] md:min-h-0 w-full flex items-center justify-center relative overflow-hidden"
          >
            <canvas
              ref={canvasRef}
              width={1280}
              height={720}
              className="rounded-xl shadow-2xl border border-black/20 dark:border-white/10 touch-none bg-black block"
              style={
                stageBox
                  ? { width: `${stageBox.w}px`, height: `${stageBox.h}px` }
                  : { maxWidth: '100%', maxHeight: '100%', aspectRatio: tall ? '9 / 16' : '16 / 9' }
              }
            />

            {/* Toast Notification */}
            {toast && (
              <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-neutral-900/90 text-white text-xs font-medium shadow-lg border border-white/10">
                {toast}
              </div>
            )}
          </div>

          {/* Slim Transport Bar */}
          <div className="mt-1.5 shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-[#171920] border border-neutral-200 dark:border-white/[0.08] shadow-sm">
            <button
              type="button"
              onClick={() => handleSeek(0)}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
              title="Jump to start"
              aria-label="Jump to start"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleTogglePlay}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 transition-colors cursor-pointer"
              title="Play / Pause (Space)"
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>
            <div className="font-mono-num text-xs text-neutral-700 dark:text-neutral-200 px-2 whitespace-nowrap">
              {fmtClock(time)} <span className="text-neutral-400">/ {fmtClock(duration)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={duration}
              step={0.1}
              value={time}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="studio-slider w-28 sm:w-44"
              aria-label="Playback position"
            />
            <button
              type="button"
              onClick={() => {
                const next = !loop;
                setLoop(next);
                engineRef.current?.setLoop(next);
              }}
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                loop
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                  : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10'
              }`}
              title="Loop playback"
              aria-label="Toggle loop"
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                engineRef.current?.setMuted(next);
              }}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
              title={muted ? 'Unmute audio' : 'Mute audio'}
              aria-label="Toggle mute"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !aiVoice;
                setAiVoice(next);
                engineRef.current?.setAiVoice(next);
                showToast(next ? 'AI Voice dialogue enabled.' : 'AI Voice dialogue off.');
              }}
              className={`h-7 px-2 inline-flex items-center gap-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                aiVoice
                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                  : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10'
              }`}
              title="Speak dialogue captions using Web Speech Voice during playback"
            >
              <Mic className="w-3 h-3" />
              <span className="hidden sm:inline">Voice</span>
            </button>
          </div>
        </main>

        {/* Right Studio Inspector */}
        {!zenMode && (
          <InspectorPanel
            tab={tab}
            onTabChange={setTab}
            scene={scene}
            selectedObj={selectedObj}
            time={time}
            customProps={customProps}
            allProps={allProps}
            mocapLive={mocapLive}
            mocapArmed={mocapArmed}
            mocapStatus={mocapStatus}
            onAddCharacter={(name) => handleAddObject(name, 1)}
            onAddNPCs={handleAddNPCs}
            onAddProp={(name) => handleAddObject(name, 0)}
            onDeleteCustomProp={handleDeleteCustomProp}
            onRotateSelected={handleRotateSelected}
            onSetFacing={handleSetFacing}
            onScaleSelected={handleScaleSelected}
            onRedressSelected={handleRedressSelected}
            onDuplicateSelected={handleDuplicateSelected}
            onDeleteSelected={() => selectedObj && handleDeleteObject(selectedObj.id)}
            onApplyAction={handleApplyAction}
            onWalkDirection={handleWalkDirection}
            onAddShot={handleAddShot}
            onSaveCamera={handleSaveCamera}
            onSelectSet={handleSelectSet}
            onToggleFaceSpeaker={handleToggleFaceSpeaker}
            onAddCaption={handleAddCaption}
            onDeleteCaption={handleDeleteCaption}
            onUpdateCaption={handleUpdateCaption}
            onSeek={handleSeek}
            onStartMocap={handleStartMocap}
            onRecordMocapTake={handleRecordMocapTake}
            onStopMocap={handleStopMocap}
            onClearMocapTake={handleClearMocapTake}
            onSaveCustomProp={handleSaveCustomProp}
          />
        )}
      </div>

      {/* Bottom Timeline Dock */}
      {!zenMode && (
        <Timeline
          scene={scene}
          time={time}
          playing={playing}
          selectedObjId={selectedId}
          selectedBlock={selectedBlock}
          collapsed={timelineCollapsed}
          onToggleCollapsed={() => setTimelineCollapsed((c) => !c)}
          onSeek={handleSeek}
          onSelectObject={(id) => setSelectedId(id)}
          onDeleteObject={handleDeleteObject}
          onSelectBlock={setSelectedBlock}
          onMoveBlockTime={handleMoveBlockTime}
          onUpdateActionBlock={handleUpdateActionBlock}
          onResizeCaption={handleResizeCaption}
          onDeleteBlock={handleDeleteBlock}
          onDuplicateBlock={handleDuplicateBlock}
          onAddMoveKeyframe={handleAddMoveKeyframe}
          onSaveCameraShot={handleSaveCamera}
          onToggleFreezeChar={handleToggleFreezeChar}
          onContextMenuItem={(target, clientX, clientY) =>
            setCtxMenu({ x: clientX, y: clientY, target })
          }
          onChangeDuration={(secs) => {
            const next = cloneScene(scene);
            next.len = secs;
            commitScene(next, true, false);
          }}
        />
      )}

      {/* Right-click Context Menu (Freeze / Release & quick block actions) */}
      {ctxMenu && (() => {
        const menuW = 204;
        const menuH = ctxMenu.target.kind === 'act' ? 236 : 124;
        const left = Math.min(ctxMenu.x, window.innerWidth - menuW - 8);
        const top = Math.min(ctxMenu.y, window.innerHeight - menuH - 8);
        const itemCls =
          'w-full px-3 py-1.5 text-left text-xs font-medium flex items-center gap-2 rounded-md ' +
          'text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors cursor-pointer';

        return (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            style={{ left: Math.max(8, left), top: Math.max(8, top), width: menuW }}
            className="fixed z-50 p-1.5 rounded-xl bg-white dark:bg-[#1e212b] border border-neutral-200 dark:border-white/15 shadow-2xl space-y-0.5"
          >
            {ctxMenu.target.kind === 'char'
              ? (() => {
                  const charId = ctxMenu.target.objId;
                  const targetObj = scene.objs.find((o) => o.id === charId);
                  if (!targetObj) return null;
                  return (
                    <>
                      <div className="px-3 py-1 text-[10px] font-semibold text-neutral-400 truncate">
                        {getDisplayName(targetObj.type)}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleToggleFreezeChar(targetObj.id);
                          setCtxMenu(null);
                        }}
                        className={`${itemCls} ${
                          targetObj.frozen ? 'text-sky-600 dark:text-sky-300' : ''
                        }`}
                      >
                        <Snowflake className="w-3.5 h-3.5 text-sky-500" />
                        <span>{targetObj.frozen ? 'Release Character' : 'Freeze Character'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = cloneScene(sceneRef.current);
                          const tObj = next.objs.find((o) => o.id === targetObj.id);
                          if (tObj) tObj.rot = 0;
                          commitScene(next, true, false);
                          setCtxMenu(null);
                          showToast(`${getDisplayName(targetObj.type)} facing front.`);
                        }}
                        className={itemCls}
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-neutral-400" />
                        <span>Face Front (Reset)</span>
                      </button>
                    </>
                  );
                })()
              : ctxMenu.target.kind === 'act'
                ? (() => {
                    const { objId, index } = ctxMenu.target;
                    const obj = scene.objs.find((o) => o.id === objId);
                    const act = obj?.acts[index];
                    if (!obj || !act) return null;
                    const isFrozen = act.mode === 'freeze';
                    return (
                      <>
                        <div className="px-3 py-1 text-[10px] font-semibold text-neutral-400 truncate">
                          {getDisplayName(obj.type)} · {act.a.split('|')[0]}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleUpdateActionBlock(
                              objId,
                              index,
                              isFrozen
                                ? { mode: 'loop' }
                                : { mode: 'freeze', freezeAt: act.freezeAt ?? 0.35 },
                              true,
                            );
                            setCtxMenu(null);
                            showToast(isFrozen ? 'Action released to Loop.' : 'Action frozen.');
                          }}
                          className={itemCls}
                        >
                          {isFrozen ? (
                            <>
                              <Repeat className="w-3.5 h-3.5 text-indigo-400" />
                              <span>Release to Loop</span>
                            </>
                          ) : (
                            <>
                              <Snowflake className="w-3.5 h-3.5 text-sky-500" />
                              <span>Freeze Action</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleUpdateActionBlock(objId, index, { mode: 'once' }, true);
                            setCtxMenu(null);
                          }}
                          className={itemCls}
                        >
                          <Play className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Play Once</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleToggleFreezeChar(objId);
                            setCtxMenu(null);
                          }}
                          className={itemCls}
                        >
                          <Snowflake className="w-3.5 h-3.5 text-sky-400" />
                          <span>{obj.frozen ? 'Release Character' : 'Freeze Character'}</span>
                        </button>
                        <div className="my-1 h-px bg-neutral-200 dark:bg-white/10" />
                        <button
                          type="button"
                          onClick={() => {
                            handleDuplicateBlock({ kind: 'act', objId, index });
                            setCtxMenu(null);
                          }}
                          className={itemCls}
                        >
                          <Copy className="w-3.5 h-3.5 text-neutral-400" />
                          <span>Duplicate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleDeleteBlock({ kind: 'act', objId, index });
                            setCtxMenu(null);
                          }}
                          className={`${itemCls} text-rose-500 hover:bg-rose-500/15`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Action</span>
                        </button>
                      </>
                    );
                  })()
                : (() => {
                    const { index } = ctxMenu.target;
                    const cap = scene.caps[index];
                    if (!cap) return null;
                    return (
                      <>
                        <div className="px-3 py-1 text-[10px] font-semibold text-neutral-400 truncate">
                          Caption @ {cap.t.toFixed(1)}s
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleSeek(cap.t);
                            setCtxMenu(null);
                          }}
                          className={itemCls}
                        >
                          <Play className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Jump to Line</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleDeleteCaption(index);
                            setCtxMenu(null);
                          }}
                          className={`${itemCls} text-rose-500 hover:bg-rose-500/15`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Caption</span>
                        </button>
                      </>
                    );
                  })()}
          </div>
        );
      })()}

      <ExportModal
        state={exportState}
        onFinishEarly={() => engineRef.current?.startExport()}
        onCancel={() => engineRef.current?.cancelExport()}
      />
    </div>
  );
}
