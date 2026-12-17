import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ASSET_SEGMENTS, type AssetSegment, SEGMENT_COLOR_PRESETS } from '../constants/assetSegments';
import { toast } from 'react-hot-toast';

const SETTING_KEY = 'asset.custom_segments';

export const useAssetSegments = () => {
    const queryClient = useQueryClient();

    // 1. Fetch custom segments stored in Settings
    const { data: settings = [], isLoading } = useQuery<any[]>({
        queryKey: ['settings-asset-segments'],
        queryFn: async () => {
            const res = await api.get('/settings');
            return Array.isArray(res.data) ? res.data : [];
        },
    });

    // 2. Fetch categories with type 'ASSET' for dual-sync and custom additions
    const { data: assetCategories = [] } = useQuery<any[]>({
        queryKey: ['categories-asset'],
        queryFn: async () => {
            const res = await api.get('/categories', { params: { type: 'ASSET' } });
            return Array.isArray(res.data) ? res.data : [];
        },
    });

    // Parse custom segments
    const customSegments = useMemo<AssetSegment[]>(() => {
        const settingObj = settings.find((s: any) => s.key === SETTING_KEY);
        let list: AssetSegment[] = [];

        if (settingObj && settingObj.value) {
            try {
                const parsed = JSON.parse(settingObj.value);
                if (Array.isArray(parsed)) {
                    list = parsed.map((item: any, idx: number) => ({
                        id: item.id || `custom-seg-${idx}`,
                        code: String(item.code || `S${idx + 7}`).trim().toUpperCase(),
                        name: item.name || '',
                        fullName: item.fullName || `${String(item.code || `S${idx + 7}`).trim().toUpperCase()}: ${item.name}`,
                        description: item.description || '',
                        badgeColor: item.badgeColor || SEGMENT_COLOR_PRESETS[0].badgeColor,
                        isCustom: true
                    }));
                }
            } catch (e) {
                console.error('Failed to parse asset.custom_segments:', e);
            }
        }

        // Also check any assetCategories from backend that have segment-like code (e.g. "S7:")
        assetCategories.forEach((cat: any) => {
            if (cat && cat.name) {
                const trimmed = cat.name.trim();
                const match = trimmed.match(/^([A-Za-z0-9_-]+)\s*[:\-]\s*(.*)$/);
                const code = match ? match[1].toUpperCase() : '';
                const name = match ? match[2] : trimmed;
                
                // If not already in ASSET_SEGMENTS and not in list
                const isStd = ASSET_SEGMENTS.some(s => s.code.toUpperCase() === code || s.fullName.toLowerCase() === trimmed.toLowerCase());
                const inList = list.some(s => s.code.toUpperCase() === code || s.fullName.toLowerCase() === trimmed.toLowerCase());
                
                if (!isStd && !inList && code) {
                    list.push({
                        id: cat.id || `cat-seg-${code}`,
                        code,
                        name,
                        fullName: trimmed,
                        description: cat.description || '',
                        badgeColor: SEGMENT_COLOR_PRESETS[list.length % SEGMENT_COLOR_PRESETS.length].badgeColor,
                        isCustom: true
                    });
                }
            }
        });

        return list;
    }, [settings, assetCategories]);

    // Combined all segments: standard S1-S6 + custom
    const allSegments = useMemo<AssetSegment[]>(() => {
        return [...ASSET_SEGMENTS, ...customSegments];
    }, [customSegments]);

    // Save custom segments list to backend
    const saveCustomSegmentsMutation = useMutation({
        mutationFn: async (updatedList: AssetSegment[]) => {
            const cleanList = updatedList.map(s => ({
                id: s.id,
                code: s.code,
                name: s.name,
                fullName: s.fullName,
                description: s.description,
                badgeColor: s.badgeColor,
                isCustom: true
            }));
            const res = await api.post('/settings', {
                key: SETTING_KEY,
                value: JSON.stringify(cleanList)
            });
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['settings-asset-segments'] });
            queryClient.invalidateQueries({ queryKey: ['categories-asset'] });
            queryClient.invalidateQueries({ queryKey: ['categories'] });
        }
    });

    const addSegment = async (newSeg: { code: string; name: string; description?: string; badgeColor?: string }) => {
        const cleanCode = newSeg.code.trim().toUpperCase();
        const cleanName = newSeg.name.trim();
        if (!cleanCode) throw new Error('Segment code is required (e.g. S7)');
        if (!cleanName) throw new Error('Classification name is required');

        // Check if code already exists
        if (allSegments.some(s => s.code.toUpperCase() === cleanCode)) {
            throw new Error(`Segment code "${cleanCode}" already exists. Please choose a unique code.`);
        }

        const fullName = `${cleanCode}: ${cleanName}`;
        const item: AssetSegment = {
            id: `custom-seg-${Date.now()}`,
            code: cleanCode,
            name: cleanName,
            fullName,
            description: newSeg.description?.trim() || '',
            badgeColor: newSeg.badgeColor || SEGMENT_COLOR_PRESETS[customSegments.length % SEGMENT_COLOR_PRESETS.length].badgeColor,
            isCustom: true
        };

        const updated = [...customSegments, item];
        await saveCustomSegmentsMutation.mutateAsync(updated);

        // Also create Category row in backend for consistency
        try {
            await api.post('/categories', {
                name: fullName,
                type: 'ASSET'
            });
        } catch {
            // Ignore if category already exists or backend unique constraint
        }

        toast.success(`Segment "${cleanCode}" added successfully!`);
        return item;
    };

    const updateSegment = async (id: string, updates: Partial<AssetSegment>) => {
        const updated = customSegments.map(s => {
            if (s.id === id || s.code === id) {
                const code = updates.code ? updates.code.trim().toUpperCase() : s.code;
                const name = updates.name ? updates.name.trim() : s.name;
                const fullName = updates.fullName || `${code}: ${name}`;
                return {
                    ...s,
                    ...updates,
                    code,
                    name,
                    fullName
                };
            }
            return s;
        });

        await saveCustomSegmentsMutation.mutateAsync(updated);
        toast.success('Segment updated successfully!');
    };

    const deleteSegment = async (id: string) => {
        const target = customSegments.find(s => s.id === id || s.code === id);
        const updated = customSegments.filter(s => s.id !== id && s.code !== id);
        await saveCustomSegmentsMutation.mutateAsync(updated);

        if (target) {
            // Check if matching category exists to clean up
            const cat = assetCategories.find((c: any) => c.name === target.fullName);
            if (cat?.id) {
                try {
                    await api.delete(`/categories/${cat.id}`);
                } catch {
                    // Ignore
                }
            }
        }

        toast.success(`Segment deleted successfully!`);
    };

    const getSegmentMeta = (segmentOrCategory?: string | null): AssetSegment | undefined => {
        if (!segmentOrCategory) return undefined;
        const clean = segmentOrCategory.trim().toUpperCase();
        return allSegments.find(s => 
            clean === s.code.toUpperCase() || 
            clean.startsWith(s.code.toUpperCase() + ':') || 
            clean.startsWith(s.code.toUpperCase() + ' -') ||
            clean === s.name.toUpperCase() ||
            clean === s.fullName.toUpperCase()
        );
    };

    return {
        segments: allSegments,
        standardSegments: ASSET_SEGMENTS,
        customSegments,
        isLoading,
        addSegment,
        updateSegment,
        deleteSegment,
        getSegmentMeta
    };
};

