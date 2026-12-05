import type {
  ApiUsageEntry,
  AppSettings,
  AudioAsset,
  Project,
  PronunciationEntry,
  VoiceProfile,
} from '../types/studio';
import {
  createSeedProjects,
  createSeedPronunciationDictionary,
  createSeedVoiceProfiles,
  DEFAULT_APP_SETTINGS,
} from './seedData';

const DB_NAME = 'HindiHorrorVoiceStudioDB';
const DB_VERSION = 1;

const STORES = {
  VOICE_PROFILES: 'voiceProfiles',
  PROJECTS: 'projects',
  AUDIO_ASSETS: 'audioAssets',
  PRONUNCIATION: 'pronunciationDict',
  USAGE_LOGS: 'usageLogs',
  META: 'meta',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser context.'));
      return;
    }
    const timer = setTimeout(() => {
      reject(new Error('Timed out while opening local IndexedDB storage.'));
    }, 3500);

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.VOICE_PROFILES)) {
        db.createObjectStore(STORES.VOICE_PROFILES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.PROJECTS)) {
        db.createObjectStore(STORES.PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.AUDIO_ASSETS)) {
        db.createObjectStore(STORES.AUDIO_ASSETS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.PRONUNCIATION)) {
        db.createObjectStore(STORES.PRONUNCIATION, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.USAGE_LOGS)) {
        db.createObjectStore(STORES.USAGE_LOGS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.META)) {
        db.createObjectStore(STORES.META, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => {
      clearTimeout(timer);
      resolve(request.result);
    };
    request.onerror = () => {
      clearTimeout(timer);
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };
    request.onblocked = () => {
      clearTimeout(timer);
      dbPromise = null;
      reject(new Error('IndexedDB open blocked by another tab'));
    };
  });
  return dbPromise;
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.META, 'readonly');
    const req = tx.objectStore(STORES.META).get(key);
    req.onsuccess = () => resolve(req.result?.value as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function setMeta<T>(key: string, value: T): Promise<void> {
  await putInStore(STORES.META, { key, value });
}

/**
 * Initializes IndexedDB and seeds starter Hindi horror projects, Indian narrator
 * voice profiles, and Hindi pronunciation presets ONLY on first empty launch.
 */
export async function initializeStudioStorage(): Promise<{
  voiceProfiles: VoiceProfile[];
  projects: Project[];
  audioAssets: AudioAsset[];
  pronunciationDict: PronunciationEntry[];
  usageLogs: ApiUsageEntry[];
  settings: AppSettings;
}> {
  try {
    let voiceProfiles = await getAllFromStore<VoiceProfile>(STORES.VOICE_PROFILES);
    let projects = await getAllFromStore<Project>(STORES.PROJECTS);
    let pronunciationDict = await getAllFromStore<PronunciationEntry>(STORES.PRONUNCIATION);
    const seeded = await getMeta<boolean>('initialized_v1');

    if (!seeded) {
      if (voiceProfiles.length === 0) {
        const seeds = createSeedVoiceProfiles();
        for (const vp of seeds) {
          await putInStore(STORES.VOICE_PROFILES, vp);
        }
        voiceProfiles = seeds;
      }
      if (projects.length === 0) {
        const seedProjects = createSeedProjects();
        for (const p of seedProjects) {
          await putInStore(STORES.PROJECTS, p);
        }
        projects = seedProjects;
      }
      if (pronunciationDict.length === 0) {
        const seedDict = createSeedPronunciationDictionary();
        for (const entry of seedDict) {
          await putInStore(STORES.PRONUNCIATION, entry);
        }
        pronunciationDict = seedDict;
      }
      await setMeta('initialized_v1', true);
    }

    const audioAssets = await getAllFromStore<AudioAsset>(STORES.AUDIO_ASSETS);
    const usageLogs = await getAllFromStore<ApiUsageEntry>(STORES.USAGE_LOGS);
    const savedSettings = await getMeta<AppSettings>('appSettings');
    const settings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      ...(savedSettings ?? {}),
    };

    // Sort most recently updated first
    projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    audioAssets.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    usageLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    return {
      voiceProfiles,
      projects,
      audioAssets,
      pronunciationDict,
      usageLogs,
      settings,
    };
  } catch {
    return {
      voiceProfiles: createSeedVoiceProfiles(),
      projects: createSeedProjects(),
      audioAssets: [],
      pronunciationDict: createSeedPronunciationDictionary(),
      usageLogs: [],
      settings: { ...DEFAULT_APP_SETTINGS },
    };
  }
}

// Voice Profiles
export async function saveVoiceProfile(profile: VoiceProfile): Promise<void> {
  await putInStore(STORES.VOICE_PROFILES, profile);
}

export async function deleteVoiceProfile(id: string): Promise<void> {
  await deleteFromStore(STORES.VOICE_PROFILES, id);
}

// Projects
export async function saveProject(project: Project): Promise<void> {
  await putInStore(STORES.PROJECTS, project);
}

export async function deleteProject(id: string): Promise<void> {
  await deleteFromStore(STORES.PROJECTS, id);
}

// Audio Assets (stored as ArrayBuffer in IndexedDB — never in localStorage!)
export async function saveAudioAsset(asset: AudioAsset): Promise<void> {
  await putInStore(STORES.AUDIO_ASSETS, asset);
}

export async function deleteAudioAsset(id: string): Promise<void> {
  await deleteFromStore(STORES.AUDIO_ASSETS, id);
}

// Pronunciation Dictionary
export async function savePronunciationEntry(entry: PronunciationEntry): Promise<void> {
  await putInStore(STORES.PRONUNCIATION, entry);
}

export async function deletePronunciationEntry(id: string): Promise<void> {
  await deleteFromStore(STORES.PRONUNCIATION, id);
}

// API Usage Logs
export async function saveUsageLog(entry: ApiUsageEntry): Promise<void> {
  await putInStore(STORES.USAGE_LOGS, entry);
}

// App Settings
export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await setMeta('appSettings', settings);
}

export async function exportStudioBackupJson(): Promise<string> {
  const voiceProfiles = await getAllFromStore<VoiceProfile>(STORES.VOICE_PROFILES);
  const projects = await getAllFromStore<Project>(STORES.PROJECTS);
  const pronunciationDict = await getAllFromStore<PronunciationEntry>(STORES.PRONUNCIATION);
  const settings = (await getMeta<AppSettings>('appSettings')) ?? DEFAULT_APP_SETTINGS;

  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      appName: 'AI Hindi Horror Voice Studio',
      voiceProfiles,
      projects,
      pronunciationDict,
      settings,
    },
    null,
    2
  );
}

export async function clearAllLocalStudioData(): Promise<void> {
  const db = await openDb();
  const storeNames = Object.values(STORES);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    for (const name of storeNames) {
      tx.objectStore(name).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
