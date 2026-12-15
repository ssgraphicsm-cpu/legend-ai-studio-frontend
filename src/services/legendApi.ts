export const DEFAULT_LEGEND_BACKEND_URL =
  import.meta.env.VITE_LEGEND_BACKEND_URL || 'https://legend-ai-studio.onrender.com';

const BACKEND_URL_STORAGE_KEY = 'legend_ai_backend_url_v1';

export function getBackendBaseUrl(): string {
  try {
    const saved = localStorage.getItem(BACKEND_URL_STORAGE_KEY)?.trim();
    if (saved) {
      const parsed = new URL(saved);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return saved.replace(/\/+$/, '');
      }
    }
  } catch {
    // Fall back to default URL
  }
  return DEFAULT_LEGEND_BACKEND_URL.replace(/\/+$/, '');
}

export function setBackendBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (!trimmed) {
    localStorage.removeItem(BACKEND_URL_STORAGE_KEY);
    return DEFAULT_LEGEND_BACKEND_URL.replace(/\/+$/, '');
  }
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Backend URL must start with https:// or http://');
  }
  localStorage.setItem(BACKEND_URL_STORAGE_KEY, trimmed);
  return trimmed;
}

export const LEGEND_BACKEND_URL = DEFAULT_LEGEND_BACKEND_URL;

export interface BackendHealthResponse {
  status: string;
  chat: boolean;
  image_generation: boolean;
  latencyMs?: number;
}

export interface ModelsResponse {
  available_models: string[];
  default_model?: string;
}

export interface ChatResponse {
  reply?: string;
  model?: string;
  success?: boolean;
  error?: string;
  detail?: string;
}

export interface ImageStatusResponse {
  provider: string;
  model: string;
  configured: boolean;
  status: string;
}

export interface ImageGenerateResponse {
  image_url: string;
  model?: string;
  provider?: string;
}

export interface VideoEditorStatusResponse {
  status: string;
  auto_edit: boolean;
  manual_edit: boolean;
  features: string[];
  maximum_upload_mb: number;
  maximum_duration_seconds: number;
}

export const FALLBACK_MODELS = ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 30000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Request timed out. The LEGEND AI STUDIO backend may be waking up from sleep — please retry in a few seconds.'
      );
    }
    throw new Error(
      err instanceof Error
        ? `Network error contacting backend: ${err.message}`
        : 'Unable to reach LEGEND AI STUDIO backend.'
    );
  } finally {
    window.clearTimeout(timer);
  }
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (typeof json?.detail === 'string') return json.detail;
      if (Array.isArray(json?.detail) && json.detail[0]?.msg) {
        return String(json.detail[0].msg);
      }
      if (json?.detail) return JSON.stringify(json.detail);
      if (typeof json?.error === 'string') return json.error;
      if (typeof json?.message === 'string') return json.message;
    }
    const text = await res.text().catch(() => '');
    if (text) return text.slice(0, 320);
  } catch {
    // ignore parse failure
  }
  return `${fallback} (HTTP ${res.status})`;
}

export async function fetchBackendHealth(): Promise<BackendHealthResponse> {
  const base = getBackendBaseUrl();
  const start = performance.now();
  const res = await fetchWithTimeout(`${base}/health`, {method: 'GET'}, 20000);
  const latencyMs = Math.round(performance.now() - start);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Health check failed'));
  }
  const data = await res.json();
  return {
    status: String(data.status || 'unknown'),
    chat: Boolean(data.chat),
    image_generation: Boolean(data.image_generation),
    latencyMs,
  };
}

export async function checkBackendRoot(): Promise<{ok: boolean; status: number; info: string}> {
  const base = getBackendBaseUrl();
  const res = await fetchWithTimeout(`${base}/`, {method: 'GET'}, 18000);
  const text = await res.text().catch(() => '');
  return {ok: res.ok, status: res.status, info: text.slice(0, 200)};
}

export async function fetchAvailableModels(): Promise<ModelsResponse> {
  const base = getBackendBaseUrl();
  const res = await fetchWithTimeout(`${base}/models`, {method: 'GET'}, 20000);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to fetch AI models'));
  }
  const data = await res.json();
  const models =
    Array.isArray(data.available_models) && data.available_models.length > 0
      ? data.available_models
      : FALLBACK_MODELS;
  return {
    available_models: models,
    default_model: data.default_model || models[0],
  };
}

