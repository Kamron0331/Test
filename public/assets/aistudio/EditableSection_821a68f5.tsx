import {ArrowDown, ArrowUp, Eye, EyeOff, GripVertical} from 'lucide-react';
import {ReactNode, useState} from 'react';

interface EditableSectionProps {
  id: string;
  label: string;
  index: number;
  total: number;
  editing: boolean;
  hidden: boolean;
  onMove: (from: number, to: number) => void;
  onToggleHidden: () => void;
  children: ReactNode;
}

export function EditableSection({
  id,
  label,
  index,
  total,
  editing,
  hidden,
  onMove,
  onToggleHidden,
  children,
}: EditableSectionProps) {
  const [dragOver, setDragOver] = useState(false);

  if (!editing) {
    return hidden ? null : <>{children}</>;
  }

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/ex-sec', String(index));
        e.dataTransfer.setData('text/ex-sec-id', id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('text/ex-sec')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!dragOver) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const fromStr = e.dataTransfer.getData('text/ex-sec');
        if (!fromStr) return;
        const from = Number(fromStr);
        if (!Number.isNaN(from) && from !== index) onMove(from, index);
      }}
      className={`rounded-lg border p-2 transition-colors ${
        dragOver
          ? 'border-[var(--ex-accent)] bg-white/[0.06]'
          : hidden
            ? 'border-dashed border-white/[0.12] bg-black/20 opacity-55'
            : 'border-white/[0.12] bg-black/25'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-1 text-[10px]">
        <div className="flex min-w-0 cursor-grab items-center gap-1 text-zinc-300 active:cursor-grabbing">
          <GripVertical className="h-3 w-3 shrink-0 text-zinc-500" aria-hidden="true" />
          <span className="truncate font-medium">{label}</span>
          {hidden && <span className="text-zinc-500">· Hidden</span>}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(index, index - 1)}
            aria-label={`Move ${label} up`}
            className="flex h-5 w-5 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-25"
          >
            <ArrowUp className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(index, index + 1)}
            aria-label={`Move ${label} down`}
            className="flex h-5 w-5 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-25"
          >
            <ArrowDown className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onToggleHidden}
            aria-label={hidden ? `Show ${label}` : `Hide ${label}`}
            title={hidden ? `Show ${label}` : `Hide ${label}`}
            className="flex h-5 w-5 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            {hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          </button>
        </div>
      </div>
      {!hidden && <div>{children}</div>}
    </div>
  );
}
