import type { PropPartDef, SceneData } from '../types/studio';

const SCENE_KEY = 'ts-scene';
const PROPS_KEY = 'ts-props';
const TALL_KEY = 'ts-tall';
const THEME_KEY = 'ts-theme';

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadSavedScene(): SceneData | null {
  const data = loadJson<SceneData | null>(SCENE_KEY, null);
  if (!data || !Array.isArray(data.objs)) return null;
  if (!data.noFaceV2) {
    data.noFace = true;
    data.noFaceV2 = true;
    saveScene(data);
  }
  return data;
}

export function saveScene(scene: SceneData): void {
  saveJson(SCENE_KEY, scene);
}

export function loadCustomProps(): Record<string, PropPartDef[]> {
  return loadJson<Record<string, PropPartDef[]>>(PROPS_KEY, {});
}

export function saveCustomProps(props: Record<string, PropPartDef[]>): void {
  saveJson(PROPS_KEY, props);
}

export function loadTallMode(): boolean {
  return loadJson<boolean>(TALL_KEY, false);
}

export function saveTallMode(tall: boolean): void {
  saveJson(TALL_KEY, tall);
}

export function loadTheme(): 'dark' | 'light' {
  const v = loadJson<string>(THEME_KEY, 'dark');
  return v === 'light' ? 'light' : 'dark';
}

export function saveTheme(theme: 'dark' | 'light'): void {
  saveJson(THEME_KEY, theme);
}
