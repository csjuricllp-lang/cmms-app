import { useState, useEffect } from 'react';
import { Search, QrCode } from 'lucide-react';
import { cn } from '../lib/utils';

interface Props {
    value: string;
    onChange: (val: string) => void;
    placeholder?: string;
    className?: string;
    delay?: number;
    onScanClick?: () => void;
}

export function DebouncedSearchInput({ value, onChange, placeholder = "Search...", className = "", delay = 300, onScanClick }: Props) {
    const [localValue, setLocalValue] = useState(value);

    // Sync external value changes to local state
    useEffect(() => {
        setLocalValue(value);
    }, [value]);

    useEffect(() => {
        const handler = setTimeout(() => {
            if (localValue !== value) {
                onChange(localValue);
            }
        }, delay);

        return () => clearTimeout(handler);
    }, [localValue, onChange, delay, value]);

    return (
        <div className={cn("relative group", className)}>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
            <input 
                type="text" 
                value={localValue}
                onChange={(e) => setLocalValue(e.target.value)}
                placeholder={placeholder} 
                className={cn(
                    "w-full h-9 pl-9 bg-muted border border-border rounded-xl text-[13px] text-foreground focus:outline-none focus:bg-background focus:border-primary/30 transition-all placeholder:text-muted-foreground",
                    onScanClick ? "pr-9" : "pr-4"
                )}
            />
            {onScanClick && (
                <button
                    type="button"
                    onClick={onScanClick}
                    title="Scan Barcode / QR Code"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-primary transition-colors cursor-pointer rounded-md hover:bg-card"
                >
                    <QrCode className="w-4 h-4" />
                </button>
            )}
        </div>
    );
}
