import type {
  ActiveVideoData,
  ProviderPreferences,
  SavedScriptProject,
  ScriptSourceType,
} from '../types/prosody';
import { doParse } from './prosodyEngine';

export const LIBRARY_STORAGE_KEY = 'prosodyStudio.library.v2';
export const ACTIVE_ID_STORAGE_KEY = 'prosodyStudio.activeId.v2';
export const THEME_STORAGE_KEY = 'prosodyStudio.theme.v1';
export const PROVIDERS_STORAGE_KEY = 'prosodyStudio.providers.v1';
export const RECENT_SCENARIOS_STORAGE_KEY = 'prosodyStudio.recentScenarios.v1';
export const LEGACY_STORAGE_KEY = 'speech-markup-v1';

export const DEFAULT_PROVIDER_PREFERENCES: ProviderPreferences = {
  video: 'auto',
  drill: 'auto',
  polish: 'auto',
  dictation: 'auto',
  delivery: 'auto',
};

export function loadProviderPreferences(): ProviderPreferences {
  try {
    const raw = localStorage.getItem(PROVIDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_PROVIDER_PREFERENCES,
        ...(parsed || {}),
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_PROVIDER_PREFERENCES };
}

export function saveProviderPreferences(prefs: ProviderPreferences): void {
  try {
    localStorage.setItem(PROVIDERS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function deriveProjectTitle(text: string, activeTedTalk?: ActiveVideoData | null): string {
  if (activeTedTalk?.title && activeTedTalk.title !== 'Custom Video' && activeTedTalk.title !== 'Custom Video (Analyzed)') {
    return activeTedTalk.title;
  }
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Untitled Script';
  const words = clean.split(' ').slice(0, 6).join(' ');
  return clean.split(' ').length > 6 ? `${words}…` : words;
}

export function inferSourceType(activeTedTalk?: ActiveVideoData | null, customVideoId?: string): ScriptSourceType {
  const vid = activeTedTalk?.videoId || customVideoId || '';
  if (vid.includes('ted.com')) return 'ted';
  if (vid.trim().length > 0) return 'youtube';
  return 'manual';
}

export function createBlankProject(overrides: Partial<SavedScriptProject> = {}): SavedScriptProject {
  const id = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    title: 'Untitled Script',
    sourceType: 'manual',
    text: '',
    wordIntonations: [],
    wordPacings: [],
    spaceIntonations: [],
    spacePacings: [],
    customVideoId: '',
    activeTedTalk: null,
    chunkStart: null,
    totalVideoDuration: 0,
    updatedAt: Date.now(),
    ...overrides,
  };
}

export function normalizeLegacyPayload(raw: any, explicitTitle?: string): SavedScriptProject {
  const text = typeof raw?.text === 'string' ? raw.text : '';
  const activeTedTalk: ActiveVideoData | null = raw?.activeTedTalk || null;

  let count = 0;
  if (activeTedTalk && activeTedTalk.originalText === text && activeTedTalk.originalChunks) {
    count = activeTedTalk.originalChunks.reduce((acc, c) => acc + (c.words ? c.words.length : 0), 0);
  } else if (text.trim()) {
    count = doParse(text).count;
  }

  const fill = (arr: any) => {
    const next = new Array(count).fill(0);
    if (Array.isArray(arr)) {
      arr.slice(0, count).forEach((v, i) => {
        next[i] = typeof v === 'number' ? v : 0;
      });
    }
    return next;
  };

  return createBlankProject({
    title: explicitTitle || raw?.title || deriveProjectTitle(text, activeTedTalk),
    sourceType: raw?.sourceType || inferSourceType(activeTedTalk, raw?.customVideoId),
    text,
    wordIntonations: fill(raw?.wordIntonations),
    wordPacings: fill(raw?.wordPacings),
    spaceIntonations: fill(raw?.spaceIntonations),
    spacePacings: fill(raw?.spacePacings),
    customVideoId: typeof raw?.customVideoId === 'string' ? raw.customVideoId : '',
    activeTedTalk,
    chunkStart: typeof raw?.chunkStart === 'number' ? raw.chunkStart : null,
    totalVideoDuration: typeof raw?.totalVideoDuration === 'number' ? raw.totalVideoDuration : 0,
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  });
}

export function loadInitialLibrary(): {
  projects: SavedScriptProject[];
  activeId: string;
  restoredFromStorage: boolean;
} {
  let projects: SavedScriptProject[] = [];
  let activeId = '';

  try {
    const rawLib = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (rawLib) {
      const parsed = JSON.parse(rawLib);
      if (Array.isArray(parsed) && parsed.length > 0) {
        projects = parsed.map((item) => ({
          ...createBlankProject(),
          ...item,
        }));
      }
    }
    activeId = localStorage.getItem(ACTIVE_ID_STORAGE_KEY) || '';
  } catch (err) {
    console.error('Failed to read v2 library:', err);
  }

  if (projects.length === 0) {
    try {
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        if (legacyParsed?.text?.trim()) {
          const migrated = normalizeLegacyPayload(legacyParsed);
          projects = [migrated];
          activeId = migrated.id;
          return { projects, activeId, restoredFromStorage: true };
        }
      }
    } catch (err) {
      console.error('Failed to migrate legacy storage:', err);
    }

    const blank = createBlankProject();
    return { projects: [blank], activeId: blank.id, restoredFromStorage: false };
  }

  const found = projects.find((p) => p.id === activeId) || projects[0];
  return {
    projects,
    activeId: found.id,
    restoredFromStorage: Boolean(found.text?.trim()),
  };
}

export function saveLibraryAndSyncLegacy(projects: SavedScriptProject[], activeId: string): void {
  try {
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(projects));
    localStorage.setItem(ACTIVE_ID_STORAGE_KEY, activeId);

    const active = projects.find((p) => p.id === activeId);
    if (active) {
      localStorage.setItem(
        LEGACY_STORAGE_KEY,
        JSON.stringify({
          text: active.text,
          activeTedTalk: active.activeTedTalk,
          wordIntonations: active.wordIntonations,
          wordPacings: active.wordPacings,
          spaceIntonations: active.spaceIntonations,
          spacePacings: active.spacePacings,
          customVideoId: active.customVideoId,
          chunkStart: active.chunkStart,
          totalVideoDuration: active.totalVideoDuration,
        })
      );
    }
  } catch (err) {
    console.error('Failed to persist workspace:', err);
  }
}

export function loadThemePreference(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light') return false;
    if (saved === 'dark') return true;
  } catch {
    // ignore
  }
  return true;
}

export function saveThemePreference(isDark: boolean): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
  } catch {
    // ignore
  }
}

const MAX_RECENT_SCENARIOS = 12;

export function loadRecentScenarios(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SCENARIOS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .slice(0, MAX_RECENT_SCENARIOS);
    }
  } catch {
    // ignore
  }
  return [];
}

export function recordRecentScenario(scenario: string): string[] {
  const clean = scenario.trim();
  const existing = loadRecentScenarios();
  if (!clean) return existing;
  const normalized = clean.toLowerCase();
  const next = [clean, ...existing.filter((item) => item.toLowerCase() !== normalized)].slice(
    0,
    MAX_RECENT_SCENARIOS
  );
  try {
    localStorage.setItem(RECENT_SCENARIOS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

