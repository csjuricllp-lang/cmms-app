// Workspace themes and accent colours offered in the header pickers.
// Theme ids that start with "light" are light themes: index.css uses that prefix to
// switch Tailwind's dark: styles off, so a new light theme must keep it.

export type Theme =
    | 'light' | 'light-paper' | 'light-cloud' | 'light-linen' | 'light-sage' | 'light-lavender' | 'light-blush'
    | 'dark' | 'midnight' | 'slate';

export const DEFAULT_THEME: Theme = 'light';
export const DEFAULT_ACCENT = '226 84% 58%'; // Cobalt Royal Blue (#4361EE), the brand colour

export interface ThemeOption {
    id: Theme;
    name: string;
    mode: 'light' | 'dark';
    description: string;
    /** Page background, card and border colours, used to draw the preview swatch. */
    preview: { background: string; card: string; border: string };
}

export const THEME_OPTIONS: ThemeOption[] = [
    { id: 'light', name: 'Porcelain', mode: 'light', description: 'Cool white, the default', preview: { background: '#f4f6fb', card: '#ffffff', border: '#e2e8f0' } },
    { id: 'light-paper', name: 'Paper White', mode: 'light', description: 'Pure white, crisp borders', preview: { background: '#ffffff', card: '#ffffff', border: '#e5e7eb' } },
    { id: 'light-cloud', name: 'Cloud Grey', mode: 'light', description: 'Neutral grey, no tint', preview: { background: '#f3f4f6', card: '#ffffff', border: '#e5e7eb' } },
    { id: 'light-linen', name: 'Warm Linen', mode: 'light', description: 'Soft warm paper', preview: { background: '#f6f4ef', card: '#fdfcfa', border: '#e7e3da' } },
    { id: 'light-sage', name: 'Sage Mist', mode: 'light', description: 'Calm grey-green', preview: { background: '#e7eee9', card: '#fafcfa', border: '#ced9d1' } },
    { id: 'light-lavender', name: 'Lavender Haze', mode: 'light', description: 'Soft lilac tint', preview: { background: '#eeedf8', card: '#fbfbfe', border: '#d6d3e3' } },
    { id: 'light-blush', name: 'Blush Rose', mode: 'light', description: 'Gentle rose tint', preview: { background: '#f9ecee', card: '#fffcfd', border: '#e6d6d8' } },
    { id: 'dark', name: 'Graphite', mode: 'dark', description: 'Neutral dark', preview: { background: '#121316', card: '#1c1d21', border: '#2a2c31' } },
    { id: 'midnight', name: 'Midnight Navy', mode: 'dark', description: 'Deep blue dark', preview: { background: '#0b1220', card: '#151d2e', border: '#243049' } },
    { id: 'slate', name: 'Slate Dusk', mode: 'dark', description: 'Softer, lower-contrast dark', preview: { background: '#1c222c', card: '#252c37', border: '#343d4b' } },
];

// Every accent is dark enough for white button text to stay readable.
// Grouped by family, five per row: blues, greens and neutrals, then warm and jewel tones.
export const ACCENT_COLORS = [
    { name: 'Cobalt Royal Blue', value: DEFAULT_ACCENT },
    { name: 'Indigo', value: '243 75% 59%' },
    { name: 'Sapphire Navy', value: '224 64% 33%' },
    { name: 'Ocean Blue', value: '200 98% 39%' },
    { name: 'Petrol', value: '192 75% 27%' },
    { name: 'Teal', value: '175 84% 32%' },
    { name: 'Emerald', value: '161 94% 30%' },
    { name: 'Forest', value: '152 55% 24%' },
    { name: 'Graphite', value: '215 25% 27%' },
    { name: 'Bronze', value: '26 90% 37%' },
    { name: 'Violet', value: '262 83% 58%' },
    { name: 'Plum', value: '292 45% 36%' },
    { name: 'Ruby', value: '345 83% 41%' },
    { name: 'Burnt Orange', value: '17 88% 40%' },
    { name: 'Antique Gold', value: '40 75% 31%' },
]

export const isTheme = (value: unknown): value is Theme => THEME_OPTIONS.some(t => t.id === value);
export const isAccent = (value: unknown): value is string => ACCENT_COLORS.some(c => c.value === value);
