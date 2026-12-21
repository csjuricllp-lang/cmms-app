import { cn } from '../lib/utils';

/** Tag that marks a part as a consumable (Inventory's tag filter already lists it). */
export const CONSUMABLE_TAG = 'Consumable';

export type PartType = 'SPARE' | 'CONSUMABLE';

export const partTypeFromTags = (tags: unknown): PartType => {
    const list = Array.isArray(tags)
        ? tags
        : typeof tags === 'string'
            ? tags.split(',')
            : [];
    return list.some((t) => String(t).trim().toLowerCase() === CONSUMABLE_TAG.toLowerCase())
        ? 'CONSUMABLE'
        : 'SPARE';
};

/** Adds or removes the Consumable tag to match the chosen type. */
export const applyPartTypeTag = (tags: string[], type: PartType): string[] => {
    const rest = tags.filter((t) => t.trim().toLowerCase() !== CONSUMABLE_TAG.toLowerCase());
    return type === 'CONSUMABLE' ? [...rest, CONSUMABLE_TAG] : rest;
};

const OPTIONS: { value: PartType; label: string; hint: string }[] = [
    { value: 'SPARE', label: 'Spare part', hint: 'Fitted into a machine, e.g. bearing, seal, motor' },
    { value: 'CONSUMABLE', label: 'Consumable', hint: 'Used up during work, e.g. oil, grease, filters, cleaning cloth' },
];

export const PartTypeToggle = ({
    value,
    onChange,
    labelClassName,
}: {
    value: PartType;
    onChange: (value: PartType) => void;
    labelClassName?: string;
}) => (
    <div className="space-y-1.5">
        <label className={labelClassName || 'text-[12px] font-medium text-slate-600'}>Type</label>
        <div role="radiogroup" aria-label="Part type" className="grid grid-cols-2 gap-2">
            {OPTIONS.map((opt) => {
                const active = value === opt.value;
                return (
                    <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onChange(opt.value)}
                        className={cn(
                            'text-left px-3 py-2 rounded-md border transition-colors',
                            active
                                ? 'border-primary bg-primary/5'
                                : 'border-slate-300 bg-card hover:border-primary/60',
                        )}
                    >
                        <span className={cn('block text-[13px] font-medium', active ? 'text-primary' : 'text-foreground')}>
                            {opt.label}
                        </span>
                        <span className="block text-[11px] text-muted-foreground leading-snug">{opt.hint}</span>
                    </button>
                );
            })}
        </div>
    </div>
);
