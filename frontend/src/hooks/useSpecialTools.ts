import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { api } from '../lib/api';

export type SpecialToolStatus =
    | 'AVAILABLE'
    | 'CHECKED_OUT'
    | 'OUT_FOR_CALIBRATION'
    | 'DAMAGED';

export interface SpecialToolItem {
    id: string;
    name: string;
    code?: string;
    category?: string;
    status: SpecialToolStatus;
    checkedOutBy?: string;
    calibrationDueDate?: string;
    notes?: string;
}

export const SPECIAL_TOOLS_SETTING_KEY = 'wo.specialToolsCatalog';

export const TOOL_STATUS_META: Record<
    SpecialToolStatus,
    { label: string; badgeClass: string; isUnavailable: boolean }
> = {
    AVAILABLE: {
        label: 'Available',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        isUnavailable: false,
    },
    CHECKED_OUT: {
        label: 'Checked Out',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        isUnavailable: true,
    },
    OUT_FOR_CALIBRATION: {
        label: 'Out for Calibration',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        isUnavailable: true,
    },
    DAMAGED: {
        label: 'Damaged / Unusable',
        badgeClass: 'bg-red-50 text-red-700 border-red-200',
        isUnavailable: true,
    },
};

export const normalizeToolStatus = (raw?: string): SpecialToolStatus => {
    const val = String(raw || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
    if (val.includes('CALIB')) return 'OUT_FOR_CALIBRATION';
    if (val.includes('CHECK') || val.includes('BORROW') || val.includes('USE')) return 'CHECKED_OUT';
    if (val.includes('DAMAG') || val.includes('BROKEN')) return 'DAMAGED';
    return 'AVAILABLE';
};

export const parseSpecialToolsFile = async (
    file: File
): Promise<Array<Omit<SpecialToolItem, 'id'>>> => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const parsed: Array<Omit<SpecialToolItem, 'id'>> = [];

    if (ext === 'txt') {
        const text = await file.text();
        text.split(/\r?\n/).forEach((line, idx) => {
            const clean = line.trim();
            if (!clean) return;
            const [name, code, category, status] = clean.split('|').map(s => s.trim());
            if (idx === 0 && /^(tool|name|title|equipment|no|#)$/i.test(name)) return;
            if (name) {
                parsed.push({
                    name,
                    code: code || undefined,
                    category: category || undefined,
                    status: normalizeToolStatus(status),
                });
            }
        });
        return parsed;
    }

    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) return parsed;

    const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[firstSheet], { header: 1 });
    rows.forEach((row, idx) => {
        if (!Array.isArray(row)) return;
        const cells = row.map(c => (c !== null && c !== undefined ? String(c).trim() : ''));
        if (!cells.some(Boolean)) return;

        const first = cells[0] || '';
        if (idx === 0 && /^(tool|tool\s*name|name|title|no|#)$/i.test(first)) return;

        const isIndexCol = /^\d+\.?$/.test(first) && Boolean(cells[1]);
        const name = isIndexCol ? cells[1] : first;
        const code = isIndexCol ? cells[2] : cells[1];
        const category = isIndexCol ? cells[3] : cells[2];
        const statusRaw = isIndexCol ? cells[4] : cells[3];

        if (name) {
            parsed.push({
                name,
                code: code || undefined,
                category: category || undefined,
                status: normalizeToolStatus(statusRaw),
            });
        }
    });

    return parsed;
};

export const useSpecialTools = () => {
    const queryClient = useQueryClient();

    const toolsQuery = useQuery<SpecialToolItem[]>({
        queryKey: ['special-tools-catalog'],
        queryFn: async () => {
            const response = await api.get('/settings');
            const list = Array.isArray(response.data) ? response.data : [];
            const entry = list.find((s: any) => s.key === SPECIAL_TOOLS_SETTING_KEY);
            if (!entry?.value) return [];
            try {
                const parsed = JSON.parse(entry.value);
                return Array.isArray(parsed) ? parsed : [];
            } catch {
                return [];
            }
        },
    });

    const saveCatalog = useMutation({
        mutationFn: async (nextTools: SpecialToolItem[]) => {
            await api.post('/settings', {
                key: SPECIAL_TOOLS_SETTING_KEY,
                value: JSON.stringify(nextTools),
            });
            return nextTools;
        },
        onSuccess: (nextTools) => {
            queryClient.setQueryData(['special-tools-catalog'], nextTools);
            queryClient.invalidateQueries({ queryKey: ['special-tools-catalog'] });
            queryClient.invalidateQueries({ queryKey: ['wo-settings'] });
        },
    });

    const upsertTools = async (
        incoming: Array<Omit<SpecialToolItem, 'id'> & { id?: string }>
    ): Promise<SpecialToolItem[]> => {
        const current = [...(toolsQuery.data || [])];
        const resultIds: SpecialToolItem[] = [];

        incoming.forEach((item, idx) => {
            const cleanName = item.name.trim();
            if (!cleanName) return;
            const existingIdx = current.findIndex(
                t =>
                    (item.id && t.id === item.id) ||
                    t.name.toLowerCase() === cleanName.toLowerCase() ||
                    (item.code && t.code && t.code.toLowerCase() === item.code.toLowerCase())
            );
            if (existingIdx >= 0) {
                resultIds.push(current[existingIdx]);
            } else {
                const created: SpecialToolItem = {
                    id: item.id || `tool-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                    name: cleanName,
                    code: item.code?.trim() || undefined,
                    category: item.category?.trim() || undefined,
                    status: item.status || 'AVAILABLE',
                    checkedOutBy: item.checkedOutBy?.trim() || undefined,
                    calibrationDueDate: item.calibrationDueDate || undefined,
                    notes: item.notes?.trim() || undefined,
                };
                current.push(created);
                resultIds.push(created);
            }
        });

        await saveCatalog.mutateAsync(current);
        return resultIds;
    };

    return {
        tools: toolsQuery.data || [],
        isLoading: toolsQuery.isLoading,
        isSaving: saveCatalog.isPending,
        saveCatalog,
        upsertTools,
    };
};
