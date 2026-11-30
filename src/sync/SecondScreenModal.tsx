import { useState, useEffect } from "react";
import { X, Tv, Copy, Check, ExternalLink, Monitor, Laptop, RefreshCw } from "lucide-react";
import { roomSync, type RoomRole } from "./roomSync";

interface SecondScreenModalProps {
  onClose: () => void;
  onEnterDisplayMode?: () => void;
}

export function SecondScreenModal({ onClose, onEnterDisplayMode }: SecondScreenModalProps) {
  const [tab, setTab] = useState<"host" | "join">("host");
  const [roomCode, setRoomCode] = useState<string>(roomSync.getRoomCode() || "");
  const [joinInput, setJoinInput] = useState<string>("");
  const [peerCount, setPeerCount] = useState<number>(roomSync.getPeerCount());
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [currentRole, setCurrentRole] = useState<RoomRole>(roomSync.getRole());

  useEffect(() => {
    // If not in a room yet as host, auto-generate one
    if (!roomCode || currentRole !== "host") {
      const code = roomSync.createHostRoom();
      setRoomCode(code);
      setCurrentRole("host");
    }

    const unsub = roomSync.subscribe((status) => {
      setPeerCount(status.peerCount);
      setCurrentRole(status.role);
    });
    return unsub;
  }, []);

  const handleCopy = () => {
    if (!roomCode) return;
    navigator.clipboard.writeText(roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyUrl = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleNewCode = () => {
    const code = roomSync.createHostRoom();
    setRoomCode(code);
    setCurrentRole("host");
  };

  const handleOpenPopout = () => {
    if (!roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}&role=display`;
    window.open(url, "_blank", "popup=yes,width=1280,height=720,menubar=no,toolbar=no,location=no");
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinInput.trim()) return;
    roomSync.joinRoom(joinInput.trim(), "display");
    if (onEnterDisplayMode) {
      onEnterDisplayMode();
    }
    onClose();
  };

  const shareUrl = typeof window !== "undefined" && roomCode
    ? `${window.location.origin}${window.location.pathname}?room=${roomCode}&role=display`
    : "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative flex w-full max-w-lg flex-col rounded-2xl border border-white/10 bg-[#12151c] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#161a24] px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 text-black">
              <Tv className="h-4 w-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-white">Room Sync · Wireless Second Screen</span>
              <span className="ml-2 rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                Smart Code
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="grid grid-cols-2 gap-1 border-b border-white/10 bg-black/20 p-2">
          <button
            onClick={() => setTab("host")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition ${
              tab === "host"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                : "text-slate-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Laptop className="h-3.5 w-3.5" />
            <span>Cast from this Device (Host)</span>
          </button>
          <button
            onClick={() => setTab("join")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition ${
              tab === "join"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                : "text-slate-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>Use this Device as Screen (TV)</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-5">
          {tab === "host" ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed">
                Connect your TV, tablet, phone, or a second monitor on the same Wi-Fi. It will display your 3D animation full-screen in real time!
              </p>

              {/* Big Room Code Box */}
              <div className="rounded-xl border border-cyan-500/30 bg-gradient-to-b from-cyan-950/30 to-black/40 p-4 text-center">
                <span className="text-[11px] font-semibold tracking-wider uppercase text-cyan-300/80 block mb-1">
                  Smart Room Code
                </span>
                <div className="flex items-center justify-center gap-2 my-2">
                  <span className="font-mono text-4xl font-extrabold tracking-widest text-cyan-300 selection:bg-cyan-500">
                    {roomCode || "----"}
                  </span>
                  <button
                    onClick={handleCopy}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-white/20 transition"
                    title="Copy Room Code"
                  >
                    {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                  </button>
                  <button
                    onClick={handleNewCode}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-white/20 transition"
                    title="Generate New Code"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center justify-center gap-2 mt-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      peerCount > 0
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        peerCount > 0 ? "bg-emerald-400 animate-pulse" : "bg-amber-400 animate-ping"
                      }`}
                    />
                    {peerCount > 0
                      ? `${peerCount} Display Screen Connected`
                      : "Waiting for second device to join..."}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                <button
                  onClick={handleOpenPopout}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 text-xs font-bold text-black shadow-lg hover:brightness-110 active:scale-98 transition"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Open Pop-Out Window for Second Monitor</span>
                </button>

                <div className="rounded-lg border border-white/10 bg-black/30 p-2.5 text-xs text-slate-400">
                  <span className="font-semibold text-slate-300 block mb-1">To connect from another device (iPad/TV/Phone):</span>
                  <ol className="list-decimal list-inside space-y-1 text-[11.5px] text-slate-400">
                    <li>Open this website on your TV or iPad</li>
                    <li>Click <b className="text-white">📺 Room</b> &rarr; enter Room Code: <b className="text-cyan-300 font-mono">{roomCode}</b></li>
                  </ol>
                  {shareUrl && (
                    <div className="mt-2 flex items-center gap-1.5 rounded bg-black/50 px-2 py-1">
                      <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-slate-400">{shareUrl}</span>
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="shrink-0 rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-300 hover:bg-white/20"
                      >
                        {copiedUrl ? "Copied!" : "Copy Link"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed">
                Enter the 4-digit Smart Room Code shown on your main computer to turn this device into a clean, full-screen wireless monitor.
              </p>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Enter Room Code</label>
                <input
                  type="text"
                  maxLength={6}
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                  placeholder="e.g. 7492"
                  className="w-full text-center font-mono text-3xl font-extrabold tracking-widest uppercase rounded-xl border border-white/20 bg-black/50 py-3 text-cyan-300 outline-none focus:border-cyan-400 shadow-inner"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={!joinInput.trim()}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 text-xs font-bold text-black shadow-lg hover:brightness-110 disabled:opacity-40 transition"
              >
                <Monitor className="h-4 w-4" />
                <span>Launch Full Screen Display</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