export async function sendChatMessage(message: string, model: string): Promise<ChatResponse> {
  const base = getBackendBaseUrl();
  const res = await fetchWithTimeout(
    `${base}/chat`,
    {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({message, model}),
    },
    45000
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Chat request failed'));
  }
  const data = (await res.json()) as ChatResponse;
  if (data.error) throw new Error(data.error);
  if (data.detail) throw new Error(data.detail);
  if (!data.reply) {
    throw new Error('The AI backend returned an empty reply.');
  }
  return data;
}

export async function fetchImageStatus(): Promise<ImageStatusResponse> {
  const base = getBackendBaseUrl();
  const res = await fetchWithTimeout(`${base}/image/status`, {method: 'GET'}, 20000);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to fetch image provider status'));
  }
  return res.json();
}

export async function generateImageFromBackend(prompt: string): Promise<ImageGenerateResponse> {
  const trimmed = prompt.trim();
  if (!trimmed) {
    throw new Error('Please enter an image prompt first.');
  }
  const base = getBackendBaseUrl();
  const res = await fetchWithTimeout(
    `${base}/image/generate`,
    {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({prompt: trimmed}),
    },
    60000
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Image generation failed'));
  }
  const data = await res.json();
  const imageUrl = data.image_url || data.url || data.image;
  if (!imageUrl || typeof imageUrl !== 'string') {
    throw new Error('Backend responded without a valid image_url.');
  }
  return {
    image_url: imageUrl,
    model: data.model,
    provider: data.provider,
  };
}

export async function fetchVideoEditorStatus(): Promise<VideoEditorStatusResponse> {
  const base = getBackendBaseUrl();
  const res = await fetchWithTimeout(`${base}/video/editor/status`, {method: 'GET'}, 20000);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to fetch video editor status'));
  }
  return res.json();
}

export function validateVideoUploadFile(
  file: File,
  maxUploadMb = 100
): {valid: boolean; error?: string} {
  const allowedExt = /\.(mp4|mov|webm|mkv|avi|m4v)$/i;
  const isVideoMime = file.type.startsWith('video/');
  if (!isVideoMime && !allowedExt.test(file.name)) {
    return {
      valid: false,
      error: `Unsupported video format ("${file.name}"). Upload MP4, MOV, WebM, or MKV.`,
    };
  }
  if (file.size === 0) {
    return {valid: false, error: 'Selected video file is empty.'};
  }
  const maxBytes = maxUploadMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `Video exceeds the backend limit of ${maxUploadMb} MB.`,
    };
  }
  return {valid: true};
}

export async function autoEditVideoOnBackend(params: {
  video: File;
  prompt: string;
  model?: string;
}): Promise<{blob: Blob; fileName: string}> {
  const base = getBackendBaseUrl();
  const formData = new FormData();
  formData.append('video', params.video, params.video.name);
  formData.append('prompt', params.prompt.trim());
  if (params.model) {
    formData.append('model', params.model);
  }

  const res = await fetchWithTimeout(
    `${base}/video/auto-edit`,
    {
      method: 'POST',
      body: formData,
    },
    180000
  );

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'AI Auto Video Edit failed'));
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const json = await res.json().catch(() => ({}));
    throw new Error(
      json?.detail || json?.error || 'Backend returned JSON instead of an edited MP4 video.'
    );
  }

  const blob = await res.blob();
  if (!blob || blob.size < 100) {
    throw new Error('Backend returned an empty video response.');
  }

  return {
    blob,
    fileName: 'LEGEND_AI_AUTO_EDITED.mp4',
  };
}

export async function trimVideoOnBackend(
  videoFile: Blob,
  fileName: string,
  startSeconds: number,
  endSeconds: number
): Promise<Blob> {
  if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || endSeconds <= startSeconds) {
    throw new Error('End time must be greater than start time.');
  }

  const base = getBackendBaseUrl();
  const formData = new FormData();
  formData.append('video', videoFile, fileName);
  formData.append('start_seconds', String(startSeconds));
  formData.append('end_seconds', String(endSeconds));

  const res = await fetchWithTimeout(
    `${base}/video/trim`,
    {
      method: 'POST',
      body: formData,
    },
    120000
  );

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Server trim failed'));
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json?.detail || json?.error || 'Backend returned JSON instead of trimmed MP4.');
  }

  const blob = await res.blob();
  if (!blob || blob.size < 100) {
    throw new Error('Backend returned an empty trimmed video.');
  }
  return blob;
}
