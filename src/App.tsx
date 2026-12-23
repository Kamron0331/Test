import {ArrowLeft, ChevronDown, Minus, Pin, PinOff, SlidersHorizontal, X} from 'lucide-react';
import {CSSProperties, ReactNode, useEffect, useMemo, useRef, useState} from 'react';
import {AhkPanel, NativeMonitorFrame} from './components/AhkPanel';
import {CustomizeStudio} from './components/CustomizeStudio';
import {KeyCaptureControl} from './components/KeyCaptureControl';
import {LiveTesterPanel} from './components/LiveTesterPanel';
import {ProfileMenu} from './components/ProfileMenu';
import {findPresetByVk, formatVkHex, mapKeyboardEventToVk, parseVkInput} from './data/keys';
import {
  addProfile,
  deleteProfile,
  duplicateProfile,
  importProfileFromCode,
  loadProfileStore,
  renameProfile,
  saveProfileStore,
} from './data/profiles';
import {
  closeNativeWindow,
  isDesktopApp,
  minimizeNativeWindow,
  resizeNativeWindow,
  setNativeAlwaysOnTop,
  startNativeDrag,
  syncNativeHotkeys,
} from './desktop/bridge';
import {
  ClickType,
  ClickerSectionId,
  CustomStyleConfig,
  DEFAULT_CUSTOM_STYLE,
  DEFAULT_UI_LAYOUT,
  InputMethod,
  KeySectionId,
  ModifierFlags,
  MouseButton,
  ProfileStore,
  SpammerConfig,
  TabId,
  TriggerMode,
  UiLayoutConfig,
  resolveActiveFont,
  totalIntervalMs,
} from './types/spammer';
import {resolveThemeTokens} from './utils/colorMath';

const BASIC_CLICKER_SECTIONS: ClickerSectionId[] = ['interval', 'mouse'];

