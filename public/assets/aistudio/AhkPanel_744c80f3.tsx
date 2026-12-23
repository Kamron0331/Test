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
import {generateAhkScript, triggerFileDownload} from '../generators/windowsGenerators';
import {SpammerConfig} from '../types/spammer';

interface AhkPanelProps {
  config: SpammerConfig;
  scriptName?: string;
  onScriptNameChange?: (name: string) => void;
  onPatch: (patch: Partial<SpammerConfig>) => void;
  onExpandedChange?: (expanded: boolean) => void;
}

type DetailsTab = 'code' | 'hotkeys' | 'inspect';
type MonitorFit = 'fit' | 'fill' | 'native';

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AhkPanel({
  config,
  scriptName,
  onScriptNameChange,
  onPatch,
  onExpandedChange,
}: AhkPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsTab, setDetailsTab] = useState<DetailsTab>('code');
  const [docked, setDocked] = useState(true);
  const [monitorFit, setMonitorFit] = useState<MonitorFit>('fit');
  const [simState, setSimState] = useState<'idle' | 'running' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [copied, setCopied] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const parsed = useMemo(() => parseAhkScript(config.ahkScript), [config.ahkScript]);
  const displayTitle =
    parsed.guiTitle || (scriptName ? scriptName.replace(/\.(ahk|txt)$/i, '') : 'Macro Window');

  useEffect(() => {
    onExpandedChange?.(true);
  }, [onExpandedChange]);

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

  const handleLoadFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onPatch({ahkScript: String(reader.result || '')});
      onScriptNameChange?.(file.name);
      stopTimer();
      setSimState('idle');
      setElapsedSec(0);
      setDocked(true);
      setDetailsOpen(false);
      setStatusNote(`Loaded ${file.name}`);
    };
    reader.onerror = () => setStatusNote('Could not read that file.');
    reader.readAsText(file);
  };

  const handleActionClick = (id: AhkActionKind, label: string) => {
    if (id === 'run') {
      setSimState('running');
      setDocked(true);
      setElapsedSec(0);
      startTimer();
      setStatusNote(`${label} running inside monitor`);
    } else if (id === 'pause' || id === 'suspend') {
      if (simState === 'paused') {
        setSimState('running');
        startTimer();
        setStatusNote('Running');
      } else {
        stopTimer();
        setSimState('paused');
        setStatusNote('Paused');
      }
    } else if (id === 'reload') {
      setSimState('running');
      setDocked(true);
      setElapsedSec(0);
      startTimer();
      setStatusNote('Reloaded inside monitor');
    } else {
      stopTimer();
      setSimState('idle');
      setElapsedSec(0);
      setStatusNote('Stopped');
    }
  };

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

  const dockedWindowWidthClass =
    monitorFit === 'fill'
      ? 'h-full w-full rounded-none border-0'
      : monitorFit === 'native'
        ? 'h-[260px] w-[420px] max-w-full rounded-md border border-white/15'
        : 'h-[92%] w-[94%] rounded-lg border border-white/15';

  return (
    <div className="space-y-3 text-xs">
      {/* Clean, friendly top bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <select
            value=""
            onChange={(e) => {
              const s = AHK_SAMPLES.find((item) => item.id === e.target.value);
              if (!s) return;
              stopTimer();
              setSimState('idle');
              setElapsedSec(0);
              setDocked(true);
              onPatch({ahkScript: s.code});
              onScriptNameChange?.(`${s.label}.ahk`);
              setDetailsOpen(false);
              setStatusNote(`Loaded ${s.label}`);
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
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDocked((d) => !d)}
            className="ex-btn-ghost flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-medium text-zinc-200 whitespace-nowrap"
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
            title="Save .ahk file"
            aria-label="Save .ahk file"
            className="ex-btn-ghost flex h-8 w-8 items-center justify-center rounded-xl text-zinc-200"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Physical Mock Monitor Container — hosts the macro window locally inside the bezel */}
      <div className="flex flex-col items-center pt-1">
        {/* Monitor bezel */}
        <div className="ex-monitor-bezel w-full rounded-[18px] border border-white/[0.14] p-2.5 pb-2">
          {/* Tiny top webcam dot for subtle realism */}
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="text-[9.5px] font-medium tracking-wide text-zinc-400">
              Macro Monitor
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-700" aria-hidden="true" />
            <span className="font-mono text-[9.5px] text-zinc-400 tabular-nums">
              {simState === 'idle' ? 'Standby' : formatElapsed(elapsedSec)}
            </span>
          </div>

          {/* Inner monitor glass viewport */}
          <div className="ex-monitor-screen relative flex h-[320px] w-full items-center justify-center overflow-hidden rounded-[10px]">
            {/* Faint desktop grid inside monitor glass */}
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.06]"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
              aria-hidden="true"
            />

            {!docked ? (
              <div className="relative z-10 flex flex-col items-center gap-3 px-6 text-center">
                <ExternalLink className="h-8 w-8 text-zinc-500" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-[13px] font-semibold text-zinc-100">
                    {displayTitle} is popped out
                  </p>
                  <p className="max-w-[300px] text-[11px] leading-relaxed text-zinc-400">
                    The macro window is floating on its own outside ExpieTask right now.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDocked(true)}
                  className="ex-accent-btn flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[11.5px] font-semibold"
                >
                  <MonitorUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Dock back inside monitor
                </button>
              </div>
            ) : simState === 'idle' ? (
              <div className="relative z-10 flex flex-col items-center gap-3 px-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.1] bg-white/[0.04]">
                  <Monitor className="h-6 w-6 text-[var(--ex-accent)]" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-[13.5px] font-semibold text-white">{displayTitle}</p>
                  <p className="max-w-[370px] text-[11px] leading-relaxed text-zinc-400">
                    {statusNote || 'Press Launch below to run this macro right inside this monitor.'}{' '}
                    In the Windows app, the real macro window docks locally inside this screen so it never floats over ExpieTask.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleActionClick('run', 'Start')}
                  className="ex-accent-btn flex h-9 items-center gap-1.5 rounded-xl px-4 text-[12px] font-semibold"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Launch inside monitor
                </button>
              </div>
            ) : (
              /* Simulated docked local window frame inside the monitor glass (no scraped settings clutter!) */
              <div
                className={`relative z-10 flex flex-col overflow-hidden bg-[#14171f]/95 shadow-2xl transition-all duration-200 ${dockedWindowWidthClass}`}
              >
                <div className="flex h-8 shrink-0 items-center justify-between border-b border-white/[0.1] bg-[#1b202b] px-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Monitor className="h-3.5 w-3.5 shrink-0 text-[var(--ex-accent)]" aria-hidden="true" />
                    <span className="truncate text-[11px] font-semibold text-zinc-100">
                      {displayTitle}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-zinc-400">
                    <span className="whitespace-nowrap">
                      {simState === 'running' ? 'Docked live' : 'Paused'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDocked(false)}
                      title="Pop window out of monitor"
                      aria-label="Pop window out of monitor"
                      className="rounded px-1.5 py-0.5 text-[10px] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      Pop out
                    </button>
                  </div>
                </div>

                <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-4 text-center">
                  <div className="space-y-1">
                    <p className="text-[12.5px] font-semibold text-white">
                      {simState === 'running'
                        ? 'Your macro window sits locked right here'
                        : 'Macro paused'}
                    </p>
                    <p className="max-w-[390px] text-[11px] leading-relaxed text-zinc-400">
                      In the Windows desktop app, ExpieTask embeds the actual running AutoHotkey
                      window inside this monitor frame locally—so its own buttons, tabs, and
                      settings stay tucked neatly inside and never float on top of your app.
                    </p>
                  </div>
                  {parsed.hotkeys.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                      {parsed.hotkeys.slice(0, 6).map((hk, i) => (
                        <span
                          key={`${hk.key}-${i}`}
                          className="rounded-md border border-white/[0.1] bg-black/35 px-2 py-0.5 font-mono text-[10px] text-zinc-300"
                        >
                          <span style={{color: 'var(--ex-accent)'}}>{hk.key}</span>
                          {hk.action ? ` · ${hk.action}` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Monitor bottom chin with power LED and screen fit switches */}
          <div className="mt-2 flex items-center justify-between gap-2 px-1.5">
            <div className="flex items-center gap-1">
              {(['fit', 'fill', 'native'] as MonitorFit[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setMonitorFit(mode)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors ${
                    monitorFit === mode
                      ? 'bg-white/[0.14] text-white'
                      : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {mode === 'fit' ? 'Fit' : mode === 'fill' ? 'Fill' : '1:1'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full transition-colors ${ledColor}`} aria-hidden="true" />
              <span className="text-[10px] font-medium text-zinc-400">
                {simState === 'running' ? 'On' : simState === 'paused' ? 'Paused' : 'Off'}
              </span>
            </div>
          </div>
        </div>

        {/* Sculpted monitor stand neck & base */}
        <div className="ex-monitor-neck h-5 w-16 rounded-b-sm" aria-hidden="true" />
        <div className="ex-monitor-base h-2.5 w-44 rounded-full" aria-hidden="true" />
      </div>

      {/* Simple macro transport buttons directly under the monitor */}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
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
              onClick={() => handleActionClick(act.id, act.label)}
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

      {/* Collapsible Details Drawer (Code / Hotkeys / Inspect tucked out of sight) */}
      {detailsOpen && (
        <div className="space-y-2.5 border-t border-white/[0.08] pt-3">
          <div className="ex-seg-track grid grid-cols-3 gap-0.5 rounded-xl p-1 text-[11px]">
            {(
              [
                {id: 'code', label: 'Script code'},
                {id: 'hotkeys', label: `Hotkeys · ${parsed.hotkeys.length}`},
                {id: 'inspect', label: 'Check script'},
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
                  stopTimer();
                  setSimState('idle');
                  setElapsedSec(0);
                  onPatch({ahkScript: generateAhkScript(config)});
                  onScriptNameChange?.('generated.ahk');
                  setStatusNote('Made a script from your Clicker / Keys setup.');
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
              <div className="flex items-center justify-between gap-2 text-[10.5px] text-zinc-400">
                <span>
                  Buttons: {parsed.actions.length} · Hotkeys: {parsed.hotkeys.length}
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
        </div>
      )}
    </div>
  );
}
