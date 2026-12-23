import {
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FolderOpen,
  Monitor,
  MonitorUp,
  Pause,
  Play,
  RotateCw,
  Square,
} from 'lucide-react';
import {ChangeEvent, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AHK_SAMPLES,
  AhkActionKind,
  buildAhkInspectorReport,
  parseAhkScript,
} from '../data/ahkParser';
import {
  isDesktopApp,
  launchNativeAhk,
  pollNativeAhk,
  setNativeAhkDocked,
  stopNativeAhk,
  updateNativeAhkDockRect,
} from '../desktop/bridge';
import {generateAhkScript, triggerFileDownload} from '../generators/windowsGenerators';
import {SpammerConfig} from '../types/spammer';

export interface NativeMonitorFrame {
  width: number;
  height: number;
  detailsOpen: boolean;
}

interface AhkPanelProps {
  config: SpammerConfig;
  scriptName?: string;
  onScriptNameChange?: (name: string) => void;
  onPatch: (patch: Partial<SpammerConfig>) => void;
  onExpandedChange?: (expanded: boolean) => void;
  onNativeFrameChange?: (frame: NativeMonitorFrame | null) => void;
}

type DetailsTab = 'code' | 'hotkeys' | 'inspect' | 'ahkPath';

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function fitNativeCssSize(physW: number, physH: number): {width: number; height: number} | null {
  if (physW < 80 || physH < 60) return null;
  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.round(physW / dpr);
  const cssH = Math.round(physH / dpr);
  const maxW = Math.max(360, (window.screen?.availWidth || 1280) - 96);
  const maxH = Math.max(260, (window.screen?.availHeight || 720) - 260);
  return {
    width: Math.min(maxW, Math.max(240, cssW)),
    height: Math.min(maxH, Math.max(160, cssH)),
  };
}

