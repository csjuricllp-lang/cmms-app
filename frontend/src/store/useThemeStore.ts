import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_ACCENT, DEFAULT_THEME, isAccent, isTheme, type Theme } from '../constants/theme';

export type { Theme };

interface ThemeState {
    theme: Theme;
    accentColor: string;

    sidebarCollapsed: boolean;
    setTheme: (theme: Theme) => void;
    setAccentColor: (color: string) => void;
    toggleSidebar: () => void;
}

export const useThemeStore = create<ThemeState>()(
    persist(
        (set) => ({
            theme: DEFAULT_THEME,
            accentColor: DEFAULT_ACCENT,
            sidebarCollapsed: false,

            setTheme: (theme) => {
                document.documentElement.setAttribute('data-theme', theme);
                set({ theme });
            },

            setAccentColor: (color) => {
                document.documentElement.style.setProperty('--primary-raw', color);
                set({ accentColor: color });
            },

            toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
        }),
        {
            name: 'elite-theme-storage',
            onRehydrateStorage: () => (state) => {
                if (state) {
                    // A theme or accent saved before the palette was rebuilt falls back to
                    // the default Porcelain + Cobalt Royal Blue.
                    if (!isTheme(state.theme)) state.theme = DEFAULT_THEME;
                    if (!isAccent(state.accentColor)) state.accentColor = DEFAULT_ACCENT;
                    document.documentElement.setAttribute('data-theme', state.theme);
                    document.documentElement.style.setProperty('--primary-raw', state.accentColor);
                }
            },
        }
    )
);
