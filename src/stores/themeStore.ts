import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ThemeState {
  dark: boolean;
  toggle: () => void;
  setDark: (dark: boolean) => void;
}

export function applyThemeClass(dark: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', dark);
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      dark: false,
      toggle: () =>
        set((state) => {
          const next = !state.dark;
          applyThemeClass(next);
          return { dark: next };
        }),
      setDark: (dark) => {
        applyThemeClass(dark);
        set({ dark });
      },
    }),
    {
      name: 'rotafood-theme-v1',
      onRehydrateStorage: () => (state) => {
        if (state) applyThemeClass(state.dark);
      },
    }
  )
);
