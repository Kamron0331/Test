import {ArrowDown, ArrowUp} from 'lucide-react';
import {useState} from 'react';
import {
  BgFit,
  BoxStyle,
  COLOR_PALETTES,
  DensityMode,
  FontWeightOption,
  SpammerConfig,
  TabId,
  TriggerMode,
  UiLayoutConfig,
  moveArrayItem,
} from '../types/spammer';
import {KeyCaptureControl} from './KeyCaptureControl';

type EditTab = 'colors' | 'shape' | 'names' | 'keys';

interface EditModePanelProps {
  config: SpammerConfig;
  initialTab?: EditTab;
  onPatch: (patch: Partial<SpammerConfig>) => void;
  onPatchLayout: (patch: Partial<UiLayoutConfig>) => void;
  onResetLayout: () => void;
  onResetLook: () => void;
}

const BOX_OPTIONS: {id: BoxStyle; label: string}[] = [
  {id: 'soft', label: 'Soft'},
  {id: 'pill', label: 'Round'},
  {id: 'crisp', label: 'Sharp'},
  {id: 'tactile', label: 'Bold'},
];

const CORNER_PRESETS: {label: string; px: number}[] = [
  {label: 'Sharp', px: 4},
  {label: 'Soft', px: 12},
  {label: 'Round', px: 18},
  {label: 'Bubbly', px: 24},
];

const TEXT_PRESETS: {label: string; scale: number}[] = [
  {label: 'Small', scale: 0.9},
  {label: 'Normal', scale: 1},
  {label: 'Big', scale: 1.1},
  {label: 'Huge', scale: 1.18},
];

const WIDTH_PRESETS: {label: string; px: number}[] = [
  {label: 'Slim', px: 348},
  {label: 'Normal', px: 396},
  {label: 'Wide', px: 468},
];

