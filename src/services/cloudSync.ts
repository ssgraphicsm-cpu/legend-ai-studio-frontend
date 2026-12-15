import {User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ActivityItem,
  AiChatMessage,
  ChatLanguage,
  ChatThread,
  Project,
  ProjectSummary,
  SavedImageItem,
  UserAccountProfile,
} from '../types/editor';
import {auth, db, handleFirestoreError, OperationType} from './firebase';

export const FREE_PLAN_DAILY_AI_LIMIT = 40;
export const GUEST_DAILY_AI_LIMIT = 15;
const GUEST_QUOTA_KEY = 'legend_ai_guest_quota_v1';
const GUEST_CHATS_KEY = 'legend_ai_guest_chats_v1';
const GUEST_IMAGES_KEY = 'legend_ai_guest_images_v1';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return clean || `id_${Date.now()}`;
}

function tsToMillis(v: unknown): number {
  if (v instanceof Timestamp) return v.toMillis();
  if (typeof v === 'number') return v;
  return Date.now();
}

export function getGuestDailyQuota(): {used: number; limit: number; remaining: number} {
  try {
    const today = todayIsoDate();
    const raw = localStorage.getItem(GUEST_QUOTA_KEY);
    if (!raw) return {used: 0, limit: GUEST_DAILY_AI_LIMIT, remaining: GUEST_DAILY_AI_LIMIT};
    const parsed = JSON.parse(raw);
    if (parsed.date !== today) {
      return {used: 0, limit: GUEST_DAILY_AI_LIMIT, remaining: GUEST_DAILY_AI_LIMIT};
    }
    const used = Number(parsed.count || 0);
    return {
      used,
      limit: GUEST_DAILY_AI_LIMIT,
      remaining: Math.max(0, GUEST_DAILY_AI_LIMIT - used),
    };
  } catch {
    return {used: 0, limit: GUEST_DAILY_AI_LIMIT, remaining: GUEST_DAILY_AI_LIMIT};
  }
}

export function consumeGuestDailyQuota(): boolean {
  const today = todayIsoDate();
  const q = getGuestDailyQuota();
  if (q.remaining <= 0) return false;
  try {
    localStorage.setItem(GUEST_QUOTA_KEY, JSON.stringify({date: today, count: q.used + 1}));
  } catch {
    // ignore storage quota
  }
  return true;
}

