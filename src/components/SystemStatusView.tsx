import React, {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Film,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import {
  BackendHealthResponse,
  fetchAvailableModels,
  fetchBackendHealth,
  fetchImageStatus,
  fetchVideoEditorStatus,
  getBackendBaseUrl,
  ImageStatusResponse,
  ModelsResponse,
  VideoEditorStatusResponse,
} from '../services/legendApi';

export const SystemStatusView: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<BackendHealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [models, setModels] = useState<ModelsResponse | null>(null);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [imageStatus, setImageStatus] = useState<ImageStatusResponse | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const [videoStatus, setVideoStatus] = useState<VideoEditorStatusResponse | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);

  const loadAllStatuses = useCallback(async () => {
    setLoading(true);
    setHealthError(null);
    setModelsError(null);
    setImageError(null);
    setVideoError(null);

    await Promise.all([
      fetchBackendHealth()
        .then(setHealth)
        .catch((err) => {
          setHealth(null);
          setHealthError(err instanceof Error ? err.message : 'Health check failed.');
        }),
      fetchAvailableModels()
        .then(setModels)
        .catch((err) => {
          setModels(null);
          setModelsError(err instanceof Error ? err.message : 'Model list unavailable.');
        }),
      fetchImageStatus()
        .then(setImageStatus)
        .catch((err) => {
          setImageStatus(null);
          setImageError(err instanceof Error ? err.message : 'Image status unavailable.');
        }),
      fetchVideoEditorStatus()
        .then(setVideoStatus)
        .catch((err) => {
          setVideoStatus(null);
          setVideoError(err instanceof Error ? err.message : 'Video editor status unavailable.');
        }),
    ]);

    setLastCheckedAt(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAllStatuses();
  }, [loadAllStatuses]);

  const backendUrl = getBackendBaseUrl();

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B1020] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-sky-400" />
              <span>API Health & System Status</span>
            </h1>
            <p className="text-xs text-[#94A3B8] mt-1">
              Live status reported directly by{' '}
              <span className="font-mono-tabular text-sky-300">{backendUrl}</span>
              {lastCheckedAt ? ` · Checked ${new Date(lastCheckedAt).toLocaleTimeString()}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAllStatuses()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#172033] hover:bg-[#1E2942] border border-white/[0.08] text-xs font-semibold text-white disabled:opacity-50 transition-colors"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
            )}
            <span>{loading ? 'Checking Endpoints...' : 'Refresh Status'}</span>
          </button>
        </div>

        {(healthError || modelsError || imageError || videoError) && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-100 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              One or more endpoints did not respond immediately. Free-tier cloud servers can take 15–30 seconds to wake from sleep — click Refresh Status to retry.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Backend Health */}
          <div className="p-5 rounded-xl bg-[#172033] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Cpu className="w-4 h-4 text-indigo-400" />
                <span>Backend Connection (/health)</span>
              </div>
              {health ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span className="capitalize">{health.status}</span>
                </span>
              ) : healthError ? (
                <span className="text-xs font-medium text-rose-300">Unavailable</span>
              ) : (
                <span className="text-xs text-[#94A3B8]">Checking...</span>
              )}
            </div>

            {healthError ? (
              <p className="text-xs text-rose-200">{healthError}</p>
            ) : health ? (
              <div className="space-y-1.5 text-xs text-[#94A3B8] font-mono-tabular">
                <div className="flex justify-between">
                  <span>Chat Service</span>
                  <span className={health.chat ? 'text-emerald-400' : 'text-rose-300'}>
                    {health.chat ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Image Endpoint</span>
                  <span className={health.image_generation ? 'text-emerald-400' : 'text-rose-300'}>
                    {health.image_generation ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                {typeof health.latencyMs === 'number' && (
                  <div className="flex justify-between">
                    <span>Response Time</span>
                    <span className="text-white">{health.latencyMs} ms</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-14 animate-pulse rounded-lg bg-[#111827]" />
            )}
          </div>

          {/* Chat Models */}
          <div className="p-5 rounded-xl bg-[#172033] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <MessageSquare className="w-4 h-4 text-sky-400" />
                <span>Chat Models (/models)</span>
              </div>
              {models ? (
                <span className="text-xs font-mono-tabular text-emerald-400">
                  {models.available_models.length} models ready
                </span>
              ) : modelsError ? (
                <span className="text-xs text-rose-300">Error</span>
              ) : (
                <span className="text-xs text-[#94A3B8]">Checking...</span>
              )}
            </div>

            {modelsError ? (
              <p className="text-xs text-rose-200">{modelsError}</p>
            ) : models ? (
              <div className="space-y-1.5 text-xs">
                <div className="text-[#94A3B8]">
                  Default:{' '}
                  <span className="font-mono-tabular text-white">{models.default_model || 'N/A'}</span>
                </div>
                <div className="text-[#94A3B8] font-mono-tabular space-y-1">
                  {models.available_models.map((m) => (
                    <div key={m} className="text-slate-200">
                      • {m}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-14 animate-pulse rounded-lg bg-[#111827]" />
            )}
          </div>

          {/* Image Provider Status */}
          <div className="p-5 rounded-xl bg-[#172033] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ImageIcon className="w-4 h-4 text-indigo-400" />
                <span>Image Provider (/image/status)</span>
              </div>
              {imageStatus ? (
                <span
                  className={`text-xs font-medium capitalize ${
                    imageStatus.configured && imageStatus.status === 'ready'
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }`}
                >
                  {imageStatus.status}
                </span>
              ) : imageError ? (
                <span className="text-xs text-rose-300">Error</span>
              ) : (
                <span className="text-xs text-[#94A3B8]">Checking...</span>
              )}
            </div>

            {imageError ? (
              <p className="text-xs text-rose-200">{imageError}</p>
            ) : imageStatus ? (
              <div className="space-y-1.5 text-xs text-[#94A3B8] font-mono-tabular">
                <div className="flex justify-between gap-2">
                  <span>Provider</span>
                  <span className="text-white text-right">{imageStatus.provider}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Model</span>
                  <span className="text-sky-300 text-right truncate">{imageStatus.model}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Configured</span>
                  <span className={imageStatus.configured ? 'text-emerald-400' : 'text-amber-300'}>
                    {imageStatus.configured ? 'Yes' : 'No'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="h-14 animate-pulse rounded-lg bg-[#111827]" />
            )}
          </div>

          {/* Video Editor Status */}
          <div className="p-5 rounded-xl bg-[#172033] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Film className="w-4 h-4 text-sky-400" />
                <span>Video Editor (/video/editor/status)</span>
              </div>
              {videoStatus ? (
                <span className="text-xs font-medium text-emerald-400 capitalize">
                  {videoStatus.status}
                </span>
              ) : videoError ? (
                <span className="text-xs text-rose-300">Error</span>
              ) : (
                <span className="text-xs text-[#94A3B8]">Checking...</span>
              )}
            </div>

            {videoError ? (
              <p className="text-xs text-rose-200">{videoError}</p>
            ) : videoStatus ? (
              <div className="space-y-2 text-xs text-[#94A3B8]">
                <div className="grid grid-cols-2 gap-2 font-mono-tabular">
                  <div>
                    Auto Edit:{' '}
                    <span className={videoStatus.auto_edit ? 'text-emerald-400' : 'text-slate-400'}>
                      {videoStatus.auto_edit ? 'Ready' : 'Off'}
                    </span>
                  </div>
                  <div>
                    Server Manual:{' '}
                    <span className={videoStatus.manual_edit ? 'text-emerald-400' : 'text-amber-300'}>
                      {videoStatus.manual_edit ? 'Ready' : 'Trim + Auto-Edit'}
                    </span>
                  </div>
                  <div>
                    Max Size: <span className="text-white">{videoStatus.maximum_upload_mb} MB</span>
                  </div>
                  <div>
                    Max Length:{' '}
                    <span className="text-white">{videoStatus.maximum_duration_seconds}s</span>
                  </div>
                </div>
                {videoStatus.features?.length > 0 && (
                  <div className="pt-2 border-t border-white/[0.06] text-[11px] text-slate-300">
                    Supported: {videoStatus.features.join(' · ')}
                  </div>
                )}
              </div>
            ) : (
              <div className="h-14 animate-pulse rounded-lg bg-[#111827]" />
            )}
          </div>
        </div>

        {/* Honest Platform Capability Matrix */}
        <section className="p-5 rounded-xl bg-[#172033] border border-white/[0.08] space-y-3">
          <h2 className="text-sm font-semibold text-white">Platform Integration Summary</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1">
              <div className="font-medium text-emerald-400">Connected Live</div>
              <p className="text-[#94A3B8] leading-relaxed">
                AI Chat (/chat), Model Selection (/models), AI Auto Video Editor (/video/auto-edit), Video Trimming (/video/trim), and Cloudflare Image Status (/image/status).
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-medium text-sky-400">Prepared (Provider Pending)</div>
              <p className="text-[#94A3B8] leading-relaxed">
                AI Video Generator (Text-to-Video & Image-to-Video) and Cloud Account Authentication / Server Database Sync.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-medium text-amber-300">Browser Local Storage</div>
              <p className="text-[#94A3B8] leading-relaxed">
                Projects metadata, media blobs (IndexedDB), and conversation history stay privately on your device until a server database is added.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
