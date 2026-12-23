import {
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
} from 'lucide-react';
import {ChangeEvent, useRef, useState} from 'react';
import {
  BoxStyle,
  COLOR_PALETTES,
  ColorPalette,
  FONT_OPTIONS,
  LookCategory,
  SpammerConfig,
  UiLayoutConfig,
  getContrastInk,
} from '../types/spammer';

interface ThemePanelProps {
  config: SpammerConfig;
  onPatch: (patch: Partial<SpammerConfig>) => void;
  onPatchLayout: (patch: Partial<UiLayoutConfig>) => void;
  onOpenCustomize: () => void;
}

const CATEGORY_TABS: {id: 'all' | LookCategory; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'dark', label: 'Dark'},
  {id: 'light', label: 'Light'},
  {id: 'fun', label: 'Fun'},
  {id: 'clear', label: 'Clear'},
];

const BOX_STYLE_OPTIONS: {id: BoxStyle; label: string; sampleRadius: string; sampleBorder: string}[] = [
  {id: 'soft', label: 'Soft', sampleRadius: '6px', sampleBorder: '1px solid currentColor'},
  {id: 'pill', label: 'Round', sampleRadius: '9999px', sampleBorder: '1px solid currentColor'},
  {id: 'crisp', label: 'Sharp', sampleRadius: '2px', sampleBorder: '1px solid currentColor'},
  {id: 'tactile', label: 'Bold', sampleRadius: '5px', sampleBorder: '2px solid currentColor'},
];

const TEXT_SIZE_PRESETS: {label: string; scale: number}[] = [
  {label: 'Small', scale: 0.9},
  {label: 'Normal', scale: 1},
  {label: 'Big', scale: 1.12},
];