export function loadGuestChats(): ChatThread[] {
  try {
    const raw = localStorage.getItem(GUEST_CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestChats(threads: ChatThread[]): void {
  try {
    localStorage.setItem(GUEST_CHATS_KEY, JSON.stringify(threads.slice(0, 25)));
  } catch {
    // ignore quota
  }
}

export function loadGuestSavedImages(): SavedImageItem[] {
  try {
    const raw = localStorage.getItem(GUEST_IMAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestSavedImages(items: SavedImageItem[]): void {
  try {
    localStorage.setItem(GUEST_IMAGES_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    // ignore quota
  }
}

export async function ensureCloudUserProfile(user: User): Promise<UserAccountProfile> {
  const uid = user.uid;
  const fallbackProfile: UserAccountProfile = {
    uid,
    displayName: (user.displayName || user.email?.split('@')[0] || 'Creator').slice(0, 80),
    email: user.email || '',
    emailVerified: user.emailVerified,
    language: 'auto',
    plan: 'free',
    dailyAiRequests: 0,
    lastQuotaDate: todayIsoDate(),
  };

  if (!user.emailVerified) {
    return fallbackProfile;
  }

  const userPath = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      const today = todayIsoDate();
      const count = data.lastQuotaDate === today ? Number(data.dailyAiRequests || 0) : 0;
      return {
        uid,
        displayName: String(data.displayName || fallbackProfile.displayName),
        email: user.email || '',
        emailVerified: user.emailVerified,
        language: (data.language as ChatLanguage) || 'auto',
        plan: 'free',
        dailyAiRequests: count,
        lastQuotaDate: today,
      };
    }

    await setDoc(doc(db, 'users', uid), {
      uid,
      displayName: fallbackProfile.displayName,
      language: 'auto',
      plan: 'free',
      dailyAiRequests: 0,
      lastQuotaDate: todayIsoDate(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'users', uid, 'private', 'info'), {
      uid,
      email: (user.email || '').slice(0, 254),
      updatedAt: serverTimestamp(),
    });

    return fallbackProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function updateCloudUserProfile(
  uid: string,
  patch: Partial<Pick<UserAccountProfile, 'displayName' | 'language'>>
): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const path = `users/${uid}`;
  try {
    const updateData: Record<string, unknown> = {updatedAt: serverTimestamp()};
    if (patch.displayName !== undefined) {
      updateData.displayName = patch.displayName.trim().slice(0, 80) || 'Creator';
    }
    if (patch.language !== undefined) {
      updateData.language = patch.language;
    }
    await updateDoc(doc(db, 'users', uid), updateData);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function consumeCloudDailyQuota(
  uid: string,
  currentCount: number
): Promise<{allowed: boolean; nextCount: number}> {
  if (!auth.currentUser?.emailVerified) {
    const ok = consumeGuestDailyQuota();
    return {allowed: ok, nextCount: currentCount + (ok ? 1 : 0)};
  }
  if (currentCount >= FREE_PLAN_DAILY_AI_LIMIT) {
    return {allowed: false, nextCount: currentCount};
  }
  const nextCount = currentCount + 1;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      dailyAiRequests: nextCount,
      lastQuotaDate: todayIsoDate(),
      updatedAt: serverTimestamp(),
    });
    return {allowed: true, nextCount};
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listCloudChats(uid: string): Promise<ChatThread[]> {
  const path = `users/${uid}/chats`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || 'New Chat'),
        language: (data.language as ChatLanguage) || 'auto',
        model: String(data.model || 'qwen/qwen3.8-27b'),
        messageCount: Number(data.messageCount || 0),
        lastMessagePreview: String(data.lastMessagePreview || ''),
        starred: Boolean(data.starred),
        messages: [],
        createdAt: tsToMillis(data.createdAt),
        updatedAt: tsToMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadCloudChatMessages(uid: string, chatId: string): Promise<AiChatMessage[]> {
  const safeChatId = sanitizeId(chatId);
  const path = `users/${uid}/chats/${safeChatId}/messages`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        role: data.role === 'assistant' ? 'assistant' : 'user',
        content: String(data.content || ''),
        model: data.model ? String(data.model) : undefined,
        language: (data.language as ChatLanguage) || 'auto',
        attachmentName: data.attachmentName ? String(data.attachmentName) : undefined,
        timestamp: tsToMillis(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCloudChatThread(uid: string, thread: ChatThread): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeId(thread.id);
  const path = `users/${uid}/chats/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chats', safeId), {
      id: safeId,
      ownerId: uid,
      title: thread.title.slice(0, 160) || 'New Chat',
      language: thread.language,
      model: thread.model.slice(0, 100),
      messageCount: thread.messageCount,
      lastMessagePreview: thread.lastMessagePreview.slice(0, 240),
      starred: Boolean(thread.starred),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCloudChatThread(
  uid: string,
  chatId: string,
  patch: Partial<Pick<ChatThread, 'title' | 'language' | 'model' | 'messageCount' | 'lastMessagePreview' | 'starred'>>
): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeId(chatId);
  const path = `users/${uid}/chats/${safeId}`;
  try {
    const updatePayload: Record<string, unknown> = {updatedAt: serverTimestamp()};
    if (patch.title !== undefined) updatePayload.title = patch.title.slice(0, 160) || 'Chat';
    if (patch.language !== undefined) updatePayload.language = patch.language;
    if (patch.model !== undefined) updatePayload.model = patch.model.slice(0, 100);
    if (patch.messageCount !== undefined) updatePayload.messageCount = patch.messageCount;
    if (patch.lastMessagePreview !== undefined) {
      updatePayload.lastMessagePreview = patch.lastMessagePreview.slice(0, 240);
    }
    if (patch.starred !== undefined) {
      updatePayload.starred = Boolean(patch.starred);
    }
    await updateDoc(doc(db, 'users', uid, 'chats', safeId), updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function appendCloudChatMessage(
  uid: string,
  chatId: string,
  msg: AiChatMessage
): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeChatId = sanitizeId(chatId);
  const safeMsgId = sanitizeId(msg.id);
  const path = `users/${uid}/chats/${safeChatId}/messages/${safeMsgId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeMsgId,
      ownerId: uid,
      chatId: safeChatId,
      role: msg.role,
      content: msg.content.slice(0, 32000),
      createdAt: serverTimestamp(),
    };
    if (msg.model) payload.model = msg.model.slice(0, 100);
    if (msg.language) payload.language = msg.language;
    if (msg.attachmentName) payload.attachmentName = msg.attachmentName.slice(0, 180);

    await setDoc(doc(db, 'users', uid, 'chats', safeChatId, 'messages', safeMsgId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudChatThread(uid: string, chatId: string): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeId(chatId);
  const path = `users/${uid}/chats/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'chats', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveProjectToCloud(uid: string, project: Project): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeId(project.id);
  const path = `users/${uid}/projects/${safeId}`;
  const duration = project.clips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);
  const mediaRefs = project.media.slice(0, 100).map((m) => ({
    id: m.id,
    name: m.name.slice(0, 120),
    type: m.type,
    duration: m.duration,
    width: m.width,
    height: m.height,
  }));

  try {
    const existingSnap = await getDoc(doc(db, 'users', uid, 'projects', safeId));
    const common = {
      name: project.name.slice(0, 140) || 'Untitled Project',
      aspectRatio: project.aspectRatio,
      fps: project.fps,
      resolution: project.resolution,
      duration,
      tracks: project.tracks.slice(0, 20),
      clips: project.clips.slice(0, 200),
      mediaRefs,
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'users', uid, 'projects', safeId), common);
    } else {
      await setDoc(doc(db, 'users', uid, 'projects', safeId), {
        id: safeId,
        ownerId: uid,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listCloudProjects(uid: string): Promise<ProjectSummary[]> {
  const path = `users/${uid}/projects`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || 'Untitled Project'),
        aspectRatio: data.aspectRatio || '16:9',
        clipCount: Array.isArray(data.clips) ? data.clips.length : 0,
        mediaCount: Array.isArray(data.mediaRefs) ? data.mediaRefs.length : 0,
        duration: Number(data.duration || 0),
        createdAt: tsToMillis(data.createdAt),
        updatedAt: tsToMillis(data.updatedAt),
        syncedToCloud: true,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadCloudProject(uid: string, projectId: string): Promise<Project | null> {
  const safeId = sanitizeId(projectId);
  const path = `users/${uid}/projects/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'projects', safeId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      name: String(data.name || 'Untitled Project'),
      aspectRatio: data.aspectRatio || '16:9',
      fps: data.fps || 30,
      resolution: data.resolution || '1080p',
      tracks: Array.isArray(data.tracks) ? data.tracks : [],
      clips: Array.isArray(data.clips) ? data.clips : [],
      media: Array.isArray(data.mediaRefs)
        ? data.mediaRefs.map((r: Record<string, unknown>) => ({
            id: String(r.id || ''),
            name: String(r.name || 'Media'),
            type: (r.type as 'video' | 'audio' | 'image') || 'video',
            mimeType: 'video/mp4',
            size: 0,
            duration: Number(r.duration || 5),
            width: Number(r.width || 1280),
            height: Number(r.height || 720),
            thumbnailUrl: '',
            createdAt: Date.now(),
          }))
        : [],
      createdAt: tsToMillis(data.createdAt),
      updatedAt: tsToMillis(data.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function deleteCloudProject(uid: string, projectId: string): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeId(projectId);
  const path = `users/${uid}/projects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listCloudSavedImages(uid: string): Promise<SavedImageItem[]> {
  const path = `users/${uid}/savedImages`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || 'Saved Image'),
        prompt: String(data.prompt || ''),
        kind: (data.kind as SavedImageItem['kind']) || 'analysis',
        analysisText: String(data.analysisText || ''),
        imageDataUrl: data.imageDataUrl ? String(data.imageDataUrl) : undefined,
        createdAt: tsToMillis(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCloudImage(uid: string, item: SavedImageItem): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeId(item.id);
  const path = `users/${uid}/savedImages/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      ownerId: uid,
      title: item.title.slice(0, 140) || 'Image Record',
      prompt: item.prompt.slice(0, 2000),
      kind: item.kind,
      analysisText: item.analysisText.slice(0, 12000),
      createdAt: serverTimestamp(),
    };
    if (item.imageDataUrl && item.imageDataUrl.length <= 340000) {
      payload.imageDataUrl = item.imageDataUrl;
    }
    await setDoc(doc(db, 'users', uid, 'savedImages', safeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudSavedImage(uid: string, imageId: string): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeId(imageId);
  const path = `users/${uid}/savedImages/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedImages', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listCloudActivity(uid: string): Promise<ActivityItem[]> {
  const path = `users/${uid}/activity`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        section: String(data.section || ''),
        title: String(data.title || ''),
        summary: String(data.summary || ''),
        createdAt: tsToMillis(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function logCloudActivity(uid: string, item: ActivityItem): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeId(item.id);
  const path = `users/${uid}/activity/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'activity', safeId), {
      id: safeId,
      ownerId: uid,
      section: item.section.slice(0, 60),
      title: item.title.slice(0, 160),
      summary: item.summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
