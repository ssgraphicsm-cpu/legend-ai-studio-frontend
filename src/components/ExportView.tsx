import React, {useEffect, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Scissors,
  Server,
  Sparkles,
} from 'lucide-react';
import {ExportFps, ExportResolution, MediaItem, Project} from '../types/editor';
import {exportProjectToMp4, ExportProgressInfo} from '../services/ffmpegExporter';
import {
  autoEditVideoOnBackend,
  getBackendBaseUrl,
  trimVideoOnBackend,
} from '../services/legendApi';
import {loadMediaBlob} from '../services/storage';
import {formatBytes, formatDurationCompact, getAspectDimensions} from '../utils/timecode';
import {useToast} from './ToastProvider';

interface ExportViewProps {
  project: Project;
  selectedModel: string;
  onUpdateProjectMeta: (patch: Partial<Pick<Project, 'resolution' | 'fps'>>) => void;
  onBackToEditor: () => void;
}

export const ExportView: React.FC<ExportViewProps> = ({
  project,
  selectedModel,
  onUpdateProjectMeta,
  onBackToEditor,
}) => {
  const {showToast} = useToast();
  const [exportMode, setExportMode] = useState<'backend-auto' | 'backend-trim' | 'full'>(
    'backend-auto'
  );
  const [resolution, setResolution] = useState<ExportResolution>(project.resolution || '1080p');
  const [fps, setFps] = useState<ExportFps>(project.fps || 30);

  // Full FFmpeg.wasm local export state
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgressInfo | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportedSize, setExportedSize] = useState<number>(0);

  // Backend Auto-Edit / Trim state
  const videoMediaItems: MediaItem[] = project.media.filter((m) => m.type === 'video');
  const [selectedMediaId, setSelectedMediaId] = useState<string>(videoMediaItems[0]?.id || '');
  const [directFile, setDirectFile] = useState<File | null>(null);
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(5);
  const [trimLoading, setTrimLoading] = useState(false);
  const [trimError, setTrimError] = useState<string | null>(null);
  const [trimmedUrl, setTrimmedUrl] = useState<string | null>(null);
  const [trimmedSize, setTrimmedSize] = useState<number>(0);

  const [backendEditLoading, setBackendEditLoading] = useState(false);
  const [backendEditError, setBackendEditError] = useState<string | null>(null);
  const [backendEditUrl, setBackendEditUrl] = useState<string | null>(null);
  const [backendEditSize, setBackendEditSize] = useState<number>(0);

  useEffect(() => {
    return () => {
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
    };
  }, [exportedUrl]);

  useEffect(() => {
    return () => {
      if (trimmedUrl) URL.revokeObjectURL(trimmedUrl);
    };
  }, [trimmedUrl]);

  useEffect(() => {
    return () => {
      if (backendEditUrl) URL.revokeObjectURL(backendEditUrl);
    };
  }, [backendEditUrl]);

  const dims = getAspectDimensions(project.aspectRatio, resolution);
  const totalDuration = project.clips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);

  // Build an accurate prompt reflecting timeline clip settings (color preset, speed, audio mute)
  const buildBackendEditPrompt = (): string => {
    const primaryClip = project.clips.find((c) => c.type === 'video');
    if (!primaryClip) return 'Make my video cinematic.';
    const parts: string[] = [];
    if (primaryClip.filterPreset === 'cinematic') parts.push('Make my video cinematic');
    else if (primaryClip.filterPreset === 'vivid') parts.push('Make colors vibrant');
    else if (primaryClip.filterPreset === 'noir') parts.push('Make my video black and white');
    else if (primaryClip.filterPreset === 'warm') parts.push('Give my video a warm look');
    else parts.push('Enhance video colors cleanly');

    if (primaryClip.speed !== 1) parts.push(`set speed to ${primaryClip.speed}x`);
    if (primaryClip.volume === 0) parts.push('mute audio');
    return `${parts.join(' and ')}.`;
  };

  const resolveSourceVideo = async (): Promise<{file: File; name: string} | null> => {
    if (directFile) {
      return {file: directFile, name: directFile.name};
    }
    if (selectedMediaId) {
      const blob = await loadMediaBlob(selectedMediaId);
      const item = videoMediaItems.find((m) => m.id === selectedMediaId);
      if (blob) {
        const name = item?.name || 'input.mp4';
        return {
          file: new File([blob], name, {type: blob.type || 'video/mp4'}),
          name,
        };
      }
    }
    return null;
  };

  const handleBackendAutoExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (backendEditLoading) return;
    setBackendEditError(null);
    const source = await resolveSourceVideo();
    if (!source) {
      setBackendEditError('Select a video from your library or upload one to export via backend.');
      return;
    }

    setBackendEditLoading(true);
    setBackendEditUrl(null);
    try {
      const result = await autoEditVideoOnBackend({
        video: source.file,
        prompt: buildBackendEditPrompt(),
        model: selectedModel,
      });
      setBackendEditUrl(URL.createObjectURL(result.blob));
      setBackendEditSize(result.blob.size);
      showToast('Server MP4 export completed!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backend MP4 export failed.';
      setBackendEditError(msg);
      showToast(msg, 'error');
    } finally {
      setBackendEditLoading(false);
    }
  };

  const handleBackendTrim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (trimLoading) return;
    setTrimError(null);

    if (trimEnd <= trimStart) {
      setTrimError('End time must be greater than start time.');
      return;
    }

    const source = await resolveSourceVideo();
    if (!source) {
      setTrimError('Select an imported video or upload a video file to trim.');
      return;
    }

    setTrimLoading(true);
    setTrimmedUrl(null);
    try {
      const mp4Blob = await trimVideoOnBackend(source.file, source.name, trimStart, trimEnd);
      setTrimmedUrl(URL.createObjectURL(mp4Blob));
      setTrimmedSize(mp4Blob.size);
      showToast('Server video trim completed!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backend video trim failed.';
      setTrimError(msg);
      showToast(msg, 'error');
    } finally {
      setTrimLoading(false);
    }
  };

  const handleFullExport = async () => {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    setExportedUrl(null);
    onUpdateProjectMeta({resolution, fps});

    try {
      const blob = await exportProjectToMp4(project, resolution, fps, setProgress);
      setExportedUrl(URL.createObjectURL(blob));
      setExportedSize(blob.size);
      setProgress({
        phase: 'finalizing',
        percent: 100,
        message: 'MP4 export completed and ready to download.',
      });
      showToast('Local MP4 render completed!', 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'MP4 export failed. Try Server Auto-Edit or Server Trim.';
      setExportError(msg);
      setProgress(null);
      showToast(msg, 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B1020] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold text-white">Export MP4</h1>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Project: {project.name} · {project.aspectRatio} · {formatDurationCompact(totalDuration)}
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToEditor}
            className="px-3.5 py-1.5 rounded-lg bg-[#172033] hover:bg-[#1F2B44] border border-white/[0.08] text-xs font-medium text-white"
          >
            Back to Editor
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setExportMode('backend-auto')}
            className={`p-4 rounded-xl border text-left transition-colors ${
              exportMode === 'backend-auto'
                ? 'bg-[#172033] border-[#6366F1] text-white'
                : 'bg-[#111827] border-white/[0.08] text-slate-300 hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Sparkles className="w-4 h-4 text-[#38BDF8]" />
              <span>Server AI Auto-Edit MP4</span>
            </div>
            <p className="text-[11px] text-[#94A3B8] mt-1">
              Applies color, speed, and mute via POST /video/auto-edit.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setExportMode('backend-trim')}
            className={`p-4 rounded-xl border text-left transition-colors ${
              exportMode === 'backend-trim'
                ? 'bg-[#172033] border-[#6366F1] text-white'
                : 'bg-[#111827] border-white/[0.08] text-slate-300 hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Server className="w-4 h-4 text-[#38BDF8]" />
              <span>Server Video Trim</span>
            </div>
            <p className="text-[11px] text-[#94A3B8] mt-1">
              Trims between start & end seconds via POST /video/trim.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setExportMode('full')}
            className={`p-4 rounded-xl border text-left transition-colors ${
              exportMode === 'full'
                ? 'bg-[#172033] border-[#6366F1] text-white'
                : 'bg-[#111827] border-white/[0.08] text-slate-300 hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Film className="w-4 h-4 text-[#6366F1]" />
              <span>Browser FFmpeg Export</span>
            </div>
            <p className="text-[11px] text-[#94A3B8] mt-1">
              Renders edited timeline locally in browser to MP4.
            </p>
          </button>
        </div>

        {(exportMode === 'backend-auto' || exportMode === 'backend-trim') && (
          <div className="bg-[#172033] border border-white/[0.08] rounded-2xl p-6 space-y-5">
            <div className="text-xs text-[#94A3B8]">
              Backend URL: <span className="font-mono-tabular text-[#38BDF8]">{getBackendBaseUrl()}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Select Imported Video
                </label>
                <select
                  value={selectedMediaId}
                  onChange={(e) => {
                    setSelectedMediaId(e.target.value);
                    setDirectFile(null);
                    const found = videoMediaItems.find((m) => m.id === e.target.value);
                    if (found) {
                      setTrimStart(0);
                      setTrimEnd(Math.max(1, Math.round(found.duration * 10) / 10));
                    }
                  }}
                  className="w-full bg-[#0B1020] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white"
                >
                  <option value="">-- Choose from Media Library --</option>
                  {videoMediaItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.duration.toFixed(1)}s)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Or Upload Video File
                </label>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setDirectFile(f);
                    if (f) setSelectedMediaId('');
                  }}
                  className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#111827] file:text-white hover:file:bg-[#1F2B44]"
                />
              </div>
            </div>

            {exportMode === 'backend-auto' ? (
              <form onSubmit={handleBackendAutoExport} className="space-y-4">
                <div className="p-3 rounded-xl bg-[#0B1020] border border-white/[0.08] text-xs text-slate-300">
                  Derived Timeline Instruction:{' '}
                  <span className="text-white font-medium">"{buildBackendEditPrompt()}"</span>
                </div>

                {backendEditError && (
                  <div className="p-3.5 rounded-lg bg-rose-500/15 border border-rose-500/35 flex items-start gap-2.5 text-xs text-rose-200">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{backendEditError}</span>
                  </div>
                )}

                {backendEditUrl && (
                  <div className="space-y-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/35">
                    <video src={backendEditUrl} controls className="w-full max-h-64 rounded bg-black" />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-emerald-300 font-mono-tabular">
                        {formatBytes(backendEditSize)} · MP4
                      </span>
                      <a
                        href={backendEditUrl}
                        download="LEGEND_AI_AUTO_EDITED.mp4"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-white text-xs font-semibold"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download MP4</span>
                      </a>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={backendEditLoading}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-40"
                  >
                    {backendEditLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>{backendEditLoading ? 'Exporting on Server...' : 'Export via Backend'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleBackendTrim} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Start Seconds
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={trimStart}
                      onChange={(e) => setTrimStart(Math.max(0, Number(e.target.value)))}
                      className="w-full bg-[#0B1020] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      End Seconds
                    </label>
                    <input
                      type="number"
                      min={0.1}
                      step={0.1}
                      value={trimEnd}
                      onChange={(e) => setTrimEnd(Math.max(0.1, Number(e.target.value)))}
                      className="w-full bg-[#0B1020] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white font-mono-tabular"
                    />
                  </div>
                </div>

                {trimError && (
                  <div className="p-3.5 rounded-lg bg-rose-500/15 border border-rose-500/35 flex items-start gap-2.5 text-xs text-rose-200">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{trimError}</span>
                  </div>
                )}

                {trimmedUrl && (
                  <div className="space-y-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/35">
                    <video src={trimmedUrl} controls className="w-full max-h-64 rounded bg-black" />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-emerald-300 font-mono-tabular">
                        {formatBytes(trimmedSize)} · MP4
                      </span>
                      <a
                        href={trimmedUrl}
                        download={`LEGEND_AI_TRIM_${trimStart}s_${trimEnd}s.mp4`}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-white text-xs font-semibold"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download Trimmed MP4</span>
                      </a>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={trimLoading}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-40"
                  >
                    {trimLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Scissors className="w-4 h-4" />
                    )}
                    <span>{trimLoading ? 'Trimming on Server...' : 'Trim Video on Server'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {exportMode === 'full' && (
          <div className="bg-[#172033] border border-white/[0.08] rounded-2xl p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Format</label>
                <div className="px-3 py-2 rounded-lg bg-[#0B1020] border border-white/[0.08] text-sm text-white font-mono-tabular">
                  MP4 (H.264 / AAC)
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Resolution
                </label>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as ExportResolution)}
                  disabled={exporting}
                  className="w-full bg-[#0B1020] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white"
                >
                  <option value="720p">720p HD</option>
                  <option value="1080p">1080p Full HD</option>
                  <option value="1440p">1440p QHD</option>
                  <option value="4k">4K UHD (max 45s in browser)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Frame Rate
                </label>
                <select
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value) as ExportFps)}
                  disabled={exporting}
                  className="w-full bg-[#0B1020] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white font-mono-tabular"
                >
                  <option value={24}>24 FPS</option>
                  <option value={30}>30 FPS</option>
                  <option value={60}>60 FPS</option>
                </select>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1020] border border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 font-mono-tabular">
              <span>
                Canvas: {dims.width} × {dims.height} ({project.aspectRatio})
              </span>
              <span>
                Clips: {project.clips.length} · Duration: {totalDuration.toFixed(1)}s
              </span>
            </div>

            {progress && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200">{progress.message}</span>
                  <span className="font-mono-tabular text-[#38BDF8]">{progress.percent}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#0B1020] overflow-hidden border border-white/[0.06]">
                  <div
                    style={{width: `${progress.percent}%`}}
                    className="h-full bg-gradient-to-r from-[#6366F1] to-[#38BDF8] transition-all duration-200"
                  />
                </div>
              </div>
            )}

            {exportError && (
              <div className="p-3.5 rounded-lg bg-rose-500/15 border border-rose-500/35 flex items-start gap-2.5 text-xs text-rose-200">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{exportError}</span>
              </div>
            )}

            {exportedUrl && (
              <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <div className="font-semibold">MP4 Ready</div>
                    <div className="text-emerald-300/80 font-mono-tabular">
                      {formatBytes(exportedSize)} · {dims.width}×{dims.height} @ {fps} FPS
                    </div>
                  </div>
                </div>
                <a
                  href={exportedUrl}
                  download={`${project.name.replace(/[^a-z0-9-_]+/gi, '_')}_${resolution}.mp4`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download MP4</span>
                </a>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleFullExport}
                disabled={exporting || project.clips.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-40 transition-all"
              >
                {exporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{exporting ? 'Rendering MP4...' : 'Render Local MP4'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
