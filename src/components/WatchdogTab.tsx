import {Eye, EyeOff, Send, Trash2} from 'lucide-react';
import {useMemo, useState} from 'react';
import {WatchdogConfig} from '../types/spammer';
import {validateDiscordWebhookUrl} from '../utils/discordWebhook';

export type WatchdogLogLevel = 'info' | 'warn' | 'error' | 'ok';

export interface WatchdogLogEntry {
  id: number;
  time: string;
  level: WatchdogLogLevel;
  text: string;
}

interface WatchdogTabProps {
  watchdog: WatchdogConfig;
  logs: WatchdogLogEntry[];
  onChange: (patch: Partial<WatchdogConfig>) => void;
  onTestPing: () => Promise<{ok: boolean; message: string}>;
  onClearLogs: () => void;
}

const HEARTBEAT_OPTIONS: Array<{value: WatchdogConfig['heartbeatMins']; label: string}> = [
  {value: 0, label: 'Off'},
  {value: 30, label: '30m'},
  {value: 60, label: '60m'},
  {value: 120, label: '120m'},
];

export function WatchdogTab({
  watchdog,
  logs,
  onChange,
  onTestPing,
  onClearLogs,
}: WatchdogTabProps) {
  const [showWebhook, setShowWebhook] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ok: boolean; message: string} | null>(null);

  const webhookValidation = useMemo(
    () => validateDiscordWebhookUrl(watchdog.webhookUrl),
    [watchdog.webhookUrl]
  );

  const hasUrlInput = watchdog.webhookUrl.trim().length > 0;

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await onTestPing();
      setTestResult(res);
    } finally {
      setTesting(false);
    }
  };

  const clampInt = (raw: string, fallback: number, min: number, max: number) => {
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };

  return (
    <div className="space-y-3 text-[11px]">
      {/* Enable row */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-2.5">
        <div className="min-w-0">
          <div className="font-medium text-zinc-100">AFK crash watchdog</div>
          <div className="text-[10.5px] text-zinc-500">
            Detects unexpected exits, error dialogs, and frozen windows while you&apos;re away.
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={watchdog.enabled}
          onClick={() => onChange({enabled: !watchdog.enabled})}
          className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors ${
            watchdog.enabled
              ? 'border-[var(--ex-accent)] bg-[var(--ex-accent)]'
              : 'border-white/[0.12] bg-zinc-800'
          }`}
        >
          <span
            className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-zinc-950 transition-transform ${
              watchdog.enabled ? 'left-[18px]' : 'left-0.5 bg-zinc-300'
            }`}
          />
        </button>
      </div>

      {/* Recovery rules */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          <label className="flex cursor-pointer items-center gap-2 text-zinc-200">
            <input
              type="checkbox"
              checked={watchdog.autoRestartOnCrash}
              onChange={(e) => onChange({autoRestartOnCrash: e.target.checked})}
              className="h-3.5 w-3.5 accent-[var(--ex-accent)]"
            />
            Auto-restart on crash or exit
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-zinc-200">
            <input
              type="checkbox"
              checked={watchdog.autoRestartOnFreeze}
              onChange={(e) => onChange({autoRestartOnFreeze: e.target.checked})}
              className="h-3.5 w-3.5 accent-[var(--ex-accent)]"
            />
            Auto-restart when frozen
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <label className="space-y-1">
            <span className="text-[10px] text-zinc-500">Freeze timeout (s)</span>
            <input
              type="number"
              min={5}
              max={300}
              value={watchdog.freezeTimeoutSec}
              onChange={(e) =>
                onChange({freezeTimeoutSec: clampInt(e.target.value, watchdog.freezeTimeoutSec, 5, 300)})
              }
              className="ex-field h-8 w-full rounded-lg px-2.5 font-mono text-[11px] text-zinc-100 tabular-nums outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-zinc-500">Cooldown (s)</span>
            <input
              type="number"
              min={1}
              max={120}
              value={watchdog.cooldownSec}
              onChange={(e) =>
                onChange({cooldownSec: clampInt(e.target.value, watchdog.cooldownSec, 1, 120)})
              }
              className="ex-field h-8 w-full rounded-lg px-2.5 font-mono text-[11px] text-zinc-100 tabular-nums outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-zinc-500">Max restarts (0 = ∞)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={watchdog.maxRestarts}
              onChange={(e) =>
                onChange({maxRestarts: clampInt(e.target.value, watchdog.maxRestarts, 0, 100)})
              }
              className="ex-field h-8 w-full rounded-lg px-2.5 font-mono text-[11px] text-zinc-100 tabular-nums outline-none"
            />
          </label>
        </div>
      </div>

      {/* Discord webhook */}
      <div className="space-y-1.5 border-t border-white/[0.06] pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-zinc-200">Discord webhook URL</span>
          <span className="text-[10px] text-zinc-500">Stored locally only</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <input
              type={showWebhook ? 'text' : 'password'}
              value={watchdog.webhookUrl}
              onChange={(e) => {
                setTestResult(null);
                onChange({webhookUrl: e.target.value});
              }}
              placeholder="https://discord.com/api/webhooks/..."
              spellCheck={false}
              autoComplete="off"
              className="ex-field h-8 w-full rounded-lg pl-2.5 pr-8 font-mono text-[10.5px] text-zinc-100 outline-none placeholder:text-zinc-600"
            />
            <button
              type="button"
              onClick={() => setShowWebhook((v) => !v)}
              aria-label={showWebhook ? 'Hide webhook URL' : 'Show webhook URL'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 hover:text-zinc-200"
            >
              {showWebhook ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
          <button
            type="button"
            disabled={testing || !webhookValidation.ok}
            onClick={() => void handleTest()}
            className="ex-btn-ghost flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[10.5px] font-medium text-zinc-200 whitespace-nowrap disabled:opacity-40"
          >
            <Send className="h-3 w-3 text-[var(--ex-accent)]" aria-hidden="true" />
            {testing ? 'Sending…' : 'Send test ping'}
          </button>
        </div>

        {(hasUrlInput || testResult) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            {hasUrlInput && (
              <span className={webhookValidation.ok ? 'text-emerald-400' : 'text-amber-300'}>
                {webhookValidation.ok ? 'Valid Discord webhook' : webhookValidation.reason}
              </span>
            )}
            {testResult && (
              <span className={testResult.ok ? 'text-emerald-400' : 'text-rose-400'}>
                {testResult.message}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Alert toggles & heartbeat */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-2.5">
        <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[10.5px] text-zinc-300">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={watchdog.alertOnCrash}
              onChange={(e) => onChange({alertOnCrash: e.target.checked})}
              className="h-3 w-3 accent-[var(--ex-accent)]"
            />
            Crash / error
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={watchdog.alertOnRestart}
              onChange={(e) => onChange({alertOnRestart: e.target.checked})}
              className="h-3 w-3 accent-[var(--ex-accent)]"
            />
            Restart
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={watchdog.alertOnMaxRestarts}
              onChange={(e) => onChange({alertOnMaxRestarts: e.target.checked})}
              className="h-3 w-3 accent-[var(--ex-accent)]"
            />
            Max restarts
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={watchdog.alertOnManual}
              onChange={(e) => onChange({alertOnManual: e.target.checked})}
              className="h-3 w-3 accent-[var(--ex-accent)]"
            />
            Start / stop
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-zinc-500">Heartbeat</span>
          <div className="ex-seg-track flex items-center gap-0.5 rounded-lg p-0.5">
            {HEARTBEAT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange({heartbeatMins: opt.value})}
                className={`h-6 rounded-md px-2 text-[10px] font-medium tabular-nums transition-colors ${
                  watchdog.heartbeatMins === opt.value
                    ? 'ex-seg-active'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Session activity log */}
      <div className="space-y-1.5 border-t border-white/[0.06] pt-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-zinc-500">
            Activity log ({logs.length}/20)
          </span>
          <button
            type="button"
            onClick={onClearLogs}
            disabled={logs.length === 0}
            className="flex items-center gap-1 text-[10px] text-zinc-500 hover:text-zinc-200 disabled:opacity-40"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Clear
          </button>
        </div>
        <div className="ex-scroll h-24 overflow-y-auto rounded-lg border border-white/[0.07] bg-black/35 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed">
          {logs.length === 0 ? (
            <div className="text-zinc-600">No watchdog events in this session yet.</div>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className={
                  entry.level === 'error'
                    ? 'text-rose-400'
                    : entry.level === 'warn'
                      ? 'text-amber-300'
                      : entry.level === 'ok'
                        ? 'text-emerald-400'
                        : 'text-zinc-400'
                }
              >
                <span className="text-zinc-600 tabular-nums">{entry.time}</span> {entry.text}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