export function EditModePanel({
  config,
  initialTab = 'colors',
  onPatch,
  onPatchLayout,
  onResetLayout,
  onResetLook,
}: EditModePanelProps) {
  const [sub, setSub] = useState<EditTab>(initialTab);
  const layout = config.uiLayout;
  const activeBox: BoxStyle = layout.boxStyle || 'soft';

  const visibleTabCount = layout.tabOrder.filter((t) => !layout.hiddenTabs.includes(t)).length;

  const toggleTabHidden = (id: TabId) => {
    const isHidden = layout.hiddenTabs.includes(id);
    if (!isHidden && visibleTabCount <= 1) return;
    const next = isHidden
      ? layout.hiddenTabs.filter((t) => t !== id)
      : [...layout.hiddenTabs, id];
    onPatchLayout({hiddenTabs: next});
  };

  const colorFields: {
    key: 'accentColor' | 'bgColor' | 'surfaceColor' | 'borderColor' | 'textColor';
    label: string;
    hint: string;
  }[] = [
    {key: 'accentColor', label: 'Main button', hint: 'Start & highlights'},
    {key: 'bgColor', label: 'Background', hint: 'Behind the window'},
    {key: 'surfaceColor', label: 'Box color', hint: 'Inside the card'},
    {key: 'borderColor', label: 'Outline', hint: 'Edges & lines'},
    {key: 'textColor', label: 'Text color', hint: 'Words & numbers'},
  ];

  const getColorVal = (k: (typeof colorFields)[number]['key']) =>
    k === 'bgColor' ? config.bgColor : layout[k];

  const setColorVal = (k: (typeof colorFields)[number]['key'], val: string) => {
    if (k === 'bgColor') onPatch({bgMode: 'color', bgColor: val});
    else onPatchLayout({[k]: val});
  };

  const closestCorner = CORNER_PRESETS.reduce((b, c) =>
    Math.abs(c.px - layout.radiusPx) < Math.abs(b.px - layout.radiusPx) ? c : b
  ).px;

  const closestText = TEXT_PRESETS.reduce((b, c) =>
    Math.abs(c.scale - layout.fontScale) < Math.abs(b.scale - layout.fontScale) ? c : b
  ).scale;

  const closestWidth = WIDTH_PRESETS.reduce((b, c) =>
    Math.abs(c.px - layout.widthPx) < Math.abs(b.px - layout.widthPx) ? c : b
  ).px;

  return (
    <div className="mb-3.5 space-y-3 rounded-2xl border border-white/[0.12] bg-black/25 p-3.5 text-xs backdrop-blur-sm">
      {/* Simple 4-tab bar */}
      <div className="ex-seg-track grid grid-cols-4 gap-0.5 rounded-xl p-1 text-[11px] font-medium">
        {(
          [
            {id: 'colors', label: 'Colors'},
            {id: 'shape', label: 'Shape'},
            {id: 'names', label: 'Names'},
            {id: 'keys', label: 'Keys'},
          ] as {id: EditTab; label: string}[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSub(item.id)}
            className={`h-8 rounded-lg transition-all whitespace-nowrap ${
              sub === item.id ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {sub === 'colors' && (
        <div className="space-y-3">
          <p className="text-[11px] leading-snug text-zinc-400">
            Tap any color circle for a quick theme, or click a box below to change one color.
          </p>

          {/* Compact tactile swatch circles */}
          <div className="flex flex-wrap gap-1.5">
            {COLOR_PALETTES.map((pal) => {
              const active =
                pal.accentColor.toLowerCase() === layout.accentColor.toLowerCase() &&
                pal.surfaceColor.toLowerCase() === layout.surfaceColor.toLowerCase();
              return (
                <button
                  key={pal.id}
                  type="button"
                  title={pal.label}
                  aria-label={`Apply ${pal.label} colors`}
                  onClick={() => {
                    onPatch({
                      bgMode: 'color',
                      bgColor: pal.bgColor,
                      scrimOpacity: pal.scrimOpacity,
                      fontId: pal.fontId,
                    });
                    onPatchLayout({
                      accentColor: pal.accentColor,
                      surfaceColor: pal.surfaceColor,
                      borderColor: pal.borderColor,
                      textColor: pal.textColor,
                      radiusPx: pal.radiusPx,
                      density: pal.density,
                      boxStyle: pal.boxStyle,
                    });
                  }}
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-110 ${
                    active ? 'border-[var(--ex-accent)] scale-105' : 'border-white/20'
                  }`}
                  style={{backgroundColor: pal.surfaceColor}}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{backgroundColor: pal.accentColor}}
                  />
                </button>
              );
            })}
          </div>

          {/* Friendly one-column color buttons with plain descriptions */}
          <div className="grid grid-cols-1 gap-1.5">
            {colorFields.map((f) => {
              const val = getColorVal(f.key);
              return (
                <label
                  key={f.key}
                  className="ex-field flex h-10 cursor-pointer items-center justify-between gap-2 rounded-xl px-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium leading-tight text-white">{f.label}</div>
                    <div className="text-[10px] leading-tight text-zinc-400">{f.hint}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className="h-6 w-6 rounded-full border border-white/30 shadow-inner"
                      style={{backgroundColor: val}}
                      aria-hidden="true"
                    />
                    <input
                      type="color"
                      value={val}
                      onChange={(e) => setColorVal(f.key, e.target.value)}
                      aria-label={`Change ${f.label}`}
                      className="sr-only"
                    />
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {sub === 'shape' && (
        <div className="space-y-3">
          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-zinc-300">Window style</span>
            <div className="ex-seg-track grid grid-cols-4 gap-0.5 rounded-xl p-1 text-[11px]">
              {BOX_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onPatchLayout({boxStyle: opt.id})}
                  className={`h-8 rounded-lg font-medium transition-all ${
                    activeBox === opt.id ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-zinc-300">Corners</span>
            <div className="ex-seg-track grid grid-cols-4 gap-0.5 rounded-xl p-1 text-[11px]">
              {CORNER_PRESETS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => onPatchLayout({radiusPx: c.px})}
                  className={`h-8 rounded-lg font-medium transition-all ${
                    closestCorner === c.px ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-zinc-300">Text size</span>
            <div className="ex-seg-track grid grid-cols-4 gap-0.5 rounded-xl p-1 text-[11px]">
              {TEXT_PRESETS.map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => onPatchLayout({fontScale: t.scale})}
                  className={`h-8 rounded-lg font-medium transition-all ${
                    closestText === t.scale ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-zinc-300">Roominess</span>
              <div className="ex-seg-track grid grid-cols-3 gap-0.5 rounded-xl p-1 text-[10.5px]">
                {(
                  [
                    {id: 'compact', label: 'Cozy'},
                    {id: 'normal', label: 'Mid'},
                    {id: 'roomy', label: 'Airy'},
                  ] as {id: DensityMode; label: string}[]
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onPatchLayout({density: d.id})}
                    className={`h-7 rounded-lg font-medium transition-all ${
                      layout.density === d.id ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-zinc-300">Width</span>
              <div className="ex-seg-track grid grid-cols-3 gap-0.5 rounded-xl p-1 text-[10.5px]">
                {WIDTH_PRESETS.map((w) => (
                  <button
                    key={w.label}
                    type="button"
                    onClick={() => onPatchLayout({widthPx: w.px})}
                    className={`h-7 rounded-lg font-medium transition-all ${
                      closestWidth === w.px ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-zinc-300">Picture fit</span>
              <select
                value={config.bgFit}
                onChange={(e) => onPatch({bgFit: e.target.value as BgFit})}
                aria-label="Picture fit"
                className="ex-field ex-select h-9 w-full rounded-xl px-2.5 text-[11px] text-white outline-none"
              >
                <option value="cover" className="bg-zinc-900">Fill frame</option>
                <option value="contain" className="bg-zinc-900">Show whole</option>
                <option value="fill" className="bg-zinc-900">Stretch</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-zinc-300">Text boldness</span>
              <select
                value={config.fontWeight}
                onChange={(e) => onPatch({fontWeight: e.target.value as FontWeightOption})}
                aria-label="Text boldness"
                className="ex-field ex-select h-9 w-full rounded-xl px-2.5 text-[11px] text-white outline-none"
              >
                <option value="400" className="bg-zinc-900">Normal</option>
                <option value="500" className="bg-zinc-900">Medium</option>
                <option value="700" className="bg-zinc-900">Bold</option>
              </select>
            </label>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[10.5px] text-zinc-400">
              <span>Soften picture (blur)</span>
              <span className="font-mono text-zinc-200 tabular-nums">{config.bgBlurPx}</span>
            </div>
            <input
              type="range"
              min={0}
              max={16}
              step={1}
              value={config.bgBlurPx}
              onChange={(e) => onPatch({bgBlurPx: Number(e.target.value)})}
              aria-label="Soften background picture"
              className="studio-range w-full"
            />
          </div>
        </div>
      )}

      {sub === 'names' && (
        <div className="space-y-2.5">
          <p className="text-[11px] leading-snug text-zinc-400">
            Rename your app or tabs, move them around, or hide tabs you do not need.
          </p>

          <label className="ex-field flex h-10 items-center gap-2 rounded-xl px-3">
            <span className="shrink-0 text-[11px] font-medium text-zinc-400">App name</span>
            <input
              type="text"
              value={layout.appTitle}
              maxLength={24}
              onChange={(e) => onPatchLayout({appTitle: e.target.value})}
              className="min-w-0 flex-1 bg-transparent text-right text-[12px] font-semibold text-white outline-none"
            />
          </label>

          <div className="space-y-1.5">
            {layout.tabOrder.map((id, idx) => {
              const hidden = layout.hiddenTabs.includes(id);
              const lockHide = !hidden && visibleTabCount <= 1;
              return (
                <div
                  key={id}
                  className={`ex-field flex h-10 items-center gap-1.5 rounded-xl px-2.5 ${
                    hidden ? 'opacity-55' : ''
                  }`}
                >
                  <input
                    type="text"
                    value={layout.tabLabels[id]}
                    maxLength={14}
                    aria-label={`${id} tab name`}
                    onChange={(e) =>
                      onPatchLayout({tabLabels: {...layout.tabLabels, [id]: e.target.value}})
                    }
                    className="min-w-0 flex-1 bg-transparent text-[11.5px] font-medium text-white outline-none"
                  />
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onPatchLayout({tabOrder: moveArrayItem(layout.tabOrder, idx, idx - 1)})}
                    aria-label={`Move ${id} up`}
                    className="ex-btn-ghost flex h-7 w-7 items-center justify-center rounded-lg text-zinc-300 disabled:opacity-25"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === layout.tabOrder.length - 1}
                    onClick={() => onPatchLayout({tabOrder: moveArrayItem(layout.tabOrder, idx, idx + 1)})}
                    aria-label={`Move ${id} down`}
                    className="ex-btn-ghost flex h-7 w-7 items-center justify-center rounded-lg text-zinc-300 disabled:opacity-25"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={lockHide}
                    onClick={() => toggleTabHidden(id)}
                    className="ex-btn-ghost h-7 rounded-lg px-2.5 text-[10.5px] font-medium text-zinc-200 disabled:opacity-25"
                  >
                    {hidden ? 'Show' : 'Hide'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {sub === 'keys' && (
        <div className="space-y-2.5">
          <p className="text-[11px] leading-snug text-zinc-400">
            Click any box below, then press the key on your keyboard you want to use.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <KeyCaptureControl
              label="Start / Stop key"
              vkCode={config.hotkeyVk}
              keyLabel={config.hotkeyLabel}
              onChange={(vk, label) => onPatch({hotkeyVk: vk, hotkeyLabel: label})}
            />
            <KeyCaptureControl
              label="Emergency stop"
              vkCode={config.killVk}
              keyLabel={config.killLabel}
              onChange={(vk, label) => onPatch({killVk: vk, killLabel: label})}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="block text-[10.5px] font-medium text-zinc-400">How it runs</span>
              <select
                value={config.triggerMode}
                onChange={(e) => onPatch({triggerMode: e.target.value as TriggerMode})}
                className="ex-field ex-select h-9 w-full rounded-xl px-2.5 text-[11px] text-white outline-none"
              >
                <option value="toggle" className="bg-zinc-900">Tap once on/off</option>
                <option value="hold" className="bg-zinc-900">Hold key down</option>
              </select>
            </label>
            <KeyCaptureControl
              label="Open customize"
              vkCode={layout.editHotkeyVk}
              keyLabel={layout.editHotkeyLabel}
              onChange={(vk, label) => onPatchLayout({editHotkeyVk: vk, editHotkeyLabel: label})}
            />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-white/[0.08] pt-2.5 text-[10.5px] text-zinc-400">
        <span>Saved automatically</span>
        <div className="flex items-center gap-3">
          {sub === 'colors' && (
            <button
              type="button"
              onClick={onResetLook}
              className="font-medium text-zinc-200 transition-colors hover:text-white"
            >
              Reset colors
            </button>
          )}
          <button
            type="button"
            onClick={onResetLayout}
            className="font-medium text-zinc-200 transition-colors hover:text-white"
          >
            Reset everything
          </button>
        </div>
      </div>
    </div>
  );
}
