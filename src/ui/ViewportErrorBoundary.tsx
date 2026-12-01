import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  label?: string;
}

interface State {
  error: Error | null;
}

export class ViewportErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn(`[${this.props.label ?? "Viewport"}] caught error:`, error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#090b10] p-6 text-center text-slate-200">
          <div className="text-sm font-bold text-amber-300">
            {this.props.label ?? "3D Viewport"} hit a render error
          </div>
          <div className="max-w-md rounded bg-black/50 px-3 py-2 font-mono text-[11px] text-rose-300">
            {this.state.error.message}
          </div>
          <button
            onClick={() => this.setState({ error: null })}
            className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-bold text-black hover:bg-cyan-400"
          >
            Reload Viewport
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
