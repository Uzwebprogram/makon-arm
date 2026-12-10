import { useEffect, useState } from 'react';
import { tr } from './i18n';

/** Appearance settings of the admin panel. Kept per browser in localStorage. */
export type Mode = 'light' | 'dark' | 'system';
export type Accent = 'ink' | 'coffee' | 'olive' | 'terra' | 'slate';
export type MenuPos = 'left' | 'right' | 'top';
export type Radius = 'sm' | 'md' | 'lg';
export type Ui = {
  mode: Mode;
  accent: Accent;
  menu: MenuPos;
  menuTone: 'dark' | 'light';
  compact: boolean;
  radius: Radius;
  groups: string[];
};

export const DEFAULT_UI: Ui = { mode: 'system', accent: 'ink', menu: 'left', menuTone: 'dark', compact: false, radius: 'md', groups: [] };

/** Accent colour in the light and in the dark theme. Default: black by day, milky cream at night. */
export const ACCENTS: { id: Accent; title: string; light: string; dark: string }[] = [
  { id: 'ink', title: tr('Чёрный / молочный'), light: '#141414', dark: '#EFE6D6' },
  { id: 'coffee', title: tr('Кофейный'), light: '#6B4A33', dark: '#DDBE9E' },
  { id: 'olive', title: tr('Оливковый'), light: '#4E5A3A', dark: '#C5CDA9' },
  { id: 'terra', title: tr('Терракота'), light: '#A0522D', dark: '#E8B192' },
  { id: 'slate', title: tr('Графит'), light: '#39424A', dark: '#BCC6CE' },
];

export const RADIUS_PX: Record<Radius, number> = { sm: 8, md: 12, lg: 16 };

const KEY = 'makon.admin.ui';
const listeners = new Set<(u: Ui) => void>();
let current: Ui = read();

function read(): Ui {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Ui>;
    return { ...DEFAULT_UI, ...raw, groups: Array.isArray(raw.groups) ? raw.groups : [] };
  } catch {
    return { ...DEFAULT_UI };
  }
}

const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function resolvedMode(u: Ui = current): 'light' | 'dark' {
  return u.mode === 'system' ? (media?.matches ? 'dark' : 'light') : u.mode;
}

/** Puts the settings on <html> as data attributes and CSS variables. */
export function applyUi(u: Ui = current) {
  const root = document.documentElement;
  const mode = resolvedMode(u);
  const accent = ACCENTS.find(a => a.id === u.accent) ?? ACCENTS[0];
  root.dataset.theme = mode;
  root.dataset.menu = u.menu;
  root.dataset.menuTone = u.menuTone;
  root.dataset.compact = u.compact ? '1' : '0';
  root.style.setProperty('--ink', mode === 'dark' ? accent.dark : accent.light);
  root.style.setProperty('--r', RADIUS_PX[u.radius] + 'px');
  root.style.colorScheme = mode;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'dark' ? '#0E0D0C' : '#141414');
}

export function getUi() { return current; }

export function setUi(patch: Partial<Ui>) {
  current = { ...current, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode: keep in memory */ }
  applyUi(current);
  listeners.forEach(l => l(current));
}

export function resetUi() { setUi({ ...DEFAULT_UI }); }

media?.addEventListener('change', () => { if (current.mode === 'system') { applyUi(current); listeners.forEach(l => l(current)); } });

/** Current settings, re-rendering on change. */
export function useUi(): Ui {
  const [u, set] = useState(current);
  useEffect(() => { listeners.add(set); return () => { listeners.delete(set); }; }, []);
  return u;
}

/** Light ↔ dark from the header button. Leaves "system" for a fixed choice. */
export function toggleMode() {
  setUi({ mode: resolvedMode() === 'dark' ? 'light' : 'dark' });
}