export function AhkPanel({
  config,
  scriptName,
  onScriptNameChange,
  onPatch,
  onExpandedChange,
  onNativeFrameChange,
}: AhkPanelProps) {
  const inDesktop = isDesktopApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const monitorGlassRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const noteTimerRef = useRef<number | null>(null);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsTab, setDetailsTab] = useState<DetailsTab>('code');
  const [docked, setDocked] = useState(true);
  const [simState, setSimState] = useState<'idle' | 'running' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [copied, setCopied] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [nativeHasWindow, setNativeHasWindow] = useState(false);
  const [nativePid, setNativePid] = useState(0);
  const [nativeSize, setNativeSize] = useState<{width: number; height: number} | null>(null);

  const parsed = useMemo(() => parseAhkScript(config.ahkScript), [config.ahkScript]);
  const displayTitle =
    parsed.guiTitle || (scriptName ? scriptName.replace(/\.(ahk|txt)$/i, '') : 'Macro Window');

  const flashNote = useCallback((msg: string, ms = 2400) => {
    setStatusNote(msg);
    if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    if (ms > 0) {
      noteTimerRef.current = window.setTimeout(() => {
        setStatusNote((prev) => (prev === msg ? '' : prev));
      }, ms);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    };
  }, []);

  useEffect(() => {
    onExpandedChange?.(true);
  }, [onExpandedChange]);

  // Tell App.tsx to auto-size the outer shell and OS window tightly around the real AHK window
  useEffect(() => {
    if (inDesktop && docked && simState !== 'idle' && nativeHasWindow && nativeSize) {
      onNativeFrameChange?.({
        width: nativeSize.width,
        height: nativeSize.height,
        detailsOpen,
      });
    } else {
      onNativeFrameChange?.(null);
    }
  }, [inDesktop, docked, simState, nativeHasWindow, nativeSize, detailsOpen, onNativeFrameChange]);

  useEffect(() => {
    return () => {
      onNativeFrameChange?.(null);
    };
  }, [onNativeFrameChange]);

  const getDockRect = useCallback(() => {
    const el = monitorGlassRef.current;
    if (!el) return {x: 40, y: 120, width: 640, height: 360};
    const r = el.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const x = Math.round(r.left * dpr);
    const y = Math.round(r.top * dpr);
    const width = Math.max(120, Math.round(r.width * dpr));
    const height = Math.max(90, Math.round(r.height * dpr));
    return {x, y, width, height};
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
  }, [stopTimer]);

  useEffect(() => stopTimer, [stopTimer]);

  const resetNativeState = useCallback(() => {
    stopTimer();
    setSimState('idle');
    setNativeHasWindow(false);
    setNativePid(0);
    setNativeSize(null);
    setElapsedSec(0);
  }, [stopTimer]);

  // Poll the running AutoHotkey process and capture its real window dimensions
  useEffect(() => {
    if (!inDesktop || simState === 'idle') return;
    const id = window.setInterval(async () => {
      const st = await pollNativeAhk();
      if (!st) return;
      setNativeHasWindow(st.hasWindow);
      setNativePid(st.pid);
      if (st.hasWindow && st.winWidth >= 80 && st.winHeight >= 60) {
        const fitted = fitNativeCssSize(st.winWidth, st.winHeight);
        if (fitted) {
          setNativeSize((prev) =>
            prev && prev.width === fitted.width && prev.height === fitted.height ? prev : fitted
          );
        }
      }
      if (st.message) setStatusNote(st.message);
      if (!st.alive) {
        resetNativeState();
      }
    }, 300);
    return () => window.clearInterval(id);
  }, [inDesktop, simState, resetNativeState]);

  // Keep the embedded real Win32 AHK HWND locked 1:1 to the auto-fitted monitor glass
  useEffect(() => {
    if (!inDesktop || !docked || simState === 'idle' || !nativeHasWindow) return;
    const syncRect = () => {
      void updateNativeAhkDockRect(getDockRect());
    };
    const raf = window.requestAnimationFrame(syncRect);
    const t1 = window.setTimeout(syncRect, 60);
    const t2 = window.setTimeout(syncRect, 180);
    const el = monitorGlassRef.current;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncRect) : null;
    if (el && ro) ro.observe(el);
    window.addEventListener('resize', syncRect);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ro?.disconnect();
      window.removeEventListener('resize', syncRect);
    };
  }, [inDesktop, docked, simState, nativeHasWindow, nativeSize, detailsOpen, getDockRect]);

  const setDockedMode = useCallback(
    (next: boolean) => {
      setDocked(next);
      if (inDesktop && simState !== 'idle') {
        void setNativeAhkDocked(next, getDockRect());
      }
    },
    [inDesktop, simState, getDockRect]
  );

  const handleLoadFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onPatch({ahkScript: String(reader.result || '')});
      onScriptNameChange?.(file.name);
      if (inDesktop) void stopNativeAhk();
      resetNativeState();
      setDocked(true);
      setDetailsOpen(false);
      flashNote(`Loaded ${file.name}`, 2400);
    };
    reader.onerror = () => flashNote('Could not read that file.', 3000);
    reader.readAsText(file);
  };

  const handleActionClick = useCallback(
    async (id: AhkActionKind, label: string) => {
      if (inDesktop) {
        if (id === 'run' || id === 'reload') {
          if (id === 'reload') await stopNativeAhk();
          setDocked(true);
          setNativeHasWindow(false);
          setNativeSize(null);
          setElapsedSec(0);
          setStatusNote('Launching AutoHotkey…');
          const st = await launchNativeAhk(
            config.ahkScript,
            config.ahkExePath,
            getDockRect(),
            config.ahkScriptPath || ''
          );
          if (st && st.alive) {
            setSimState('running');
            setNativeHasWindow(st.hasWindow);
            setNativePid(st.pid);
            if (st.hasWindow && st.winWidth >= 80 && st.winHeight >= 60) {
              setNativeSize(fitNativeCssSize(st.winWidth, st.winHeight));
            }
            startTimer();
            setStatusNote(st.message || `${label} running`);
          } else {
            resetNativeState();
            setStatusNote(
              st?.message || 'Could not launch AutoHotkey. Install AHK v2/v1 or set its path in Details.'
            );
          }
        } else if (id === 'pause' || id === 'suspend') {
          flashNote('Use the script hotkey inside the docked window to pause/suspend.', 2600);
        } else {
          await stopNativeAhk();
          resetNativeState();
          flashNote('Stopped', 1600);
        }
        return;
      }

      flashNote('Open in the Windows desktop app to launch the real AutoHotkey window.', 3200);
    },
    [inDesktop, config.ahkScript, config.ahkExePath, config.ahkScriptPath, getDockRect, startTimer, resetNativeState, flashNote]
  );

  const handleCopyReport = async () => {
    const report = buildAhkInspectorReport(config.ahkScript, parsed);
    try {
      await navigator.clipboard.writeText(report);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = report;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const ledColor =
    simState === 'running'
      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
      : simState === 'paused'
        ? 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.85)]'
        : 'bg-zinc-600';

  const isNativeFitted = Boolean(inDesktop && docked && simState !== 'idle' && nativeHasWindow && nativeSize);

  return (
    <div className="space-y-3 text-xs">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <select
            value=""
            onChange={(e) => {
              const s = AHK_SAMPLES.find((item) => item.id === e.target.value);
              if (!s) return;
              if (inDesktop) void stopNativeAhk();
              resetNativeState();
              setDocked(true);
              onPatch({ahkScript: s.code});
              onScriptNameChange?.(`${s.label}.ahk`);
              setDetailsOpen(false);
              flashNote(`Loaded ${s.label}`, 2000);
            }}
            aria-label="Pick a sample macro"
            className="ex-field ex-select h-8 rounded-xl px-2.5 text-[11px] text-zinc-200 outline-none"
          >
            <option value="" className="bg-zinc-900">
              Samples
            </option>
            {AHK_SAMPLES.map((s) => (
              <option key={s.id} value={s.id} className="bg-zinc-900">
                {s.label}
              </option>
            ))}
          </select>

          <input
            ref={fileRef}
            type="file"
            accept=".ahk,.txt"
            onChange={handleLoadFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="ex-btn-ghost flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-medium text-zinc-200 whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[var(--ex-accent)]" aria-hidden="true" />
            Open file
          </button>

          {statusNote && (
            <span className="hidden max-w-[220px] truncate text-[10.5px] text-zinc-400 sm:inline">
              {statusNote}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDockedMode(!docked)}
            disabled={simState === 'idle'}
            className="ex-btn-ghost flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-medium text-zinc-200 whitespace-nowrap disabled:opacity-40"
          >
            {docked ? (
              <>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                Pop out
              </>
            ) : (
              <>
                <MonitorUp className="h-3 w-3 text-[var(--ex-accent)]" aria-hidden="true" />
                Dock in monitor
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setDetailsOpen((o) => !o)}
            aria-expanded={detailsOpen}
            className={`flex h-8 items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium transition-all whitespace-nowrap ${
              detailsOpen ? 'ex-seg-active' : 'ex-btn-ghost text-zinc-200'
            }`}
          >
            Details
            <ChevronDown className={`h-3 w-3 transition-transform ${detailsOpen ? 'rotate-180' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => triggerFileDownload(scriptName || 'script.ahk', config.ahkScript)}
            title="Export .ahk file"
            aria-label="Export .ahk file"
            className="ex-btn-ghost flex h-8 w-8 items-center justify-center rounded-xl text-zinc-200"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Physical Monitor Frame — auto-sizes tightly around the real native AutoHotkey window */}
      <div className="flex flex-col items-center pt-0.5">
        <div
          className="ex-monitor-bezel rounded-[18px] border border-white/[0.14] p-2.5 pb-2 transition-[width] duration-200"
          style={isNativeFitted && nativeSize ? {width: `${nativeSize.width + 22}px`, maxWidth: '100%'} : {width: '100%'}}
        >
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="truncate text-[9.5px] font-medium tracking-wide text-zinc-400">
              {displayTitle}
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-700" aria-hidden="true" />
            <span className="font-mono text-[9.5px] text-zinc-400 tabular-nums">
              {simState === 'idle' ? 'Standby' : formatElapsed(elapsedSec)}
            </span>
          </div>

          <div
            ref={monitorGlassRef}
            className={`ex-monitor-screen relative mx-auto flex items-center justify-center overflow-hidden rounded-[10px] transition-[width,height] duration-200 ${
              isNativeFitted ? '' : 'h-[320px] w-full'
            }`}
            style={
              isNativeFitted && nativeSize
                ? {width: `${nativeSize.width}px`, height: `${nativeSize.height}px`, maxWidth: '100%'}
                : undefined
            }
          >
            {!isNativeFitted && (
              <div
                className="pointer-events-none absolute inset-0 opacity-[0.05]"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                }}
                aria-hidden="true"
              />
            )}

            {!docked ? (
              <div className="relative z-10 flex flex-col items-center gap-3 px-6 text-center">
                <ExternalLink className="h-8 w-8 text-zinc-500" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-[13px] font-semibold text-zinc-100">
                    {displayTitle} is popped out
                  </p>
                  <p className="max-w-[300px] text-[11px] leading-relaxed text-zinc-400">
                    The real macro window is floating on its own outside ExpieTask.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDockedMode(true)}
                  className="ex-accent-btn flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[11.5px] font-semibold"
                >
                  <MonitorUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Dock back inside monitor
                </button>
              </div>
            ) : inDesktop && simState !== 'idle' ? (
              !nativeHasWindow ? (
                <div className="relative z-10 flex flex-col items-center gap-2 px-6 text-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-400/10">
                    <Monitor className="h-5 w-5 text-emerald-300" aria-hidden="true" />
                  </div>
                  <p className="text-[12.5px] font-semibold text-white">
                    {displayTitle} running{nativePid ? ` (PID ${nativePid})` : ''}
                  </p>
                  <p className="max-w-[340px] text-[11px] leading-relaxed text-zinc-400">
                    Waiting for AutoHotkey to open its real window so the monitor can wrap around it.
                  </p>
                </div>
              ) : null
            ) : (
              <div className="relative z-10 flex flex-col items-center gap-3 px-6 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.1] bg-white/[0.04]">
                  <Monitor className="h-5 w-5 text-[var(--ex-accent)]" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-[13.5px] font-semibold text-white">{displayTitle}</p>
                  <p className="max-w-[340px] text-[11px] leading-relaxed text-zinc-400">
                    {inDesktop
                      ? 'Press Launch to run this script and fit the monitor tightly around its real AutoHotkey window.'
                      : 'The real AutoHotkey window docks right here in the Windows desktop app and auto-fits this screen around it.'}
                  </p>
                </div>
                {inDesktop && (
                  <button
                    type="button"
                    onClick={() => void handleActionClick('run', 'Launch')}
                    className="ex-accent-btn flex h-9 items-center gap-1.5 rounded-xl px-4 text-[12px] font-semibold"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    Launch inside monitor
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 px-1.5">
            <span className="font-mono text-[9.5px] text-zinc-500 tabular-nums">
              {isNativeFitted && nativeSize ? `${nativeSize.width} × ${nativeSize.height}` : 'Auto-fit'}
            </span>

            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full transition-colors ${ledColor}`} aria-hidden="true" />
              <span className="text-[10px] font-medium text-zinc-400">
                {simState === 'running' ? 'Live' : 'Off'}
              </span>
            </div>
          </div>
        </div>

        <div className="ex-monitor-neck h-4 w-16 rounded-b-sm" aria-hidden="true" />
        <div className="ex-monitor-base h-2 w-44 rounded-full" aria-hidden="true" />
      </div>

      {/* Simple transport buttons */}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
        {parsed.actions.map((act) => {
          const isPrimary = act.id === 'run';
          const Icon =
            act.id === 'run'
              ? Play
              : act.id === 'stop'
                ? Square
                : act.id === 'reload'
                  ? RotateCw
                  : Pause;
          return (
            <button
              key={`${act.id}-${act.label}`}
              type="button"
              onClick={() => void handleActionClick(act.id, act.label)}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-xl px-4 text-[12px] font-semibold transition-all whitespace-nowrap ${
                isPrimary ? 'ex-accent-btn' : 'ex-btn-ghost text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {act.label}
            </button>
          );
        })}
      </div>

      {/* Collapsible Details Drawer */}
      {detailsOpen && (
        <div className="space-y-2.5 border-t border-white/[0.08] pt-3">
          <div className="ex-seg-track grid grid-cols-4 gap-0.5 rounded-xl p-1 text-[11px]">
            {(
              [
                {id: 'code', label: 'Script code'},
                {id: 'hotkeys', label: `Hotkeys · ${parsed.hotkeys.length}`},
                {id: 'inspect', label: 'Check script'},
                {id: 'ahkPath', label: 'AHK path'},
              ] as {id: DetailsTab; label: string}[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setDetailsTab(item.id)}
                className={`h-7 rounded-lg font-medium transition-all whitespace-nowrap ${
                  detailsTab === item.id ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {detailsTab === 'code' && (
            <div className="space-y-2">
              <textarea
                value={config.ahkScript}
                onChange={(e) => onPatch({ahkScript: e.target.value})}
                spellCheck={false}
                placeholder="; Paste your AutoHotkey script here"
                className="ex-scroll ex-field h-32 w-full resize-none rounded-xl p-2.5 font-mono text-[10.5px] leading-relaxed text-zinc-100 outline-none placeholder:text-zinc-500"
              />
              <button
                type="button"
                onClick={() => {
                  if (inDesktop) void stopNativeAhk();
                  resetNativeState();
                  onPatch({ahkScript: generateAhkScript(config)});
                  onScriptNameChange?.('generated.ahk');
                  flashNote('Created script from Clicker / Keys', 2200);
                }}
                className="ex-btn-ghost flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-[11px] font-medium text-zinc-200"
              >
                <FileCode2 className="h-3.5 w-3.5 text-[var(--ex-accent)]" aria-hidden="true" />
                Create script from Clicker / Keys
              </button>
            </div>
          )}

          {detailsTab === 'hotkeys' && (
            <div className="space-y-1.5">
              {parsed.hotkeys.length === 0 ? (
                <p className="py-1.5 text-[11px] text-zinc-400">
                  No hotkeys found in this script yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {parsed.hotkeys.map((hk, idx) => (
                    <span
                      key={`${hk.key}-${idx}`}
                      className="ex-field flex h-8 items-center gap-2 rounded-lg px-3 text-[11px]"
                    >
                      <span className="font-mono font-semibold" style={{color: 'var(--ex-accent)'}}>
                        {hk.key}
                      </span>
                      <span className="max-w-[200px] truncate text-zinc-400">{hk.action}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {detailsTab === 'inspect' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-zinc-400">
                <span>
                  Hotkeys: {parsed.hotkeys.length}
                  {nativeSize ? ` · Native window: ${nativeSize.width} × ${nativeSize.height}` : ''}
                </span>
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="ex-btn-ghost flex h-7 items-center gap-1 rounded-lg px-2 text-[10.5px] text-zinc-200"
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3 text-[var(--ex-accent)]" aria-hidden="true" />
                  )}
                  {copied ? 'Copied' : 'Copy report'}
                </button>
              </div>
              <div className="ex-scroll h-20 overflow-y-auto rounded-lg border border-white/[0.08] bg-black/35 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-zinc-300">
                {parsed.unrecognizedLines.length === 0 ? (
                  <div className="text-emerald-300">Script looks clean.</div>
                ) : (
                  parsed.unrecognizedLines.map((u) => (
                    <div key={u.lineNumber} className="truncate text-amber-200">
                      L{u.lineNumber}: {u.text}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {detailsTab === 'ahkPath' && (
            <div className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-[10.5px] text-zinc-400">
                  Direct .ahk file path (optional — keeps icons, profiles, and #Include files working in the script&apos;s own folder)
                </span>
                <input
                  type="text"
                  value={config.ahkScriptPath || ''}
                  onChange={(e) => onPatch({ahkScriptPath: e.target.value})}
                  placeholder="C:\Users\You\Macros\MyMacro\MyMacro.ahk"
                  className="ex-field h-9 w-full rounded-xl px-3 font-mono text-[11px] text-zinc-100 outline-none placeholder:text-zinc-500"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[10.5px] text-zinc-400">
                  Optional path to AutoHotkey64.exe (leave blank to auto-detect on Windows)
                </span>
                <input
                  type="text"
                  value={config.ahkExePath}
                  onChange={(e) => onPatch({ahkExePath: e.target.value})}
                  placeholder="C:\Program Files\AutoHotkey\v2\AutoHotkey64.exe"
                  className="ex-field h-9 w-full rounded-xl px-3 font-mono text-[11px] text-zinc-100 outline-none placeholder:text-zinc-500"
                />
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
