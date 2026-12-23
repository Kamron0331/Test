import {ArrowLeft, ChevronDown, Download, Pin, PinOff, SlidersHorizontal} from 'lucide-react';
import {CSSProperties, ReactNode, useEffect, useMemo, useRef, useState} from 'react';
import {AhkPanel} from './components/AhkPanel';
import {EditableSection} from './components/EditableSection';
import {EditModePanel} from './components/EditModePanel';
import {KeyCaptureControl} from './components/KeyCaptureControl';
import {LiveTesterPanel} from './components/LiveTesterPanel';
import {ProfileMenu} from './components/ProfileMenu';
import {ThemePanel} from './components/ThemePanel';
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
  WINDOWS_ONE_LINE_BUILD_CMD,
  generateCSharpSource,
  generateGitHubWorkflowYaml,
  triggerFileDownload,
} from './generators/windowsGenerators';
import {
  ClickType,
  ClickerSectionId,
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
  getContrastInk,
  isLightColor,
  moveArrayItem,
  resolveActiveFont,
  totalIntervalMs,
} from './types/spammer';

const CLICKER_SECTION_LABELS: Record<ClickerSectionId, string> = {
  interval: 'Interval',
  mouse: 'Button & Click',
  repeat: 'Repeat',
  cursor: 'Cursor',
  api: 'Input & Delay',
};

const KEY_SECTION_LABELS: Record<KeySectionId, string> = {
  mode: 'Key / Text mode',
  input: 'Key or Text',
  modifiers: 'Modifiers',
  timing: 'Hold & Interval',
};

const BASIC_CLICKER_SECTIONS: ClickerSectionId[] = ['interval', 'mouse'];

