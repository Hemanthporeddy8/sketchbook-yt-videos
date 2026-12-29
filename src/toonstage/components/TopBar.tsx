import React from 'react';
import {
  Camera,
  Download,
  FilePlus2,
  Moon,
  Redo2,
  RotateCcw,
  Sun,
  Undo2,
} from 'lucide-react';

interface TopBarProps {
  canUndo: boolean;
  canRedo: boolean;
  tall: boolean;
  theme: 'dark' | 'light';
  isExporting: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onToggleAspect: () => void;
  onToggleTheme: () => void;
  onNewScene: () => void;
  onReloadDemo: () => void;
  onSnapshot: () => void;
  onExport: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  canUndo,
  canRedo,
  tall,
  theme,
  isExporting,
  onUndo,
  onRedo,
  onToggleAspect,
  onToggleTheme,
  onNewScene,
  onReloadDemo,
  onSnapshot,
  onExport,
}) => {
  const iconBtn =
    'inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ' +
    'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-white/10 ' +
    'disabled:opacity-35 disabled:pointer-events-none cursor-pointer';

  return (
    <header className="h-13 shrink-0 px-4 flex items-center justify-between gap-4 border-b border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#171920] z-30">
      {/* Brand Wordmark */}
      <div className="flex items-center gap-3 shrink-0">
        <span className="font-display text-lg font-bold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0">
          Toon Stage
        </span>
      </div>

      {/* Center Studio Actions */}
      <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className={iconBtn}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          className={iconBtn}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>
        <span className="mx-1.5 h-4 w-px bg-neutral-200 dark:bg-white/10 shrink-0" />
        <button
          type="button"
          onClick={onNewScene}
          className={iconBtn}
          title="Start a blank empty stage"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New</span>
        </button>
        <button
          type="button"
          onClick={onReloadDemo}
          className={iconBtn}
          title="Reload the demo scene"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Demo</span>
        </button>
        <span className="mx-1.5 h-4 w-px bg-neutral-200 dark:bg-white/10 shrink-0" />
        <button
          type="button"
          onClick={onToggleAspect}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-neutral-100 dark:bg-white/[0.06] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/80 dark:hover:bg-white/12 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Switch between Shorts 9:16 and YouTube 16:9"
        >
          <span
            className={`inline-block border border-current rounded-[2px] ${
              tall ? 'w-2.5 h-4' : 'w-4 h-2.5'
            }`}
          />
          <span>{tall ? '9:16 Shorts' : '16:9 Video'}</span>
        </button>
        <button
          type="button"
          onClick={onSnapshot}
          className={iconBtn}
          title="Save current frame as PNG"
          aria-label="Save snapshot"
        >
          <Camera className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Snap</span>
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          className={iconBtn}
          title="Switch light/dark studio theme"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </nav>

      {/* Primary Action */}
      <button
        type="button"
        onClick={onExport}
        className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-neutral-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{isExporting ? 'Stop & Save' : 'Export'}</span>
      </button>
    </header>
  );
};
