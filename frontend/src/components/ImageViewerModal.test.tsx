import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';
import { ImageViewerModal } from './ImageViewerModal';

describe('ImageViewerModal Component', () => {
    it('renders single image with title and subtitle', () => {
        const onClose = vi.fn();
        render(
            <ImageViewerModal
                isOpen={true}
                onClose={onClose}
                imageUrl="https://example.com/asset-1.jpg"
                title="HVAC Chiller Motor"
                subtitle="Asset #CH-102"
            />
        );

        expect(screen.getByText('HVAC Chiller Motor')).toBeInTheDocument();
        expect(screen.getByText(/Asset #CH-102/)).toBeInTheDocument();
        expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.com/asset-1.jpg');
    });

    it('handles multi-image gallery with next/previous navigation and index counter', () => {
        const onClose = vi.fn();
        const images = [
            { url: 'https://example.com/img1.jpg', title: 'Before Repair', subtitle: 'Damage shown' },
            { url: 'https://example.com/img2.jpg', title: 'Replacement Bearing', subtitle: 'Part PRT-09' },
            { url: 'https://example.com/img3.jpg', title: 'After Repair', subtitle: 'Work completed' }
        ];

        render(
            <ImageViewerModal
                isOpen={true}
                onClose={onClose}
                images={images}
                initialIndex={0}
            />
        );

        // Verify initial image and counter
        expect(screen.getByText('Before Repair')).toBeInTheDocument();
        expect(screen.getByText('1 / 3')).toBeInTheDocument();
        expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.com/img1.jpg');

        // Click next button
        const nextBtn = screen.getByTitle('Next Image (→)');
        fireEvent.click(nextBtn);

        expect(screen.getByText('Replacement Bearing')).toBeInTheDocument();
        expect(screen.getByText('2 / 3')).toBeInTheDocument();
        expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.com/img2.jpg');

        // Click prev button
        const prevBtn = screen.getByTitle('Previous Image (←)');
        fireEvent.click(prevBtn);

        expect(screen.getByText('Before Repair')).toBeInTheDocument();
        expect(screen.getByText('1 / 3')).toBeInTheDocument();
    });

    it('allows zoom in, zoom out, and reset', () => {
        render(
            <ImageViewerModal
                isOpen={true}
                onClose={vi.fn()}
                imageUrl="https://example.com/schematic.png"
                title="Electrical Schematic"
            />
        );

        expect(screen.getByText('100%')).toBeInTheDocument();

        // Zoom in
        const zoomInBtn = screen.getByTitle('Zoom In (+)');
        fireEvent.click(zoomInBtn);
        expect(screen.getByText('125%')).toBeInTheDocument();

        // Reset
        const resetBtn = screen.getByTitle('Reset View (0)');
        fireEvent.click(resetBtn);
        expect(screen.getByText('100%')).toBeInTheDocument();
    });

    it('triggers onClose when Close button or Escape key is pressed', () => {
        const onClose = vi.fn();
        render(
            <ImageViewerModal
                isOpen={true}
                onClose={onClose}
                imageUrl="https://example.com/photo.png"
            />
        );

        const closeBtn = screen.getByTitle('Close (Esc)');
        fireEvent.click(closeBtn);
        expect(onClose).toHaveBeenCalledTimes(1);

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(2);
    });

    it('renders error state when image fails to load', () => {
        render(
            <ImageViewerModal
                isOpen={true}
                onClose={vi.fn()}
                imageUrl="https://example.com/broken.jpg"
            />
        );

        const img = screen.getByRole('img');
        fireEvent.error(img);

        expect(screen.getByText('Unable to Display Visual')).toBeInTheDocument();
    });
});