export default function App() {
  const [store, setStore] = useState<ProfileStore>(loadProfileStore);
  const [tab, setTab] = useState<TabId>('clicker');
  const [editMode, setEditMode] = useState(false);
  const [ahkOpen, setAhkOpen] = useState(false);
  const [ahkExpanded, setAhkExpanded] = useState(false);
  const [ahkScriptName, setAhkScriptName] = useState('');
  const [bgFailed, setBgFailed] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [storageNote, setStorageNote] = useState('');
  const [downloadNote, setDownloadNote] = useState('');
  const [advancedClicker, setAdvancedClicker] = useState(false);
  const [advancedKeys, setAdvancedKeys] = useState(false);
  const [hexDraft, setHexDraft] = useState('');
  const [hexErr, setHexErr] = useState(false);
  const downloadMenuRef = useRef<HTMLDivElement | null>(null);
  const noteTimerRef = useRef<number | null>(null);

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

  const resetLayout = () => {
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
                uiLayout: {
                  ...DEFAULT_UI_LAYOUT,
                  tabOrder: DEFAULT_UI_LAYOUT.tabOrder.slice(),
                  hiddenTabs: [],
                  tabLabels: {...DEFAULT_UI_LAYOUT.tabLabels},
                  clickerOrder: DEFAULT_UI_LAYOUT.clickerOrder.slice(),
                  keyOrder: DEFAULT_UI_LAYOUT.keyOrder.slice(),
                  hiddenSections: [],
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

  const toggleSectionHidden = (id: string) => {
    const isHidden = layout.hiddenSections.includes(id);
    patchLayout({
      hiddenSections: isHidden
        ? layout.hiddenSections.filter((s) => s !== id)
        : [...layout.hiddenSections, id],
    });
  };

  const visibleTabs = useMemo(
    () => layout.tabOrder.filter((t) => !layout.hiddenTabs.includes(t)),
    [layout.tabOrder, layout.hiddenTabs]
  );

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.includes(tab)) {
      setTab(visibleTabs[0]);
    }
  }, [visibleTabs, tab]);

  // Quick keyboard toggle for Edit mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ahkOpen || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (mapKeyboardEventToVk(e).vk === layout.editHotkeyVk) {
        e.preventDefault();
        setEditMode((m) => !m);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ahkOpen, layout.editHotkeyVk]);

  useEffect(() => {
    const res = saveProfileStore(store);
    if (res.trimmedAssets) {
      setStorageNote('Browser storage full — large images/fonts cleared while all settings stayed saved.');
    } else if (storageNote && res.ok) {
      setStorageNote('');
    }
  }, [store]);

  useEffect(() => {
    return () => {
      if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    };
  }, []);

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

  useEffect(() => {
    if (!downloadMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target as Node)) {
        setDownloadMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDownloadMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [downloadMenuOpen]);

  const showDownloadNotice = (msg: string) => {
    setDownloadNote(msg);
    if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    noteTimerRef.current = window.setTimeout(() => setDownloadNote(''), 5500);
  };

  const handleDownloadInstallerCs = () => {
    triggerFileDownload('ExpieTaskSetup.cs', generateCSharpSource(config));
    setDownloadMenuOpen(false);
    showDownloadNotice('Saved ExpieTaskSetup.cs with your current tab settings. Use the 1-line command or GitHub workflow to build ExpieTask-Setup.exe.');
  };

  const handleDownloadWorkflow = () => {
    triggerFileDownload('build-windows-exe.yml', generateGitHubWorkflowYaml(), 'text/yaml;charset=utf-8');
    setDownloadMenuOpen(false);
    showDownloadNotice('Downloaded build-windows-exe.yml — place in .github/workflows/ to build ExpieTask-Setup.exe.');
  };

  const handleCopyBuildCommand = async () => {
    try {
      await navigator.clipboard.writeText(WINDOWS_ONE_LINE_BUILD_CMD);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = WINDOWS_ONE_LINE_BUILD_CMD;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setDownloadMenuOpen(false);
    showDownloadNotice('Copied! Download ExpieTaskSetup.cs, open PowerShell in that folder, and paste to create ExpieTask-Setup.exe.');
  };

  // Toggle Pin strictly between always-on-top overlay and normal tab-out mode
  const togglePin = () => {
    patch({alwaysOnTop: !config.alwaysOnTop});
  };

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
  const padPx = layout.density === 'compact' ? 12 : layout.density === 'roomy' ? 20 : 16;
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

  const isLightTheme = isLightColor(layout.surfaceColor);

  const shellStyle = {
    backgroundColor: config.bgColor,
    maxWidth: ahkOpen && ahkExpanded ? '840px' : `${layout.widthPx}px`,
    '--ex-accent': layout.accentColor,
    '--ex-accent-ink': getContrastInk(layout.accentColor),
    '--ex-surface': layout.surfaceColor,
    '--ex-border': config.alwaysOnTop ? layout.accentColor : layout.borderColor,
    '--ex-text': layout.textColor,
    '--ex-radius': `${layout.radiusPx}px`,
    '--ex-pad': `${padPx}px`,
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
            <span className="block text-[10.5px] font-medium text-zinc-400">{f.l}</span>
            <input
              type="number"
              min={0}
              value={config[f.k]}
              onChange={(e) => patch({[f.k]: Math.max(0, Number(e.target.value) || 0)})}
              className="no-spin ex-field h-9 w-full rounded-xl px-2.5 font-mono text-xs text-white outline-none tabular-nums"
            />
          </label>
        ))}
      </div>
    ),
    mouse: (
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="block text-[10.5px] font-medium text-zinc-400">Button</span>
          <select
            value={config.mouseButton}
            onChange={(e) => patch({mouseButton: e.target.value as MouseButton})}
            className="ex-field ex-select h-9 w-full rounded-xl px-3 text-xs text-white outline-none"
          >
            <option value="left" className="bg-zinc-900">Left</option>
            <option value="right" className="bg-zinc-900">Right</option>
            <option value="middle" className="bg-zinc-900">Middle</option>
            <option value="x1" className="bg-zinc-900">Side X1</option>
            <option value="x2" className="bg-zinc-900">Side X2</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[10.5px] font-medium text-zinc-400">Click type</span>
          <select
            value={config.clickType}
            onChange={(e) => patch({clickType: Number(e.target.value) as ClickType})}
            className="ex-field ex-select h-9 w-full rounded-xl px-3 text-xs text-white outline-none"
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
              config.repeatMode === 'infinite' ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Until stopped
          </button>
          <button
            type="button"
            onClick={() => patch({repeatMode: 'count'})}
            className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
              config.repeatMode === 'count' ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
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
          className="no-spin ex-field h-9 w-20 rounded-xl px-3 text-right font-mono text-xs text-white outline-none tabular-nums disabled:opacity-35"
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
              config.cursorMode === 'current' ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Current cursor
          </button>
          <button
            type="button"
            onClick={() => patch({cursorMode: 'fixed'})}
            className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
              config.cursorMode === 'fixed' ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Fixed X / Y
          </button>
        </div>

        {config.cursorMode === 'fixed' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="ex-field flex h-9 items-center gap-2 rounded-xl px-3">
              <span className="text-[11px] font-medium text-zinc-400">X</span>
              <input
                type="number"
                value={config.fixedX}
                onChange={(e) => patch({fixedX: Math.round(Number(e.target.value) || 0)})}
                className="no-spin w-full bg-transparent text-right font-mono text-xs text-white outline-none tabular-nums"
              />
            </label>
            <label className="ex-field flex h-9 items-center gap-2 rounded-xl px-3">
              <span className="text-[11px] font-medium text-zinc-400">Y</span>
              <input
                type="number"
                value={config.fixedY}
                onChange={(e) => patch({fixedY: Math.round(Number(e.target.value) || 0)})}
                className="no-spin w-full bg-transparent text-right font-mono text-xs text-white outline-none tabular-nums"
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
          className="ex-field ex-select h-9 w-full rounded-xl px-3 text-xs text-white outline-none"
        >
          <option value="sendinput" className="bg-zinc-900">SendInput (fast)</option>
          <option value="legacy" className="bg-zinc-900">Legacy API</option>
        </select>
        <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
          <span className="text-[11px] font-medium text-zinc-400 whitespace-nowrap">Delay</span>
          <input
            type="number"
            min={0}
            value={config.startDelayMs}
            onChange={(e) => patch({startDelayMs: Math.max(0, Number(e.target.value) || 0)})}
            className="no-spin w-full bg-transparent text-right font-mono text-xs text-white outline-none tabular-nums"
          />
          <span className="text-[10px] font-medium text-zinc-500">ms</span>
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
            config.keyMode === 'single' ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Single key / VK
        </button>
        <button
          type="button"
          onClick={() => patch({keyMode: 'text'})}
          className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
            config.keyMode === 'text' ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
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
          showHex={editMode}
          onChange={(vk, label, code) => patch({vkCode: vk, keyLabel: label, keyCode: code})}
        />
      ) : (
        <div className="space-y-2">
          <input
            type="text"
            value={config.textPayload}
            onChange={(e) => patch({textPayload: e.target.value})}
            placeholder="Text to spam..."
            className="ex-field h-9 w-full rounded-xl px-3 text-xs text-white outline-none placeholder:text-zinc-500"
          />
          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-zinc-300">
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
              className={`h-8 rounded-xl text-[11px] font-medium capitalize transition-all ${
                activeMod
                  ? 'border border-[var(--ex-accent)] bg-white/[0.1] text-white shadow-[0_0_0_2px_color-mix(in_srgb,var(--ex-accent)_16%,transparent)]'
                  : 'ex-btn-ghost text-zinc-400'
              }`}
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
          <span className="text-[11px] font-medium text-zinc-400">Hold</span>
          <input
            type="number"
            min={0}
            value={config.holdMs}
            onChange={(e) => patch({holdMs: Math.max(0, Number(e.target.value) || 0)})}
            className="no-spin w-full bg-transparent text-right font-mono text-xs text-white outline-none tabular-nums"
          />
          <span className="text-[10px] font-medium text-zinc-500">ms</span>
        </label>
        <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
          <span className="text-[11px] font-medium text-zinc-400">Interval</span>
          <input
            type="number"
            min={0}
            value={totalMs}
            onChange={(e) => patch({hours: 0, mins: 0, secs: 0, ms: Math.max(0, Number(e.target.value) || 0)})}
            className="no-spin w-full bg-transparent text-right font-mono text-xs text-white outline-none tabular-nums"
          />
          <span className="text-[10px] font-medium text-zinc-500">ms</span>
        </label>
      </div>
    ),
  };

  const tabGridCols =
    visibleTabs.length <= 1
      ? 'grid-cols-1'
      : visibleTabs.length === 2
        ? 'grid-cols-2'
        : 'grid-cols-3';

  const renderClickerContent = () => {
    if (editMode) {
      return (
        <div className={gapClass}>
          {layout.clickerOrder.map((secId, idx) => (
            <EditableSection
              key={secId}
              id={`clicker:${secId}`}
              label={CLICKER_SECTION_LABELS[secId]}
              index={idx}
              total={layout.clickerOrder.length}
              editing={true}
              hidden={layout.hiddenSections.includes(`clicker:${secId}`)}
              onMove={(from, to) =>
                patchLayout({clickerOrder: moveArrayItem(layout.clickerOrder, from, to)})
              }
              onToggleHidden={() => toggleSectionHidden(`clicker:${secId}`)}
            >
              {clickerSections[secId]}
            </EditableSection>
          ))}
        </div>
      );
    }

    const visibleBasic = layout.clickerOrder.filter(
      (s) => BASIC_CLICKER_SECTIONS.includes(s) && !layout.hiddenSections.includes(`clicker:${s}`)
    );
    const visibleAdv = layout.clickerOrder.filter(
      (s) => !BASIC_CLICKER_SECTIONS.includes(s) && !layout.hiddenSections.includes(`clicker:${s}`)
    );

    return (
      <div className={gapClass}>
        {visibleBasic.map((secId) => (
          <div key={secId}>{clickerSections[secId]}</div>
        ))}

        {/* Compact primary trigger row */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div className="space-y-1">
            <span className="block text-[10.5px] font-medium text-zinc-400">Trigger</span>
            <select
              value={config.triggerMode}
              onChange={(e) => patch({triggerMode: e.target.value as TriggerMode})}
              aria-label="Trigger mode"
              className="ex-field ex-select h-9 w-full rounded-xl px-2.5 text-xs text-white outline-none"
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
            className="flex w-full items-center justify-between rounded-lg px-1 py-1 text-[11px] font-medium text-zinc-400 transition-colors hover:text-zinc-100"
          >
            <span>Advanced</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${advancedClicker ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {advancedClicker && (
            <div className="mt-2 space-y-2.5 border-t border-white/[0.07] pt-2.5">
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
    if (editMode) {
      return (
        <div className={gapClass}>
          {layout.keyOrder.map((secId, idx) => (
            <EditableSection
              key={secId}
              id={`keys:${secId}`}
              label={KEY_SECTION_LABELS[secId]}
              index={idx}
              total={layout.keyOrder.length}
              editing={true}
              hidden={layout.hiddenSections.includes(`keys:${secId}`)}
              onMove={(from, to) =>
                patchLayout({keyOrder: moveArrayItem(layout.keyOrder, from, to)})
              }
              onToggleHidden={() => toggleSectionHidden(`keys:${secId}`)}
            >
              {keySections[secId]}
            </EditableSection>
          ))}
        </div>
      );
    }

    const showInput = !layout.hiddenSections.includes('keys:input');
    const showMode = !layout.hiddenSections.includes('keys:mode');
    const showMods = !layout.hiddenSections.includes('keys:modifiers');
    const showTiming = !layout.hiddenSections.includes('keys:timing');

    return (
      <div className={gapClass}>
        {showInput && <div>{keySections.input}</div>}

        {/* Clean default interval field */}
        {showTiming && (
          <label className="ex-field flex h-9 items-center gap-2 rounded-xl px-3">
            <span className="text-[11px] font-medium text-zinc-400">Interval</span>
            <input
              type="number"
              min={0}
              value={totalMs}
              onChange={(e) => patch({hours: 0, mins: 0, secs: 0, ms: Math.max(0, Number(e.target.value) || 0)})}
              className="no-spin w-full bg-transparent text-right font-mono text-xs text-white outline-none tabular-nums"
            />
            <span className="text-[10px] font-medium text-zinc-500">ms</span>
          </label>
        )}

        {/* Compact primary trigger row */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div className="space-y-1">
            <span className="block text-[10.5px] font-medium text-zinc-400">Trigger</span>
            <select
              value={config.triggerMode}
              onChange={(e) => patch({triggerMode: e.target.value as TriggerMode})}
              aria-label="Trigger mode"
              className="ex-field ex-select h-9 w-full rounded-xl px-2.5 text-xs text-white outline-none"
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
            className="flex w-full items-center justify-between rounded-lg px-1 py-1 text-[11px] font-medium text-zinc-400 transition-colors hover:text-zinc-100"
          >
            <span>Advanced</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${advancedKeys ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {advancedKeys && (
            <div className="mt-2 space-y-2.5 border-t border-white/[0.07] pt-2.5">
              {showMode && <div>{keySections.mode}</div>}

              {config.keyMode === 'single' && (
                <div className="space-y-1">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
                      <span className="text-[11px] font-medium text-zinc-400 whitespace-nowrap">VK Hex</span>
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
                        className="w-full bg-transparent text-right font-mono text-xs text-white outline-none tabular-nums"
                      />
                    </label>
                    {showTiming && (
                      <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
                        <span className="text-[11px] font-medium text-zinc-400">Hold</span>
                        <input
                          type="number"
                          min={0}
                          value={config.holdMs}
                          onChange={(e) => patch({holdMs: Math.max(0, Number(e.target.value) || 0)})}
                          className="no-spin w-full bg-transparent text-right font-mono text-xs text-white outline-none tabular-nums"
                        />
                        <span className="text-[10px] font-medium text-zinc-500">ms</span>
                      </label>
                    )}
                  </div>
                  {hexErr && <p className="text-[10px] text-rose-300">Use 0x01–0xFE or 1–254.</p>}
                </div>
              )}

              {config.keyMode === 'text' && showTiming && (
                <label className="ex-field flex h-9 items-center gap-1.5 rounded-xl px-3">
                  <span className="text-[11px] font-medium text-zinc-400">Hold</span>
                  <input
                    type="number"
                    min={0}
                    value={config.holdMs}
                    onChange={(e) => patch({holdMs: Math.max(0, Number(e.target.value) || 0)})}
                    className="no-spin w-full bg-transparent text-right font-mono text-xs text-white outline-none tabular-nums"
                  />
                  <span className="text-[10px] font-medium text-zinc-500">ms</span>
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
      className="flex min-h-screen w-full items-center justify-center p-3 transition-colors duration-300"
      style={{
        background: isLightTheme
          ? `radial-gradient(ellipse 80% 60% at 50% 0%, color-mix(in srgb, ${layout.accentColor} 12%, transparent) 0%, transparent 70%), #e9e4dc`
          : `radial-gradient(ellipse 75% 55% at 50% 0%, color-mix(in srgb, ${layout.accentColor} 14%, transparent) 0%, transparent 68%), #090809`,
      }}
    >
      {/* Compact single-window widget — auto-expands cleanly when hosting a rich AHK GUI */}
      <main
        data-theme={isLightTheme ? 'light' : 'dark'}
        data-box={layout.boxStyle || 'soft'}
        className="ex-theme-shell relative w-full overflow-hidden border shadow-2xl transition-[max-width,border-color,background-color,border-radius,box-shadow] duration-200"
        style={shellStyle}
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
            className="absolute inset-0 transition-opacity duration-150"
            style={{
              backgroundColor: isLightTheme
                ? `rgba(255, 255, 255, ${config.scrimOpacity})`
                : `rgba(12, 9, 10, ${config.scrimOpacity})`,
            }}
          />
          <div
            className="absolute inset-x-0 top-0 h-44 opacity-[0.14]"
            style={{
              background: 'radial-gradient(ellipse 80% 100% at 50% 0%, var(--ex-accent) 0%, transparent 72%)',
            }}
          />
        </div>

        {/* Interactive widget content */}
        <div className="ex-theme-pad relative z-10">
          {/* Header switches cleanly into Editing Layout bar when Edit mode is active */}
          <header className="flex items-center justify-between gap-2 pb-3.5">
            {editMode && !ahkOpen ? (
              <>
                <span className="truncate text-[13px] font-semibold tracking-tight text-white">
                  Editing Layout
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={resetLayout}
                    className="ex-btn-ghost h-7 rounded-lg px-2.5 text-[11px] font-medium text-zinc-300"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditMode(false)}
                    className="ex-accent-btn h-7 rounded-lg px-2.5 text-[11px] font-semibold"
                  >
                    Done
                  </button>
                </div>
              </>
            ) : (
              <>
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
                      className="ex-btn-ghost flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-300"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <h1 className="truncate text-[16px] font-bold tracking-tight" style={{color: layout.textColor}}>
                    {ahkOpen && ahkScriptName ? ahkScriptName.replace(/\.(ahk|txt)$/i, '') : layout.appTitle}
                  </h1>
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
                        onClick={() => setEditMode(true)}
                        title={`Customize appearance & layout (${layout.editHotkeyLabel})`}
                        aria-label="Customize appearance and layout"
                        className="ex-btn-ghost flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-300"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                      <div ref={downloadMenuRef} className="relative">
                        <button
                          type="button"
                          onClick={() => setDownloadMenuOpen((o) => !o)}
                          aria-expanded={downloadMenuOpen}
                          aria-haspopup="menu"
                          title="Download Windows Setup (.exe) source & build workflow"
                          aria-label="Download Windows setup files"
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all ${
                            downloadMenuOpen
                              ? 'border border-[var(--ex-accent)] bg-white/[0.1] text-white'
                              : 'ex-btn-ghost text-zinc-300'
                          }`}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>

                        {downloadMenuOpen && (
                          <div
                            role="menu"
                            className="absolute right-0 top-9 z-40 w-64 rounded-xl border border-white/[0.1] bg-[#181315] p-1.5 shadow-2xl"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={handleDownloadInstallerCs}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[11px] font-medium text-zinc-100 transition-colors hover:bg-white/[0.07] whitespace-nowrap"
                            >
                              <span>Download setup source</span>
                              <span className="font-mono text-[10px] text-zinc-400">.cs</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={handleCopyBuildCommand}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[11px] font-medium text-zinc-100 transition-colors hover:bg-white/[0.07] whitespace-nowrap"
                            >
                              <span>Copy 1-line Windows build</span>
                              <span className="font-mono text-[10px] text-zinc-400">PS</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={handleDownloadWorkflow}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[11px] font-medium text-zinc-100 transition-colors hover:bg-white/[0.07] whitespace-nowrap"
                            >
                              <span>GitHub build workflow</span>
                              <span className="font-mono text-[10px] text-zinc-400">.yml</span>
                            </button>
                            <p className="mt-1 border-t border-white/[0.07] px-2.5 pt-1.5 pb-1 text-[10px] leading-snug text-zinc-400">
                              Bundles this tab&apos;s settings into ExpieTask-Setup.exe with a built-in Uninstaller.
                            </p>
                          </div>
                        )}
                      </div>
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
                    className={`flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium transition-all whitespace-nowrap shrink-0 ${
                      config.alwaysOnTop
                        ? 'border border-[var(--ex-accent)] bg-white/[0.1] text-white'
                        : 'ex-btn-ghost text-zinc-300'
                    }`}
                  >
                    {config.alwaysOnTop ? <Pin className="h-3 w-3" /> : <PinOff className="h-3 w-3" />}
                    {config.alwaysOnTop ? 'Pinned' : 'Pin'}
                  </button>
                </div>
              </>
            )}
          </header>

          {storageNote && (
            <p className="mb-2.5 text-[10.5px] leading-snug text-amber-200">{storageNote}</p>
          )}
          {downloadNote && (
            <p className="mb-2.5 text-[10.5px] leading-snug text-emerald-300">{downloadNote}</p>
          )}

          {/* In AHK script mode, unmount tabs, Clicker/Keys/Look, triggers, and tester for zero overhead */}
          {ahkOpen ? (
            <AhkPanel
              config={config}
              scriptName={ahkScriptName}
              onScriptNameChange={setAhkScriptName}
              onPatch={patch}
              onExpandedChange={setAhkExpanded}
            />
          ) : (
            <>
              {editMode && (
                <EditModePanel
                  config={config}
                  onPatch={patch}
                  onPatchLayout={patchLayout}
                  onResetLayout={resetLayout}
                  onResetLook={resetLook}
                />
              )}

              {/* Dynamic reorderable & hideable 3-tab bar */}
              <nav className={`ex-seg-track mb-3.5 grid gap-0.5 rounded-xl p-1 text-[11px] font-medium ${tabGridCols}`}>
                {visibleTabs.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTab(id);
                      if (id === 'clicker') patch({engineMode: 'clicker'});
                      if (id === 'keys') patch({engineMode: 'key'});
                    }}
                    className={`h-7 truncate rounded-lg px-1 transition-all whitespace-nowrap ${
                      tab === id ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {layout.tabLabels[id]}
                  </button>
                ))}
              </nav>

              {/* Tab content */}
              <div className={gapClass}>
                {tab === 'clicker' && renderClickerContent()}
                {tab === 'keys' && renderKeysContent()}
                {tab === 'look' && (
                  <ThemePanel
                    config={config}
                    onPatch={patch}
                    onPatchLayout={patchLayout}
                    onOpenCustomize={() => setEditMode(true)}
                  />
                )}

                {(tab === 'clicker' || tab === 'keys') && (
                  <LiveTesterPanel
                    config={config}
                    ahkOpen={ahkOpen}
                    onToggleAhk={() => {
                      setEditMode(false);
                      setAhkOpen(true);
                    }}
                  />
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
