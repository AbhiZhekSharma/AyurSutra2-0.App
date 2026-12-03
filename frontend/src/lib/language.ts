import { useSyncExternalStore } from 'react';

export type Language = 'en' | 'hi';
const preferenceKey = 'ayursutra-ui-language';
const listeners = new Set<() => void>();
let current: Language = 'en';

try {
  if (window.localStorage.getItem(preferenceKey) === 'hi') current = 'hi';
} catch {
  current = 'en';
}
document.documentElement.lang = current;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useLanguage() {
  return useSyncExternalStore(subscribe, () => current, () => 'en' as const);
}

export function setLanguage(language: Language) {
  current = language;
  document.documentElement.lang = language;
  listeners.forEach((listener) => listener());
  try { window.localStorage.setItem(preferenceKey, language); } catch { return; }
}
