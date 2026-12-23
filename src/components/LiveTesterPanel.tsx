import {Play, RotateCcw, Square} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {mapKeyboardEventToVk, vkToCharOutput} from '../data/keys';
import {
  isDesktopApp,
  pollNativeEngine,
  startNativeEngine,
  stopNativeEngine,
} from '../desktop/bridge';
import {SpammerConfig, totalIntervalMs} from '../types/spammer';

interface LiveTesterPanelProps {
  config: SpammerConfig;
  ahkOpen?: boolean;
  onToggleAhk?: () => void;
}

export function LiveTesterPanel({config, ahkOpen = false, onToggleAhk}: LiveTesterPanelProps) {
  const inDesktop = isDesktopApp();
  const [active, setActive] = useState(false);
  const [count, setCount] = useState(0);
  const [rate, setRate] = useState(0);
  const [pulse, setPulse] = useState(false);
  const [out, setOut] = useState('');

  const runRef = useRef(false);
  const tRef = useRef<number | null>(null);
  const cRef = useRef(0);
  const sRef = useRef(0);
  const lastNativeCountRef = useRef(0);
  const cfgRef = useRef(config);
  cfgRef.current = config;

  const stop = useCallback(() => {
    runRef.current = false;
    setActive(false);
    setPulse(false);
    if (tRef.current !== null) {
      window.clearTimeout(tRef.current);
      tRef.current = null;
    }
    if (inDesktop) {
      void stopNativeEngine();
    }
  }, [inDesktop]);

  const tick = useCallback(() => {
    if (!runRef.current) return;
    const cfg = cfgRef.current;
    const stepCount = cfg.engineMode === 'clicker' ? cfg.clickType : 1;
    cRef.current += stepCount;
    const elapsed = Math.max(0.05, (performance.now() - sRef.current) / 1000);
    setCount(cRef.current);
    setRate(cRef.current / elapsed);
    setPulse(true);
    window.setTimeout(() => setPulse(false), 45);

    if (cfg.engineMode === 'key') {
      const ch = cfg.keyMode === 'text' ? cfg.textPayload + (cfg.pressEnterAfterText ? '↵' : '') : vkToCharOutput(cfg.vkCode, cfg.keyLabel);
      setOut((p) => (p + ch).slice(-80));
    }

    if (cfg.repeatMode === 'count' && cfg.repeatCount > 0 && cRef.current >= cfg.repeatCount) {
      stop();
      return;
    }
    const iv = totalIntervalMs(cfg);
    tRef.current = window.setTimeout(tick, iv);
  }, [stop]);

  const start = useCallback(() => {
    if (runRef.current) return;
    runRef.current = true;
    cRef.current = 0;
    lastNativeCountRef.current = 0;
    sRef.current = performance.now();
    setCount(0);
    setRate(0);
    setActive(true);
    if (inDesktop) {
      void startNativeEngine(cfgRef.current).then((ok) => {
        if (!ok) {
          runRef.current = false;
          setActive(false);
        }
      });
      return;
    }
    const delay = Math.max(0, cfgRef.current.startDelayMs);
    if (delay > 0) tRef.current = window.setTimeout(tick, delay);
    else tick();
  }, [inDesktop, tick]);

  const toggle = useCallback(() => (runRef.current ? stop() : start()), [start, stop]);

  useEffect(() => {
    if (!inDesktop) return;
    const id = window.setInterval(async () => {
      const st = await pollNativeEngine();
      if (!st) return;

      if (st.actionReq === 1 && !runRef.current) {
        start();
        return;
      }
      if (st.actionReq === 2 && runRef.current) {
        stop();
        return;
      }

      if (st.count !== lastNativeCountRef.current) {
        lastNativeCountRef.current = st.count;
        cRef.current = st.count;
        setCount(st.count);
        const elapsed = Math.max(0.05, (performance.now() - sRef.current) / 1000);
        setRate(st.count / elapsed);
        setPulse(true);
        window.setTimeout(() => setPulse(false), 45);
      }

      if (runRef.current && !st.running && performance.now() - sRef.current > 250) {
        runRef.current = false;
        setActive(false);
        setPulse(false);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [inDesktop, start, stop]);

  useEffect(() => {
    if (inDesktop) return;
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      const m = mapKeyboardEventToVk(e);
      if (m.vk === cfgRef.current.killVk) stop();
      else if (m.vk === cfgRef.current.hotkeyVk && !e.repeat) {
        e.preventDefault();
        if (cfgRef.current.triggerMode === 'hold') start();
        else toggle();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (cfgRef.current.triggerMode === 'hold' && mapKeyboardEventToVk(e).vk === cfgRef.current.hotkeyVk) stop();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [inDesktop, start, stop, toggle]);

  useEffect(() => stop, [stop]);

  return (
    <div className="space-y-2.5 pt-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-[13px] font-semibold whitespace-nowrap ${
            active
              ? 'bg-zinc-100 text-zinc-950 shadow-[0_6px_20px_-8px_rgba(255,255,255,0.45)] transition-all hover:bg-white active:scale-[0.985]'
              : 'ex-accent-btn'
          }`}
        >
          {active ? (
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          )}
          <span>{active ? 'Stop' : inDesktop ? 'Start' : 'Start Test'}</span>
          <kbd className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-tight">
            {config.hotkeyLabel}
          </kbd>
        </button>

        {onToggleAhk && (
          <button
            type="button"
            onClick={onToggleAhk}
            title="Open AHK script runner"
            aria-label="Open AHK script runner"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-[10px] font-semibold tracking-wider ${
              ahkOpen
                ? 'border border-[var(--ex-accent)] bg-white/[0.12] text-white'
                : 'ex-btn-ghost text-zinc-300'
            }`}
          >
            AHK
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            stop();
            setCount(0);
            setRate(0);
            setOut('');
            cRef.current = 0;
            lastNativeCountRef.current = 0;
          }}
          aria-label="Reset counter"
          title="Reset counter"
          className="ex-btn-ghost flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-300"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 px-0.5 text-[11px]">
        <span
          className={`font-medium transition-transform duration-75 ${
            pulse ? 'scale-[1.03]' : active ? 'text-emerald-300' : ''
          }`}
          style={!active && !pulse ? {color: 'var(--ex-muted)'} : pulse ? {color: 'var(--ex-title-text)'} : undefined}
        >
          {active
            ? inDesktop
              ? config.engineMode === 'clicker'
                ? `Clicking ${config.mouseButton} ×${config.clickType} (OS)`
                : 'Spamming keys (OS)'
              : config.engineMode === 'clicker'
                ? `Clicking ${config.mouseButton} ×${config.clickType}`
                : 'Spamming keys'
            : 'Ready'}
        </span>
        <span className="font-mono text-[11px] tabular-nums" style={{color: 'var(--ex-mono-text)'}}>
          {count.toLocaleString()}
          <span className="mx-1.5" style={{color: 'var(--ex-muted)'}}>·</span>
          {rate.toFixed(1)}/s
        </span>
      </div>

      {!inDesktop && config.engineMode === 'key' && out && (
        <div className="ex-field truncate rounded-xl px-3 py-1.5 font-mono text-[10.5px] text-zinc-300">
          {out}
        </div>
      )}
    </div>
  );
}