function resizeImageToDataUrl(file: File, maxDim = 900, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ThemePanel({config, onPatch, onPatchLayout, onOpenCustomize}: ThemePanelProps) {
  const imgRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState('');
  const [category, setCategory] = useState<'all' | LookCategory>('all');
  const layout = config.uiLayout;
  const activeBox: BoxStyle = layout.boxStyle || 'soft';

  const visibleLooks =
    category === 'all' ? COLOR_PALETTES : COLOR_PALETTES.filter((p) => p.category === category);

  const matchIdx = COLOR_PALETTES.findIndex(
    (p) =>
      p.accentColor.toLowerCase() === layout.accentColor.toLowerCase() &&
      p.surfaceColor.toLowerCase() === layout.surfaceColor.toLowerCase()
  );
  const activeIdx = matchIdx >= 0 ? matchIdx : 0;
  const activeLook = COLOR_PALETTES[activeIdx];

  const applyLook = (pal: ColorPalette) => {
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
    setNotice('');
  };

  const stepLook = (delta: number) => {
    const nextIdx = (activeIdx + delta + COLOR_PALETTES.length) % COLOR_PALETTES.length;
    applyLook(COLOR_PALETTES[nextIdx]);
  };

  const shuffleLook = () => {
    const pool = COLOR_PALETTES.filter((_, i) => i !== matchIdx);
    const pick = pool[Math.floor(Math.random() * pool.length)] || COLOR_PALETTES[0];
    applyLook(pick);
  };

  const handleImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      onPatch({bgMode: 'image', bgImageDataUrl: dataUrl});
      setNotice('Your picture is now the background.');
    } catch {
      setNotice('That file did not open. Try a PNG or JPG picture.');
    }
  };

  const closestSizeScale = TEXT_SIZE_PRESETS.reduce((best, cur) =>
    Math.abs(cur.scale - layout.fontScale) < Math.abs(best.scale - layout.fontScale) ? cur : best
  ).scale;

  return (
    <div className="space-y-4 text-xs">
      {/* Header + easy Prev / Next / Surprise controls */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[12.5px] font-semibold text-white">Pick a look</h2>
            <p className="text-[10.5px] text-zinc-400">
              {matchIdx >= 0 ? activeLook.label : 'Custom'} · {activeIdx + 1} of {COLOR_PALETTES.length}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={shuffleLook}
              title="Try a random look"
              className="ex-btn-ghost flex h-8 items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium text-zinc-200 whitespace-nowrap"
            >
              <Shuffle className="h-3 w-3 text-[var(--ex-accent)]" aria-hidden="true" />
              Surprise
            </button>
            <button
              type="button"
              onClick={() => stepLook(-1)}
              aria-label="Previous look"
              className="ex-btn-ghost flex h-8 w-8 items-center justify-center rounded-xl text-zinc-200"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => stepLook(1)}
              aria-label="Next look"
              className="ex-btn-ghost flex h-8 w-8 items-center justify-center rounded-xl text-zinc-200"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Friendly category filter */}
        <div className="ex-seg-track grid grid-cols-5 gap-0.5 rounded-xl p-1 text-[10.5px] font-medium">
          {CATEGORY_TABS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`h-7 rounded-lg transition-all whitespace-nowrap ${
                category === cat.id ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Big friendly visual look cards */}
        <div className="ex-scroll grid max-h-[214px] grid-cols-3 gap-2 overflow-y-auto pr-0.5">
          {visibleLooks.map((pal) => {
            const selected =
              pal.accentColor.toLowerCase() === layout.accentColor.toLowerCase() &&
              pal.surfaceColor.toLowerCase() === layout.surfaceColor.toLowerCase();
            const miniRadius =
              pal.boxStyle === 'pill'
                ? '10px'
                : pal.boxStyle === 'crisp'
                  ? '3px'
                  : `${Math.max(4, Math.round(pal.radiusPx * 0.42))}px`;
            const miniBtnRadius =
              pal.boxStyle === 'pill' ? '9999px' : pal.boxStyle === 'crisp' ? '2px' : '4px';

            return (
              <button
                key={pal.id}
                type="button"
                onClick={() => applyLook(pal)}
                aria-pressed={selected}
                className={`group relative flex flex-col overflow-hidden rounded-xl border p-1.5 text-left transition-all ${
                  selected
                    ? 'border-[var(--ex-accent)] shadow-[0_0_0_2px_color-mix(in_srgb,var(--ex-accent)_26%,transparent)]'
                    : 'border-white/[0.1] hover:border-white/[0.28]'
                }`}
                style={{backgroundColor: pal.bgColor}}
              >
                {/* Mini stylized preview of that look's actual style */}
                <div
                  className="mb-1.5 flex h-10 flex-col justify-between p-1.5"
                  style={{
                    backgroundColor: pal.surfaceColor,
                    border: `${pal.boxStyle === 'tactile' ? 2 : 1}px solid ${pal.borderColor}`,
                    borderRadius: miniRadius,
                    boxShadow: pal.boxStyle === 'tactile' ? `2px 2px 0 ${pal.borderColor}` : 'none',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="h-1.5 w-6 opacity-85"
                      style={{backgroundColor: pal.textColor, borderRadius: miniBtnRadius}}
                    />
                    <span
                      className="h-1.5 w-2.5"
                      style={{backgroundColor: pal.accentColor, borderRadius: miniBtnRadius}}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <span
                      className="h-2.5 flex-1 opacity-20"
                      style={{backgroundColor: pal.textColor, borderRadius: miniBtnRadius}}
                    />
                    <span
                      className="h-2.5 w-5"
                      style={{backgroundColor: pal.accentColor, borderRadius: miniBtnRadius}}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1 px-0.5">
                  <div className="min-w-0">
                    <div
                      className="truncate text-[10.5px] font-semibold leading-tight"
                      style={{color: pal.textColor}}
                    >
                      {pal.label}
                    </div>
                    <div
                      className="truncate text-[9px] leading-tight opacity-65"
                      style={{color: pal.textColor}}
                    >
                      {pal.tagline}
                    </div>
                  </div>
                  {selected && (
                    <span
                      className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: pal.accentColor,
                        color: getContrastInk(pal.accentColor),
                      }}
                    >
                      <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Super simple Button & Window Shape picker */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-medium text-zinc-300">Button & box style</span>
        <div className="grid grid-cols-4 gap-1.5">
          {BOX_STYLE_OPTIONS.map((opt) => {
            const isSelected = activeBox === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onPatchLayout({
                    boxStyle: opt.id,
                    radiusPx:
                      opt.id === 'pill' ? 24 : opt.id === 'crisp' ? 6 : opt.id === 'tactile' ? 12 : 18,
                  })
                }
                aria-pressed={isSelected}
                className={`flex h-10 flex-col items-center justify-center gap-1 rounded-xl border text-[10.5px] font-medium transition-all ${
                  isSelected
                    ? 'border-[var(--ex-accent)] bg-white/[0.1] text-white'
                    : 'ex-btn-ghost text-zinc-300'
                }`}
              >
                <span
                  className="block h-2.5 w-5 opacity-80"
                  style={{
                    borderRadius: opt.sampleRadius,
                    border: opt.sampleBorder,
                    boxShadow: opt.id === 'tactile' ? '1.5px 1.5px 0 currentColor' : 'none',
                  }}
                  aria-hidden="true"
                />
                <span className="leading-none">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Easy Text Size picker */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-medium text-zinc-300">Text size</span>
        <div className="ex-seg-track grid grid-cols-3 gap-0.5 rounded-xl p-1 text-[11px] font-medium">
          {TEXT_SIZE_PRESETS.map((sz) => (
            <button
              key={sz.label}
              type="button"
              onClick={() => onPatchLayout({fontScale: sz.scale})}
              className={`h-8 rounded-lg transition-all whitespace-nowrap ${
                closestSizeScale === sz.scale ? 'ex-seg-active' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {sz.label}
            </button>
          ))}
        </div>
      </div>

      {/* Easy Background & Picture picker */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-zinc-300">Background</span>
          {(config.bgMode === 'image' || config.bgImageDataUrl) && (
            <button
              type="button"
              onClick={() => {
                onPatch({bgMode: 'color', bgImageDataUrl: ''});
                setNotice('');
              }}
              className="flex items-center gap-1 text-[10.5px] text-zinc-400 transition-colors hover:text-white"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Remove picture
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={imgRef}
            type="file"
            accept="image/*"
            onChange={handleImage}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => imgRef.current?.click()}
            className="ex-btn-ghost flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-[11.5px] font-medium text-zinc-100 whitespace-nowrap"
          >
            <ImagePlus className="h-3.5 w-3.5 text-[var(--ex-accent)]" aria-hidden="true" />
            {config.bgImageDataUrl ? 'Change picture' : 'Upload picture'}
          </button>

          <label
            title="Pick a solid background color"
            className="ex-btn-ghost flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3 text-[11px] font-medium text-zinc-200"
          >
            <input
              type="color"
              value={config.bgColor}
              onChange={(e) => onPatch({bgMode: 'color', bgColor: e.target.value})}
              aria-label="Pick a background color"
              className="h-4 w-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
            />
            Color
          </label>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10.5px] text-zinc-400">
            <span>Fade background (helps reading)</span>
            <span className="font-mono text-zinc-200 tabular-nums">
              {Math.round(config.scrimOpacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.85}
            step={0.01}
            value={config.scrimOpacity}
            onChange={(e) => onPatch({scrimOpacity: Number(e.target.value)})}
            className="studio-range w-full"
            aria-label="Fade background to help reading"
          />
        </div>
      </div>

      {/* Simple Writing Style dropdown */}
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[11px] font-medium text-zinc-300">Font</span>
        <select
          value={config.fontId === 'custom' ? 'dm' : config.fontId}
          onChange={(e) => onPatch({fontId: e.target.value})}
          aria-label="Choose writing font"
          className="ex-field ex-select h-9 flex-1 rounded-xl px-3 text-xs text-white outline-none"
        >
          {FONT_OPTIONS.map((f) => (
            <option key={f.id} value={f.id} className="bg-zinc-900">
              {f.label}
            </option>
          ))}
        </select>
      </div>

      {/* Friendly button opening the full Customize panel */}
      <button
        type="button"
        onClick={onOpenCustomize}
        className="ex-btn-ghost flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-[11.5px] font-medium text-zinc-200"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--ex-accent)]" aria-hidden="true" />
        More customize options
      </button>

      {notice && (
        <p className="text-[11px]" style={{color: 'var(--ex-accent)'}}>
          {notice}
        </p>
      )}
    </div>
  );
}
