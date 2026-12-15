import {EditorPreferences, Project, ProjectSummary} from '../types/editor';

const DB_NAME = 'legend_ai_studio_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_BLOBS = 'media_blobs';

const PROJECT_INDEX_KEY = 'legend_ai_studio_project_index_v1';
const ACTIVE_PROJECT_KEY = 'legend_ai_studio_active_project_v1';
const PREFS_KEY = 'legend_ai_studio_preferences_v1';

export const DEFAULT_PREFERENCES: EditorPreferences = {
  autosaveEnabled: true,
  autosaveIntervalSec: 15,
  snapToGrid: true,
  defaultTransitionDuration: 0.5,
  previewQuality: 'auto',
  userName: 'Creative Director',
  userRole: 'Local Studio Workspace',
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local studio database.'));
  });
}

export async function saveMediaBlob(mediaId: string, file: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    tx.objectStore(STORE_BLOBS).put(file, mediaId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store media file locally.'));
  });
}

export async function loadMediaBlob(mediaId: string): Promise<Blob | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(mediaId);
    req.onsuccess = () => resolve((req.result as Blob) || null);
    req.onerror = () => reject(req.error || new Error('Failed to read media file from local storage.'));
  });
}

export async function deleteMediaBlob(mediaId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    tx.objectStore(STORE_BLOBS).delete(mediaId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function computeProjectDuration(project: Project): number {
  return project.clips.reduce((max, c) => Math.max(max, c.startTime + c.duration), 0);
}

export function loadProjectIndex(): ProjectSummary[] {
  try {
    const raw = localStorage.getItem(PROJECT_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveProjectIndex(list: ProjectSummary[]): void {
  try {
    localStorage.setItem(PROJECT_INDEX_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors gracefully
  }
}

export async function saveProjectToLocal(project: Project): Promise<void> {
  // Strip transient objectURL thumbnails from serialized state? Keep small JPEG data URLs (safe and fast)
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).put(project);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save project locally.'));
  });

  const index = loadProjectIndex();
  const summary: ProjectSummary = {
    id: project.id,
    name: project.name,
    projectType: project.projectType || 'Manual Video',
    aspectRatio: project.aspectRatio,
    clipCount: project.clips.length,
    mediaCount: project.media.length,
    duration: computeProjectDuration(project),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
  const next = [summary, ...index.filter((item) => item.id !== project.id)];
  saveProjectIndex(next);
  localStorage.setItem(ACTIVE_PROJECT_KEY, project.id);
}

export async function loadProjectFromLocal(projectId: string): Promise<Project | null> {
  try {
    const db = await openDb();
    return await new Promise<Project | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).get(projectId);
      req.onsuccess = () => resolve((req.result as Project) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteProjectFromLocal(projectId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(projectId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  const index = loadProjectIndex().filter((item) => item.id !== projectId);
  saveProjectIndex(index);
  if (localStorage.getItem(ACTIVE_PROJECT_KEY) === projectId) {
    localStorage.removeItem(ACTIVE_PROJECT_KEY);
  }
}

export function getLastActiveProjectId(): string | null {
  return localStorage.getItem(ACTIVE_PROJECT_KEY);
}

export function loadPreferences(): EditorPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return {...DEFAULT_PREFERENCES, ...JSON.parse(raw)};
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: EditorPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage error
  }
}

export async function clearAllLocalStorageData(): Promise<void> {
  localStorage.removeItem(PROJECT_INDEX_KEY);
  localStorage.removeItem(ACTIVE_PROJECT_KEY);
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_PROJECTS).clear();
    tx.objectStore(STORE_BLOBS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