export default function App() {
  const [store, setStore] = useState<ProfileStore>(loadProfileStore);
  const [tab, setTab] = useState<TabId>('clicker');
  const [studioOpen, setStudioOpen] = useState(false);
  const [ahkOpen, setAhkOpen] = useState(false);
  const [ahkExpanded, setAhkExpanded] = useState(false);
  const [ahkNativeFrame, setAhkNativeFrame] = useState<NativeMonitorFrame | null>(null);
  const [ahkScriptName, setAhkScriptName] = useState('');
  const [bgFailed, setBgFailed] = useState(false);
  const [storageNote, setStorageNote] = useState('');
  const [advancedClicker, setAdvancedClicker] = useState(false);
  const [advancedKeys, setAdvancedKeys] = useState(false);
  const [hexDraft, setHexDraft] = useState('');
  const [hexErr, setHexErr] = useState(false);
  const [eggQuip, setEggQuip] = useState('');
  const [eggMode, setEggMode] = useState(false);
  const titleTapRef = useRef({count: 0, lastAt: 0, quipIdx: 0});
  const eggTimerRef = useRef<number | null>(null);
  const inDesktop = isDesktopApp();

  const activeProfile = store.profiles.find((p) => p.id === store.activeId) || store.profiles[0];
  const config = activeProfile.config;
  const layout = config.uiLayout;

  useEffect(() => {
    setHexDraft(formatVkHex(config.vkCode));
    setHexErr(false);
  }, [config.vkCode]);

  const patch = (p: Partial<SpammerConfig>) =>
    setStore((prev) => ({
      ...prev,
      profiles: prev.profiles.map((prof) =>
        prof.id === prev.activeId
          ? {...prof, updatedAt: Date.now(), config: {...prof.config, ...p}}
          : prof
      ),
    }));

  const patchLayout = (lp: Partial<UiLayoutConfig>) =>
    setStore((prev) => ({
      ...prev,
      profiles: prev.profiles.map((prof) =>
        prof.id === prev.activeId
          ? {
              ...prof,
              updatedAt: Date.now(),
              config: {
                ...prof.config,
                uiLayout: {...prof.config.uiLayout, ...lp},
              },
            }
          : prof
      ),
    }));

  const patchCustomStyle = (cp: Partial<CustomStyleConfig>) =>
    setStore((prev) => ({
      ...prev,
      profiles: prev.profiles.map((prof) =>
        prof.id === prev.activeId
          ? {
              ...prof,
              updatedAt: Date.now(),
              config: {
                ...prof.config,
                uiLayout: {
                  ...prof.config.uiLayout,
                  customStyle: {...prof.config.uiLayout.customStyle, ...cp},
                },
              },
            }
          : prof
      ),
    }));

  const resetAll = () => {
    setStore((prev) => ({
      ...prev,
      profiles: prev.profiles.map((prof) =>
        prof.id === prev.activeId
          ? {
              ...prof,
              updatedAt: Date.now(),
              config: {
                ...prof.config,
                bgMode: 'color',
                bgColor: '#161213',
                bgImageDataUrl: '',
                bgFit: 'cover',
                bgPosition: 'center',
                bgBlurPx: 0,
                scrimOpacity: 0.42,
                fontId: 'dm',
                fontWeight: '400',
                customFontName: '',
                customFontDataUrl: '',
                uiLayout: {
                  ...DEFAULT_UI_LAYOUT,
                  tabOrder: DEFAULT_UI_LAYOUT.tabOrder.slice(),
                  hiddenTabs: [],
                  tabLabels: {...DEFAULT_UI_LAYOUT.tabLabels},
                  clickerOrder: DEFAULT_UI_LAYOUT.clickerOrder.slice(),
                  keyOrder: DEFAULT_UI_LAYOUT.keyOrder.slice(),
                  hiddenSections: [],
                  customStyle: {
                    ...DEFAULT_CUSTOM_STYLE,
                    colors: {},
                    colorAlpha: {},
                    recentColors: DEFAULT_CUSTOM_STYLE.recentColors.slice(),
                  },
                },
              },
            }
          : prof
      ),
    }));
  };

  const resetLook = () => {
    setStore((prev) => ({
      ...prev,
      profiles: prev.profiles.map((prof) =>
        prof.id === prev.activeId
          ? {
              ...prof,
              updatedAt: Date.now(),
              config: {
                ...prof.config,
                bgMode: 'color',
                bgColor: '#161213',
                bgImageDataUrl: '',
                bgFit: 'cover',
                bgPosition: 'center',
                bgBlurPx: 0,
                scrimOpacity: 0.42,
                fontId: 'dm',
                fontWeight: '400',
                uiLayout: {
                  ...prof.config.uiLayout,
                  widthPx: DEFAULT_UI_LAYOUT.widthPx,
                  radiusPx: DEFAULT_UI_LAYOUT.radiusPx,
                  density: DEFAULT_UI_LAYOUT.density,
                  boxStyle: DEFAULT_UI_LAYOUT.boxStyle,
                  fontScale: DEFAULT_UI_LAYOUT.fontScale,
                  accentColor: DEFAULT_UI_LAYOUT.accentColor,
                  surfaceColor: DEFAULT_UI_LAYOUT.surfaceColor,
                  borderColor: DEFAULT_UI_LAYOUT.borderColor,
                  textColor: DEFAULT_UI_LAYOUT.textColor,
                  customStyle: {
                    ...prof.config.uiLayout.customStyle,
                    colors: {},
                    colorAlpha: {},
                  },
                },
              },
            }
          : prof
      ),
    }));
  };

  const toggleMod = (m: keyof ModifierFlags) =>
    setStore((prev) => ({
      ...prev,
      profiles: prev.profiles.map((prof) =>
        prof.id === prev.activeId
          ? {
              ...prof,
              updatedAt: Date.now(),
              config: {
                ...prof.config,
                modifiers: {...prof.config.modifiers, [m]: !prof.config.modifiers[m]},
              },
            }
          : prof
      ),
    }));

  const visibleTabs = useMemo(
    () => layout.tabOrder.filter((t) => !layout.hiddenTabs.includes(t)),
    [layout.tabOrder, layout.hiddenTabs]
  );

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.includes(tab)) {
      setTab(visibleTabs[0]);
    }
  }, [visibleTabs, tab]);

  // Quick keyboard toggle for Customize Studio
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ahkOpen || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (mapKeyboardEventToVk(e).vk === layout.editHotkeyVk) {
        e.preventDefault();
        setStudioOpen((m) => !m);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ahkOpen, layout.editHotkeyVk]);

  // Hidden Konami code easter egg (toggles subtle cool-blue stealth accent)
  useEffect(() => {
    const seq = [
      'ArrowUp',
      'ArrowUp',
      'ArrowDown',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'ArrowLeft',
      'ArrowRight',
      'b',
      'a',
    ];
    let idx = 0;
    const showQuip = (msg: string) => {
      setEggQuip(msg);
      if (eggTimerRef.current !== null) window.clearTimeout(eggTimerRef.current);
      eggTimerRef.current = window.setTimeout(() => {
        eggTimerRef.current = null;
        setEggQuip('');
      }, 2800);
    };
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const expected = seq[idx];
      const match =
        expected.length === 1 ? e.key.toLowerCase() === expected : e.key === expected;
      if (match) {
        idx += 1;
        if (idx === seq.length) {
          idx = 0;
          setEggMode((m) => {
            const next = !m;
            showQuip(next ? 'stealth mode on' : 'back to normal');
            return next;
          });
        }
      } else {
        idx = e.key === seq[0] ? 1 : 0;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (eggTimerRef.current !== null) window.clearTimeout(eggTimerRef.current);
    };
  }, []);

  const handleTitleTap = () => {
    const now = performance.now();
    const state = titleTapRef.current;
    state.count = now - state.lastAt < 900 ? state.count + 1 : 1;
    state.lastAt = now;
    if (state.count >= 7) {
      state.count = 0;
      const quips = [
        'still not vibecoded',
        'certified smooth',
        'hydration check',
        'zero neon slop',
        'touch grass soon',
      ];
      const msg = quips[state.quipIdx % quips.length];
      state.quipIdx += 1;
      setEggQuip(msg);
      if (eggTimerRef.current !== null) window.clearTimeout(eggTimerRef.current);
      eggTimerRef.current = window.setTimeout(() => {
        eggTimerRef.current = null;
        setEggQuip('');
      }, 2800);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      const res = saveProfileStore(store);
      if (res.trimmedAssets) {
        setStorageNote('Browser storage full — large images/fonts cleared while all settings stayed saved.');
      } else if (res.ok) {
        setStorageNote((prev) => (prev ? '' : prev));
      }
    }, 300);
    const flush = () => {
      window.clearTimeout(id);
      saveProfileStore(store);
    };
    window.addEventListener('beforeunload', flush);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('beforeunload', flush);
    };
  }, [store]);

  // Apply selected font (including uploaded .ttf/.otf/.woff2 font file)
  useEffect(() => {
    let styleEl = document.getElementById('ks-custom-font') as HTMLStyleElement | null;
    if (config.fontId === 'custom' && config.customFontName && config.customFontDataUrl) {
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'ks-custom-font';
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = `@font-face { font-family: '${config.customFontName}'; src: url('${config.customFontDataUrl}'); font-display: swap; }`;
    } else if (styleEl) {
      styleEl.textContent = '';
    }
    document.documentElement.style.setProperty('--app-font', resolveActiveFont(config).cssFamily);
  }, [config.fontId, config.customFontName, config.customFontDataUrl]);

  // Toggle Pin strictly between always-on-top overlay and normal tab-out mode
  const togglePin = () => {
    const next = !config.alwaysOnTop;
    patch({alwaysOnTop: next});
    void setNativeAlwaysOnTop(next);
  };

  useEffect(() => {
    if (!inDesktop) return;
    document.documentElement.dataset.desktop = 'true';
    void setNativeAlwaysOnTop(config.alwaysOnTop);
    return () => {
      delete document.documentElement.dataset.desktop;
    };
  }, [inDesktop, config.alwaysOnTop]);

  useEffect(() => {
    if (!inDesktop) return;
    void syncNativeHotkeys(config, ahkOpen || studioOpen);
  }, [inDesktop, config.hotkeyVk, config.killVk, config.triggerMode, ahkOpen, studioOpen]);

  useEffect(() => {
    if (!inDesktop) return;
    if (studioOpen) {
      void resizeNativeWindow(960, 668);
    } else if (ahkOpen && ahkNativeFrame) {
      const availW = window.screen?.availWidth || 1280;
      const availH = window.screen?.availHeight || 720;
      const targetW = Math.min(availW - 24, Math.max(460, ahkNativeFrame.width + 32));
      const targetH = Math.min(
        availH - 40,
        Math.max(420, ahkNativeFrame.height + 168 + (ahkNativeFrame.detailsOpen ? 168 : 0))
      );
      void resizeNativeWindow(targetW, targetH);
    } else if (ahkOpen && ahkExpanded) {
      void resizeNativeWindow(720, 496);
    } else {
      void resizeNativeWindow(Math.max(360, layout.widthPx), 498);
    }
  }, [inDesktop, studioOpen, ahkOpen, ahkExpanded, ahkNativeFrame, layout.widthPx]);

  const commitAdvancedHex = () => {
    const parsed = parseVkInput(hexDraft);
    if (parsed === null) {
      setHexErr(true);
      return;
    }
    const p = findPresetByVk(parsed);
    patch({
      vkCode: parsed,
      keyLabel: p ? p.label : `VK ${formatVkHex(parsed)}`,
      keyCode: p ? p.label : formatVkHex(parsed),
    });
    setHexErr(false);
  };

  const bgSrc = config.bgMode === 'image' && config.bgImageDataUrl ? config.bgImageDataUrl : '';

  useEffect(() => {
    setBgFailed(false);
  }, [bgSrc]);

  const totalMs = totalIntervalMs(config);
  const gapClass = layout.density === 'compact' ? 'space-y-2' : layout.density === 'roomy' ? 'space-y-4' : 'space-y-3';

  const bgObjectPos =
    config.bgPosition === 'top'
      ? 'object-top'
      : config.bgPosition === 'bottom'
        ? 'object-bottom'
        : config.bgPosition === 'left'
          ? 'object-left'
          : config.bgPosition === 'right'
            ? 'object-right'
            : 'object-center';
  const bgObjectFit =
    config.bgFit === 'contain' ? 'object-contain' : config.bgFit === 'fill' ? 'object-fill' : 'object-cover';

  const tokens = useMemo(() => resolveThemeTokens(config), [config]);
  const isLightTheme = tokens.isLight;

  const shellStyle = {
    ...tokens.cssVars,
    backgroundColor: tokens.effectiveColors.shellBg,
    maxWidth: studioOpen
      ? '960px'
      : ahkOpen && ahkNativeFrame
        ? `${Math.min((typeof window !== 'undefined' ? window.screen?.availWidth || 1280 : 1280) - 32, Math.max(460, ahkNativeFrame.width + 32))}px`
        : ahkOpen && ahkExpanded
          ? '720px'
          : `${layout.widthPx}px`,
    fontSize: `${Math.round(13 * layout.fontScale)}px`,
    fontWeight: Number(config.fontWeight || '400'),
  } as CSSProperties;

  const clickerSections: Record<ClickerSectionId, ReactNode> = {
    interval: (
      <div className="grid grid-cols-4 gap-2">
        {(
          [
            {k: 'hours', l: 'Hours'},
            {k: 'mins', l: 'Mins'},
            {k: 'secs', l: 'Secs'},
            {k: 'ms', l: 'ms'},
          ] as const
        ).map((f) => (
          <label key={f.k} className="space-y-1">
            <span className="block text-[10.5px] font-medium" style={{color: 'var(--ex-muted)'}}>
              {f.l}
            </span>
            <input
              type="number"
              min={0}
              value={config[f.k]}
              onChange={(e) => patch({[f.k]: Math.max(0, Number(e.target.value) || 0)})}
              className="no-spin ex-field h-9 w-full rounded-xl px-2.5 font-mono text-xs outline-none tabular-nums"
              style={{color: 'var(--ex-mono-text)'}}
            />
          </label>
        ))}
      </div>
    ),
    mouse: (
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="block text-[10.5px] font-medium" style={{color: 'var(--ex-muted)'}}>
            Button
          </span>
          <select
            value={config.mouseButton}
            onChange={(e) => patch({mouseButton: e.target.value as MouseButton})}
            className="ex-field ex-select h-9 w-full rounded-xl px-3 text-xs outline-none"
          >
            <option value="left" className="bg-zinc-900">Left</option>
            <option value="right" className="bg-zinc-900">Right</option>
            <option value="middle" className="bg-zinc-900">Middle</option>
            <option value="x1" className="bg-zinc-900">Side X1</option>
            <option value="x2" className="bg-zinc-900">Side X2</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[10.5px] font-medium" style={{color: 'var(--ex-muted)'}}>
            Click type
          </span>
          <select
            value={config.clickType}
            onChange={(e) => patch({clickType: Number(e.target.value) as ClickType})}
            className="ex-field ex-select h-9 w-full rounded-xl px-3 text-xs outline-none"
          >
            <option value={1} className="bg-zinc-900">Single</option>
            <option value={2} className="bg-zinc-900">Double</option>
            <option value={3} className="bg-zinc-900">Triple</option>
          </select>
        </label>
      </div>
    ),
    repeat: (
      <div className="flex items-center gap-2 pt-0.5">
        <div className="ex-seg-track grid flex-1 grid-cols-2 gap-0.5 rounded-xl p-1">
          <button
            type="button"
            onClick={() => patch({repeatMode: 'infinite'})}
            className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
              config.repeatMode === 'infinite' ? 'ex-seg-active' : 'ex-muted-btn'
            }`}
          >
            Until stopped
          </button>
          <button
            type="button"
            onClick={() => patch({repeatMode: 'count'})}
            className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
              config.repeatMode === 'count' ? 'ex-seg-active' : 'ex-muted-btn'
            }`}
          >
            Repeat
          </button>
        </div>
        <input
          type="number"
          min={1}
          disabled={config.repeatMode === 'infinite'}
          value={config.repeatCount}
          onChange={(e) => patch({repeatCount: Math.max(1, Math.round(Number(e.target.value) || 1))})}
          aria-label="Repeat count"
          className="no-spin ex-field h-9 w-20 rounded-xl px-3 text-right font-mono text-xs outline-none tabular-nums disabled:opacity-35"
          style={{color: 'var(--ex-mono-text)'}}
        />
      </div>
    ),
    cursor: (
      <div className="space-y-2 pt-0.5">
        <div className="ex-seg-track grid grid-cols-2 gap-0.5 rounded-xl p-1">
          <button
            type="button"
            onClick={() => patch({cursorMode: 'current'})}
            className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
              config.cursorMode === 'current' ? 'ex-seg-active' : 'ex-muted-btn'
            }`}
          >
            Current cursor
          </button>
          <button
            type="button"
            onClick={() => patch({cursorMode: 'fixed'})}
            className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
              config.cursorMode === 'fixed' ? 'ex-seg-active' : 'ex-muted-btn'
            }`}
          >
            Fixed X / Y
          </button>
        </div>

        {config.cursorMode === 'fixed' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="ex-field flex h-9 items-center gap-2 rounded-xl px-3">
              <span className="text-[11px] font-medium" style={{color: 'var(--ex-muted)'}}>X</span>
              <input
                type="number"
                value={config.fixedX}
                onChange={(e) => patch({fixedX: Math.round(Number(e.target.value) || 0)})}
                className="no-spin w-full bg-transparent text-right font-mono text-xs outline-none tabular-nums"
                style={{color: 'var(--ex-mono-text)'}}
              />
            </label>
            <label className="ex-field flex h-9 items-center gap-2 rounded-xl px-3">
              <span className="text-[11px] font-medium" style={{color: 'var(--ex-muted)'}}>Y</span>
              <input
                type="number"
                value={config.fixedY}
                onChange={(e) => patch({fixedY: Math.round(Number(e.target.value) || 0)})}
                className="no-spin w-full bg-transparent text-right font-mono text-xs outline-none tabular-nums"
                style={{color: 'var(--ex-mono-text)'}}
              />
            </label>
          </div>
        )}
      </div>
    ),
    api: (
      <div className="grid grid-cols-2 gap-2">
        <select
          value={config.inputMethod}
          onChange={(e) => patch({inputMethod: e.target.value as InputMethod})}
          aria-label="Input API"
          className="ex-field ex-select h-9 w-full rounded-xl px-3 text-xs outline-none"
        >
          <option value="sendinput" className="bg-zinc-900">SendInput (fast)</option>
          <option value="legacy" className="bg-zinc-900">Legacy API</option>
        </select>
        <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
          <span className="text-[11px] font-medium whitespace-nowrap" style={{color: 'var(--ex-muted)'}}>
            Delay
          </span>
          <input
            type="number"
            min={0}
            value={config.startDelayMs}
            onChange={(e) => patch({startDelayMs: Math.max(0, Number(e.target.value) || 0)})}
            className="no-spin w-full bg-transparent text-right font-mono text-xs outline-none tabular-nums"
            style={{color: 'var(--ex-mono-text)'}}
          />
          <span className="text-[10px] font-medium" style={{color: 'var(--ex-muted)'}}>ms</span>
        </label>
      </div>
    ),
  };

  const keySections: Record<KeySectionId, ReactNode> = {
    mode: (
      <div className="ex-seg-track grid grid-cols-2 gap-0.5 rounded-xl p-1">
        <button
          type="button"
          onClick={() => patch({keyMode: 'single'})}
          className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
            config.keyMode === 'single' ? 'ex-seg-active' : 'ex-muted-btn'
          }`}
        >
          Single key / VK
        </button>
        <button
          type="button"
          onClick={() => patch({keyMode: 'text'})}
          className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
            config.keyMode === 'text' ? 'ex-seg-active' : 'ex-muted-btn'
          }`}
        >
          Unicode text
        </button>
      </div>
    ),
    input:
      config.keyMode === 'single' ? (
        <KeyCaptureControl
          label="Target key"
          vkCode={config.vkCode}
          keyLabel={config.keyLabel}
          showBrowser
          showHex={false}
          onChange={(vk, label, code) => patch({vkCode: vk, keyLabel: label, keyCode: code})}
        />
      ) : (
        <div className="space-y-2">
          <input
            type="text"
            value={config.textPayload}
            onChange={(e) => patch({textPayload: e.target.value})}
            placeholder="Text to spam..."
            className="ex-field h-9 w-full rounded-xl px-3 text-xs outline-none placeholder:text-zinc-500"
          />
          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px]" style={{color: 'var(--ex-text)'}}>
            <input
              type="checkbox"
              checked={config.pressEnterAfterText}
              onChange={(e) => patch({pressEnterAfterText: e.target.checked})}
              className="ex-check"
            />
            Press Enter after each send
          </label>
        </div>
      ),
    modifiers: (
      <div className="grid grid-cols-4 gap-2 pt-0.5">
        {(['ctrl', 'shift', 'alt', 'win'] as (keyof ModifierFlags)[]).map((m) => {
          const activeMod = config.modifiers[m];
          return (
            <button
              key={m}
              type="button"
              aria-pressed={activeMod}
              onClick={() => toggleMod(m)}
              className={`h-8 rounded-lg text-[11px] font-medium capitalize transition-colors ${
                activeMod
                  ? 'border border-[var(--ex-accent)] bg-white/[0.08]'
                  : 'ex-btn-ghost'
              }`}
              style={activeMod ? {color: 'var(--ex-title-text)'} : undefined}
            >
              {m}
            </button>
          );
        })}
      </div>
    ),
    timing: (
      <div className="grid grid-cols-2 gap-2">
        <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
          <span className="text-[11px] font-medium" style={{color: 'var(--ex-muted)'}}>Hold</span>
          <input
            type="number"
            min={0}
            value={config.holdMs}
            onChange={(e) => patch({holdMs: Math.max(0, Number(e.target.value) || 0)})}
            className="no-spin w-full bg-transparent text-right font-mono text-xs outline-none tabular-nums"
            style={{color: 'var(--ex-mono-text)'}}
          />
          <span className="text-[10px] font-medium" style={{color: 'var(--ex-muted)'}}>ms</span>
        </label>
        <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
          <span className="text-[11px] font-medium" style={{color: 'var(--ex-muted)'}}>Interval</span>
          <input
            type="number"
            min={0}
            value={totalMs}
            onChange={(e) => patch({hours: 0, mins: 0, secs: 0, ms: Math.max(0, Number(e.target.value) || 0)})}
            className="no-spin w-full bg-transparent text-right font-mono text-xs outline-none tabular-nums"
            style={{color: 'var(--ex-mono-text)'}}
          />
          <span className="text-[10px] font-medium" style={{color: 'var(--ex-muted)'}}>ms</span>
        </label>
      </div>
    ),
  };

  const tabGridCols = visibleTabs.length <= 1 ? 'grid-cols-1' : 'grid-cols-2';

  const renderClickerContent = () => {
    const visibleBasic = layout.clickerOrder.filter(
      (s) => BASIC_CLICKER_SECTIONS.includes(s) && !layout.hiddenSections.includes(`clicker:${s}`)
    );
    const visibleAdv = layout.clickerOrder.filter(
      (s) => !BASIC_CLICKER_SECTIONS.includes(s) && !layout.hiddenSections.includes(`clicker:${s}`)
    );

    return (
      <div className={gapClass}>
        {visibleBasic.length > 0 && (
          <div className={`ex-block p-3 ${gapClass}`}>
            {visibleBasic.map((secId) => (
              <div key={secId}>{clickerSections[secId]}</div>
            ))}
          </div>
        )}

        {/* Primary trigger row */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div className="space-y-1">
            <span className="block text-[10.5px] font-medium" style={{color: 'var(--ex-muted)'}}>
              Trigger
            </span>
            <select
              value={config.triggerMode}
              onChange={(e) => patch({triggerMode: e.target.value as TriggerMode})}
              aria-label="Trigger mode"
              className="ex-field ex-select h-9 w-full rounded-xl px-2.5 text-xs outline-none"
            >
              <option value="toggle" className="bg-zinc-900">Toggle</option>
              <option value="hold" className="bg-zinc-900">Hold</option>
            </select>
          </div>
          <KeyCaptureControl
            label="Start / Stop"
            vkCode={config.hotkeyVk}
            keyLabel={config.hotkeyLabel}
            onChange={(vk, label) => patch({hotkeyVk: vk, hotkeyLabel: label})}
          />
        </div>

        {/* Collapsible Advanced disclosure */}
        <div className="pt-0.5">
          <button
            type="button"
            onClick={() => setAdvancedClicker((o) => !o)}
            aria-expanded={advancedClicker}
            className="ex-muted-btn flex w-full items-center justify-between rounded-lg px-1 py-1 text-[11px] font-medium transition-colors"
          >
            <span>Advanced</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${advancedClicker ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {advancedClicker && (
            <div className="ex-divider-t mt-2 space-y-2.5 pt-2.5">
              {visibleAdv.map((secId) => (
                <div key={secId}>{clickerSections[secId]}</div>
              ))}
              <KeyCaptureControl
                label="Kill switch"
                vkCode={config.killVk}
                keyLabel={config.killLabel}
                onChange={(vk, label) => patch({killVk: vk, killLabel: label})}
              />
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderKeysContent = () => {
    const showInput = !layout.hiddenSections.includes('keys:input');
    const showMode = !layout.hiddenSections.includes('keys:mode');
    const showMods = !layout.hiddenSections.includes('keys:modifiers');
    const showTiming = !layout.hiddenSections.includes('keys:timing');

    return (
      <div className={gapClass}>
        {(showInput || showTiming) && (
          <div className={`ex-block p-3 ${gapClass}`}>
            {showInput && <div>{keySections.input}</div>}
            {showTiming && (
              <label className="ex-field flex h-9 items-center gap-2 rounded-xl px-3">
                <span className="text-[11px] font-medium" style={{color: 'var(--ex-muted)'}}>
                  Interval
                </span>
                <input
                  type="number"
                  min={0}
                  value={totalMs}
                  onChange={(e) => patch({hours: 0, mins: 0, secs: 0, ms: Math.max(0, Number(e.target.value) || 0)})}
                  className="no-spin w-full bg-transparent text-right font-mono text-xs outline-none tabular-nums"
                  style={{color: 'var(--ex-mono-text)'}}
                />
                <span className="text-[10px] font-medium" style={{color: 'var(--ex-muted)'}}>ms</span>
              </label>
            )}
          </div>
        )}

        {/* Primary trigger row */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div className="space-y-1">
            <span className="block text-[10.5px] font-medium" style={{color: 'var(--ex-muted)'}}>
              Trigger
            </span>
            <select
              value={config.triggerMode}
              onChange={(e) => patch({triggerMode: e.target.value as TriggerMode})}
              aria-label="Trigger mode"
              className="ex-field ex-select h-9 w-full rounded-xl px-2.5 text-xs outline-none"
            >
              <option value="toggle" className="bg-zinc-900">Toggle</option>
              <option value="hold" className="bg-zinc-900">Hold</option>
            </select>
          </div>
          <KeyCaptureControl
            label="Start / Stop"
            vkCode={config.hotkeyVk}
            keyLabel={config.hotkeyLabel}
            onChange={(vk, label) => patch({hotkeyVk: vk, hotkeyLabel: label})}
          />
        </div>

        {/* Collapsible Advanced disclosure */}
        <div className="pt-0.5">
          <button
            type="button"
            onClick={() => setAdvancedKeys((o) => !o)}
            aria-expanded={advancedKeys}
            className="ex-muted-btn flex w-full items-center justify-between rounded-lg px-1 py-1 text-[11px] font-medium transition-colors"
          >
            <span>Advanced</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${advancedKeys ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {advancedKeys && (
            <div className="ex-divider-t mt-2 space-y-2.5 pt-2.5">
              {showMode && <div>{keySections.mode}</div>}

              {config.keyMode === 'single' && (
                <div className="space-y-1">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
                      <span className="text-[11px] font-medium whitespace-nowrap" style={{color: 'var(--ex-muted)'}}>
                        VK Hex
                      </span>
                      <input
                        type="text"
                        value={hexDraft}
                        onChange={(e) => {
                          setHexDraft(e.target.value);
                          setHexErr(false);
                        }}
                        onBlur={commitAdvancedHex}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            commitAdvancedHex();
                            e.currentTarget.blur();
                          }
                        }}
                        aria-label="Raw VK hex"
                        placeholder="0x20"
                        className="w-full bg-transparent text-right font-mono text-xs outline-none tabular-nums"
                        style={{color: 'var(--ex-mono-text)'}}
                      />
                    </label>
                    {showTiming && (
                      <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
                        <span className="text-[11px] font-medium" style={{color: 'var(--ex-muted)'}}>Hold</span>
                        <input
                          type="number"
                          min={0}
                          value={config.holdMs}
                          onChange={(e) => patch({holdMs: Math.max(0, Number(e.target.value) || 0)})}
                          className="no-spin w-full bg-transparent text-right font-mono text-xs outline-none tabular-nums"
                          style={{color: 'var(--ex-mono-text)'}}
                        />
                        <span className="text-[10px] font-medium" style={{color: 'var(--ex-muted)'}}>ms</span>
                      </label>
                    )}
                  </div>
                  {hexErr && <p className="text-[10px] text-rose-300">Use 0x01–0xFE or 1–254.</p>}
                </div>
              )}

              {config.keyMode === 'text' && showTiming && (
                <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
                  <span className="text-[11px] font-medium" style={{color: 'var(--ex-muted)'}}>Hold</span>
                  <input
                    type="number"
                    min={0}
                    value={config.holdMs}
                    onChange={(e) => patch({holdMs: Math.max(0, Number(e.target.value) || 0)})}
                    className="no-spin w-full bg-transparent text-right font-mono text-xs outline-none tabular-nums"
                    style={{color: 'var(--ex-mono-text)'}}
                  />
                  <span className="text-[10px] font-medium" style={{color: 'var(--ex-muted)'}}>ms</span>
                </label>
              )}

              {showMods && <div>{keySections.modifiers}</div>}

              <KeyCaptureControl
                label="Kill switch"
                vkCode={config.killVk}
                keyLabel={config.killLabel}
                onChange={(vk, label) => patch({killVk: vk, killLabel: label})}
              />
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={
        inDesktop
          ? 'flex min-h-screen w-full items-stretch justify-center bg-transparent p-0'
          : 'flex min-h-screen w-full items-center justify-center p-3 transition-colors duration-300'
      }
      style={
        inDesktop
          ? undefined
          : {
              backgroundColor: isLightTheme ? '#ebe7df' : '#0b0b0d',
            }
      }
    >
      <main
        data-theme={isLightTheme ? 'light' : 'dark'}
        data-box={layout.boxStyle || 'crisp'}
        data-egg={eggMode ? 'stealth' : undefined}
        className={`ex-theme-shell relative w-full overflow-hidden ${
          inDesktop ? 'min-h-screen shadow-none' : ''
        }`}
        style={inDesktop ? {...shellStyle, maxWidth: '100%', boxShadow: 'none'} : shellStyle}
      >
        {/* Scoped changeable background inside widget box */}
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
          {bgSrc && !bgFailed && (
            <img
              src={bgSrc}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBgFailed(true)}
              style={config.bgBlurPx > 0 ? {filter: `blur(${config.bgBlurPx}px)`} : undefined}
              className={`h-full w-full ${bgObjectFit} ${bgObjectPos} ${config.bgBlurPx > 0 ? 'scale-105' : ''}`}
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: isLightTheme
                ? `rgba(255, 255, 255, ${config.scrimOpacity})`
                : `rgba(10, 10, 12, ${config.scrimOpacity})`,
            }}
          />
          {layout.customStyle.glowStrength > 0 && (
            <div
              className="absolute inset-x-0 top-0 h-44"
              style={{
                opacity: layout.customStyle.glowStrength,
                background: 'radial-gradient(ellipse 80% 100% at 50% 0%, var(--ex-glow-color) 0%, transparent 72%)',
              }}
            />
          )}
        </div>

        {/* Interactive content */}
        <div className="ex-theme-pad relative z-10">
          {studioOpen ? (
            <CustomizeStudio
              config={config}
              profileName={activeProfile.name}
              onPatch={patch}
              onPatchLayout={patchLayout}
              onPatchCustomStyle={patchCustomStyle}
              onResetLook={resetLook}
              onResetAll={resetAll}
              onClose={() => setStudioOpen(false)}
            />
          ) : (
            <>
              {/* Clean focused utility header — acts as drag bar in frameless desktop window */}
              <header
                data-tauri-drag-region={inDesktop ? true : undefined}
                onMouseDown={
                  inDesktop
                    ? (e) => {
                        if ((e.target as HTMLElement).closest('button, input, select')) return;
                        void startNativeDrag();
                      }
                    : undefined
                }
                className={`flex items-center justify-between gap-2 pb-3.5 ${
                  inDesktop ? 'cursor-grab active:cursor-grabbing select-none' : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {ahkOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        setAhkOpen(false);
                        setAhkExpanded(false);
                      }}
                      title="Return to main view"
                      aria-label="Back to main view"
                      className="ex-btn-ghost flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <h1
                    onClick={handleTitleTap}
                    className="ex-title truncate font-semibold tracking-tight select-none"
                  >
                    {ahkOpen && ahkScriptName ? ahkScriptName.replace(/\.(ahk|txt)$/i, '') : layout.appTitle}
                  </h1>
                  {eggQuip && (
                    <span className="shrink-0 text-[10.5px] font-medium text-zinc-500">
                      · {eggQuip}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!ahkOpen && (
                    <>
                      <ProfileMenu
                        profiles={store.profiles}
                        activeId={activeProfile.id}
                        onSelect={(id) => setStore((prev) => ({...prev, activeId: id}))}
                        onCreate={(name) => setStore((prev) => addProfile(prev, name, config))}
                        onRename={(id, name) => setStore((prev) => renameProfile(prev, id, name))}
                        onDuplicate={(id) => setStore((prev) => duplicateProfile(prev, id))}
                        onDelete={(id) => setStore((prev) => deleteProfile(prev, id))}
                        onImport={(name, importedConfig) =>
                          setStore((prev) => importProfileFromCode(prev, name, importedConfig))
                        }
                      />
                      <button
                        type="button"
                        onClick={() => setStudioOpen(true)}
                        title={`Open Customize Studio (${layout.editHotkeyLabel})`}
                        aria-label="Open Customize Studio"
                        className="ex-btn-ghost flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={togglePin}
                    aria-pressed={config.alwaysOnTop}
                    title={
                      config.alwaysOnTop
                        ? 'Pinned: stays overlaid above other apps. Click to allow tabbing out.'
                        : 'Unpinned: tabs behind other apps normally. Click to keep overlaid.'
                    }
                    className={`flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      config.alwaysOnTop
                        ? 'border border-[var(--ex-accent)] bg-white/[0.08]'
                        : 'ex-btn-ghost'
                    }`}
                    style={config.alwaysOnTop ? {color: 'var(--ex-title-text)'} : undefined}
                  >
                    {config.alwaysOnTop ? <Pin className="h-3 w-3" /> : <PinOff className="h-3 w-3" />}
                    {config.alwaysOnTop ? 'Pinned' : 'Pin'}
                  </button>

                  {inDesktop && (
                    <div className="ml-0.5 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void minimizeNativeWindow()}
                        title="Minimize"
                        aria-label="Minimize window"
                        className="ex-btn-ghost flex h-7 w-7 items-center justify-center rounded-lg"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void closeNativeWindow()}
                        title="Close"
                        aria-label="Close window"
                        className="ex-btn-ghost flex h-7 w-7 items-center justify-center rounded-lg hover:border-rose-400/40 hover:bg-rose-500/20 hover:text-rose-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </header>

              {storageNote && (
                <p className="mb-2.5 text-[10.5px] leading-snug text-amber-200">{storageNote}</p>
              )}

              {ahkOpen ? (
                <AhkPanel
                  config={config}
                  scriptName={ahkScriptName}
                  onScriptNameChange={setAhkScriptName}
                  onPatch={patch}
                  onExpandedChange={setAhkExpanded}
                  onNativeFrameChange={setAhkNativeFrame}
                />
              ) : (
                <>
                  {/* Clean 2-tab utility bar: Autoclicker & Keyspammer */}
                  <nav className={`ex-seg-track mb-3.5 grid gap-0.5 rounded-lg p-1 text-[11px] font-medium ${tabGridCols}`}>
                    {visibleTabs.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setTab(id);
                          if (id === 'clicker') patch({engineMode: 'clicker'});
                          if (id === 'keys') patch({engineMode: 'key'});
                        }}
                        className={`h-7 truncate rounded-md px-1 transition-colors whitespace-nowrap ${
                          tab === id ? 'ex-seg-active' : 'ex-muted-btn'
                        }`}
                      >
                        {layout.tabLabels[id]}
                      </button>
                    ))}
                  </nav>

                  <div className={gapClass}>
                    {tab === 'clicker' && renderClickerContent()}
                    {tab === 'keys' && renderKeysContent()}

                    <LiveTesterPanel
                      config={config}
                      ahkOpen={ahkOpen}
                      onToggleAhk={() => {
                        setStudioOpen(false);
                        setAhkOpen(true);
                      }}
                    />
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
