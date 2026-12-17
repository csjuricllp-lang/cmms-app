import { describe, it, expect } from 'vitest';
import { ASSET_SEGMENTS, getAssetSegmentMeta } from './assetSegments';

describe('Asset Segments Specification (S1 - S6)', () => {
    it('defines all 6 standard plant machine segments from the classification matrix', () => {
        expect(ASSET_SEGMENTS).toHaveLength(6);
        const codes = ASSET_SEGMENTS.map(s => s.code);
        expect(codes).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'S6']);
    });

    it('correctly maps S1: Advanced / Automated Production Machines', () => {
        const s1 = ASSET_SEGMENTS.find(s => s.code === 'S1');
        expect(s1).toBeDefined();
        expect(s1?.name).toBe('Advanced / Automated Production Machines');
        expect(s1?.fullName).toBe('S1: Advanced / Automated Production Machines');
    });

    it('correctly maps S2: Conventional Production Machines', () => {
        const s2 = ASSET_SEGMENTS.find(s => s.code === 'S2');
        expect(s2).toBeDefined();
        expect(s2?.name).toBe('Conventional Production Machines');
        expect(s2?.fullName).toBe('S2: Conventional Production Machines');
    });

    it('correctly maps S3: Simple Machines & Shop-floor Equipment', () => {
        const s3 = ASSET_SEGMENTS.find(s => s.code === 'S3');
        expect(s3).toBeDefined();
        expect(s3?.name).toBe('Simple Machines & Shop-floor Equipment');
    });

    it('correctly maps S4: Testing, Measuring & Precision Instruments', () => {
        const s4 = ASSET_SEGMENTS.find(s => s.code === 'S4');
        expect(s4).toBeDefined();
        expect(s4?.name).toBe('Testing, Measuring & Precision Instruments');
    });

    it('correctly maps S5: Utilities & Infrastructure', () => {
        const s5 = ASSET_SEGMENTS.find(s => s.code === 'S5');
        expect(s5).toBeDefined();
        expect(s5?.name).toBe('Utilities & Infrastructure');
    });

    it('correctly maps S6: Material Handling, Lifting & Safety Systems', () => {
        const s6 = ASSET_SEGMENTS.find(s => s.code === 'S6');
        expect(s6).toBeDefined();
        expect(s6?.name).toBe('Material Handling, Lifting & Safety Systems');
    });

    describe('getAssetSegmentMeta helper', () => {
        it('resolves by exact segment code', () => {
            const meta = getAssetSegmentMeta('S1');
            expect(meta).toBeDefined();
            expect(meta?.code).toBe('S1');
        });

        it('resolves by lowercase segment code', () => {
            const meta = getAssetSegmentMeta('s4');
            expect(meta).toBeDefined();
            expect(meta?.code).toBe('S4');
        });

        it('resolves by full classification string', () => {
            const meta = getAssetSegmentMeta('S1: Advanced / Automated Production Machines');
            expect(meta).toBeDefined();
            expect(meta?.code).toBe('S1');
        });

        it('resolves when category name contains the segment title', () => {
            const meta = getAssetSegmentMeta('Conventional Production Machines');
            expect(meta).toBeDefined();
            expect(meta?.code).toBe('S2');
        });

        it('returns undefined for non-segment categories', () => {
            expect(getAssetSegmentMeta(undefined)).toBeUndefined();
            expect(getAssetSegmentMeta('')).toBeUndefined();
            expect(getAssetSegmentMeta('General Office Equipment')).toBeUndefined();
        });
    });
});

