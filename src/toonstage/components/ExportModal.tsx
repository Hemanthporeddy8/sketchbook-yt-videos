import React from 'react';
import { Square, X } from 'lucide-react';
import type { ExportState } from '../types/studio';

interface ExportModalProps {
  state: ExportState;
  onFinishEarly: () => void;
  onCancel: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  state,
  onFinishEarly,
  onCancel,
}) => {
  if (!state.active) return null;
  const pct = state.total > 0 ? Math.min(100, (state.elapsed / state.total) * 100) : 0;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,420px)] rounded-xl bg-neutral-900 border border-white/12 shadow-2xl px-4 py-3 text-white">
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate">
            {state.statusText || 'Recording video...'}
          </div>
          <div className="font-mono-num text-[11px] text-neutral-400">
            {state.elapsed.toFixed(1)}s / {state.total.toFixed(1)}s · {state.format.split(';')[0]}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onFinishEarly}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold bg-amber-500 text-neutral-950 hover:bg-amber-400 transition-colors cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            Save
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center w-7 h-7 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Cancel export"
            aria-label="Cancel export"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full bg-amber-500 transition-[width] duration-100"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
