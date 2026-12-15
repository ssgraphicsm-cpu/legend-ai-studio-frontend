import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  RefreshCw,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  autoEditVideoOnBackend,
  fetchVideoEditorStatus,
  trimVideoOnBackend,
  validateVideoUploadFile,
  VideoEditorStatusResponse,
} from '../services/legendApi';
import {processImportedFile} from '../services/mediaProcessor';
import {MediaItem, PlatformSection} from '../types/editor';
import {formatBytes} from '../utils/timecode';
import {useToast} from './ToastProvider';

interface AiAutoEditorViewProps {
  availableModels: string[];
  selectedModel: string;
  onSelectModel: (m: string) => void;
  initialInstruction?: string;
  onOpenInManualEditor: (opts: {
    fileName: string;
    mediaItem: MediaItem;
    blob: Blob;
    projectType: 'AI Auto Edit' | 'Video Trim';
  }) => Promise<void>;
  onNavigate: (sec: PlatformSection) => void;
}

const EXAMPLE_PROMPTS = [
  'Make my video cinematic.',
  'Improve colors and increase speed to 1.2x.',
  'Make my video black and white.',
  'Give my video a warm cinematic look.',
  'Mute audio and make colors vibrant.',
];

export const AiAutoEditorView: React.FC<AiAutoEditorViewProps> = ({
  availableModels,
  selectedModel,
  onSelectModel,
  initialInstruction,
  onOpenInManualEditor,
  onNavigate,
}) => {
  const {showToast} = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [modeTab, setModeTab] = useState<'auto-edit' | 'trim'>('auto-edit');
  const [editorStatus, setEditorStatus] = useState<VideoEditorStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);

  // Auto Edit state
  const [prompt, setPrompt] = useState(initialInstruction || 'Make my video cinematic.');
  const [processing, setProcessing] = useState(false);
  const [autoEditError, setAutoEditError] = useState<string | null>(null);
  const [editedUrl, setEditedUrl] = useState<string | null>(null);
  const [editedBlob, setEditedBlob] = useState<Blob | null>(null);

  // Manual Trim state
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(5);
  const [trimLoading, setTrimLoading] = useState(false);
  const [trimError, setTrimError] = useState<string | null>(null);
  const [trimmedUrl, setTrimmedUrl] = useState<string | null>(null);
  const [trimmedBlob, setTrimmedBlob] = useState<Blob | null>(null);

  const [openingManual, setOpeningManual] = useState(false);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const s = await fetchVideoEditorStatus();
      setEditorStatus(s);
    } catch {
      setEditorStatus(null);
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (initialInstruction) setPrompt(initialInstruction);
  }, [initialInstruction]);

  // Revoke object URLs safely when replaced or unmounted
  useEffect(() => {
    return () => {
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
    };
  }, [sourcePreviewUrl]);

  useEffect(() => {
    return () => {
      if (editedUrl) URL.revokeObjectURL(editedUrl);
    };
  }, [editedUrl]);

  useEffect(() => {
    return () => {
      if (trimmedUrl) URL.revokeObjectURL(trimmedUrl);
    };
  }, [trimmedUrl]);

  const maxUploadMb = editorStatus?.maximum_upload_mb || 100;

  const handleSelectVideo = (file: File) => {
    const check = validateVideoUploadFile(file, maxUploadMb);
    if (!check.valid) {
      const msg = check.error || 'Invalid video file.';
      setAutoEditError(msg);
      setTrimError(msg);
      showToast(msg, 'error');
      return;
    }

    setAutoEditError(null);
    setTrimError(null);
    setVideoFile(file);
    setSourcePreviewUrl(URL.createObjectURL(file));
    setEditedUrl(null);
    setEditedBlob(null);
    setTrimmedUrl(null);
    setTrimmedBlob(null);
  };

  const clearVideo = () => {
    setVideoFile(null);
    setSourcePreviewUrl(null);
    setEditedUrl(null);
    setEditedBlob(null);
    setTrimmedUrl(null);
    setTrimmedBlob(null);
  };

  const handleRunAutoEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoFile) {
      setAutoEditError('Please upload a video file first.');
      return;
    }
    if (!prompt.trim()) {
      setAutoEditError('Please enter an editing instruction.');
      return;
    }
    if (processing) return;

    setProcessing(true);
    setAutoEditError(null);
    setEditedUrl(null);
    setEditedBlob(null);

    try {
      const result = await autoEditVideoOnBackend({
        video: videoFile,
        prompt: prompt.trim(),
        model: selectedModel,
      });
      const objectUrl = URL.createObjectURL(result.blob);
      setEditedBlob(result.blob);
      setEditedUrl(objectUrl);
      showToast('AI Auto Edit completed! Preview and download your MP4.', 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Auto Edit failed.';
      setAutoEditError(message);
      showToast(message, 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleRunTrim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoFile) {
      setTrimError('Please upload a video file first.');
      return;
    }
    if (trimEnd <= trimStart) {
      setTrimError('End time must be greater than start time.');
      return;
    }
    if (trimLoading) return;

    setTrimLoading(true);
    setTrimError(null);
    setTrimmedUrl(null);
    setTrimmedBlob(null);

    try {
      const mp4Blob = await trimVideoOnBackend(videoFile, videoFile.name, trimStart, trimEnd);
      const objectUrl = URL.createObjectURL(mp4Blob);
      setTrimmedBlob(mp4Blob);
      setTrimmedUrl(objectUrl);
      showToast('Video trimmed cleanly!', 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Video trim failed.';
      setTrimError(message);
      showToast(message, 'error');
    } finally {
      setTrimLoading(false);
    }
  };

  const handleSendToManualEditor = async (blob: Blob, name: string, type: 'AI Auto Edit' | 'Video Trim') => {
    if (openingManual) return;
    setOpeningManual(true);
    try {
      const file = new File([blob], name, {type: 'video/mp4'});
      const processed = await processImportedFile(file);
      await onOpenInManualEditor({
        fileName: name,
        mediaItem: processed.item,
        blob: processed.blob,
        projectType: type,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open in Manual Editor.', 'error');
    } finally {
      setOpeningManual(false);
    }
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f) handleSelectVideo(f);
      }}
      className="flex-1 overflow-y-auto bg-[#0B1020] p-5 sm:p-8 pb-24 md:pb-10"
    >
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header & Live Status */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#38BDF8]" />
              <span>AI Video Editor</span>
            </h1>
            <p className="text-xs text-[#94A3B8] mt-1">
              Connected to POST /video/auto-edit and POST /video/trim on LEGEND AI STUDIO backend.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#111827] rounded-lg border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setModeTab('auto-edit')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  modeTab === 'auto-edit' ? 'bg-[#172033] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>AI Auto Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setModeTab('trim')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  modeTab === 'trim' ? 'bg-[#172033] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Scissors className="w-3.5 h-3.5 text-[#6366F1]" />
                <span>Video Trim</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('editor')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#172033] hover:bg-[#1F2B44] border border-white/[0.08] text-xs font-medium text-white"
            >
              <Sliders className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Manual Editor</span>
            </button>
          </div>
        </div>

        {/* Live Backend Limits Strip */}
        <div className="px-4 py-2.5 rounded-xl bg-[#111827] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs">
          {statusLoading ? (
            <span className="inline-flex items-center gap-1.5 text-[#94A3B8]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38BDF8]" />
              <span>Checking /video/editor/status...</span>
            </span>
          ) : editorStatus ? (
            <div className="flex flex-wrap items-center gap-3 text-[#94A3B8] font-mono-tabular">
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span className="capitalize">Status: {editorStatus.status}</span>
              </span>
              <span>·</span>
              <span>Max Upload: {editorStatus.maximum_upload_mb} MB</span>
              <span>·</span>
              <span>Max Duration: {editorStatus.maximum_duration_seconds}s</span>
              {editorStatus.features?.length > 0 && (
                <>
                  <span>·</span>
                  <span className="text-slate-300 font-sans">
                    {editorStatus.features.join(' · ')}
                  </span>
                </>
              )}
            </div>
          ) : (
            <span className="text-amber-300">
              Video editor status unavailable right now (default limit 100 MB).
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="p-1 rounded hover:bg-[#172033] text-[#94A3B8] hover:text-white"
            title="Refresh video editor status"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*,.mp4,.mov,.webm,.mkv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleSelectVideo(f);
            e.target.value = '';
          }}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Video Upload + Operation Form */}
          <div className="lg:col-span-6 bg-[#172033] border border-white/[0.08] rounded-2xl p-5 space-y-5">
            {/* Upload / Preview */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">1. Upload Video</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] hover:bg-[#1E2942] border border-white/[0.08] text-xs font-medium text-white"
                >
                  <Upload className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>{videoFile ? 'Change Video' : 'Select Video'}</span>
                </button>
              </div>

              {!videoFile || !sourcePreviewUrl ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-10 px-4 rounded-xl border border-dashed border-white/15 hover:border-[#6366F1] bg-[#0B1020] flex flex-col items-center justify-center gap-2 text-center transition-colors"
                >
                  <Film className="w-7 h-7 text-[#38BDF8]" />
                  <span className="text-xs font-medium text-white">
                    Drag & drop MP4, MOV, WebM, or MKV here
                  </span>
                  <span className="text-[11px] text-[#94A3B8] font-mono-tabular">
                    Maximum upload size: {maxUploadMb} MB
                  </span>
                </button>
              ) : (
                <div className="rounded-xl overflow-hidden bg-[#0B1020] border border-white/[0.08]">
                  <video src={sourcePreviewUrl} controls className="w-full max-h-52 bg-black" />
                  <div className="px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{videoFile.name}</div>
                      <div className="text-[11px] text-[#94A3B8] font-mono-tabular">
                        {formatBytes(videoFile.size)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={clearVideo}
                      className="p-1.5 rounded-lg text-[#94A3B8] hover:text-rose-300 hover:bg-rose-500/10"
                      title="Remove video"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {modeTab === 'auto-edit' ? (
              <form onSubmit={handleRunAutoEdit} className="space-y-4">
                <div>
                  <label htmlFor="auto-edit-model" className="block text-xs font-semibold text-white mb-1.5">
                    2. AI Model
                  </label>
                  <select
                    id="auto-edit-model"
                    value={selectedModel}
                    onChange={(e) => onSelectModel(e.target.value)}
                    className="w-full bg-[#0B1020] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white"
                  >
                    {availableModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label htmlFor="auto-edit-prompt" className="block text-xs font-semibold text-white">
                    3. Editing Prompt
                  </label>
                  <textarea
                    id="auto-edit-prompt"
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder='e.g. "Make my video cinematic."'
                    className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl p-3 text-sm text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#6366F1]"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {EXAMPLE_PROMPTS.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => setPrompt(ex)}
                        className="px-2.5 py-1 rounded-md bg-[#111827] hover:bg-[#1E2942] border border-white/[0.06] text-[11px] text-slate-200 transition-colors"
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>

                {autoEditError && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{autoEditError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!videoFile || !prompt.trim() || processing}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40 transition-colors"
                >
                  {processing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Auto-Editing on Server...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Auto Edit</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRunTrim} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="trim-start" className="block text-xs font-semibold text-white mb-1.5">
                      Start Seconds
                    </label>
                    <input
                      id="trim-start"
                      type="number"
                      min={0}
                      step={0.1}
                      value={trimStart}
                      onChange={(e) => setTrimStart(Math.max(0, Number(e.target.value)))}
                      className="w-full bg-[#0B1020] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="trim-end" className="block text-xs font-semibold text-white mb-1.5">
                      End Seconds
                    </label>
                    <input
                      id="trim-end"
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
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{trimError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!videoFile || trimLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40 transition-colors"
                >
                  {trimLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Trimming MP4 on Server...</span>
                    </>
                  ) : (
                    <>
                      <Scissors className="w-4 h-4" />
                      <span>Trim Video</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          {/* Right: Output MP4 Preview & Download */}
          <div className="lg:col-span-6 bg-[#172033] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-4">
            {modeTab === 'auto-edit' ? (
              editedUrl && editedBlob ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Edited MP4 Ready</span>
                    </div>
                    <span className="text-[11px] text-[#94A3B8] font-mono-tabular">
                      {formatBytes(editedBlob.size)}
                    </span>
                  </div>

                  <div className="rounded-xl overflow-hidden bg-black border border-white/[0.08]">
                    <video src={editedUrl} controls className="w-full max-h-[360px]" />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={editedUrl}
                      download="LEGEND_AI_AUTO_EDITED.mp4"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-white text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download MP4</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        void handleSendToManualEditor(
                          editedBlob,
                          'LEGEND_AI_AUTO_EDITED.mp4',
                          'AI Auto Edit'
                        )
                      }
                      disabled={openingManual}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111827] hover:bg-[#1E2942] border border-white/[0.08] text-white text-xs font-medium"
                    >
                      <Sliders className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>{openingManual ? 'Loading...' : 'Open in Manual Editor'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 min-h-[340px] rounded-xl bg-[#0B1020] border border-dashed border-white/15 flex flex-col items-center justify-center text-center p-6 space-y-3">
                  {processing ? (
                    <>
                      <Loader2 className="w-8 h-8 animate-spin text-[#38BDF8]" />
                      <div className="text-sm font-medium text-white">
                        Processing video on LEGEND AI STUDIO backend...
                      </div>
                      <p className="text-xs text-[#94A3B8] max-w-sm">
                        Waiting for the edited MP4 response from POST /video/auto-edit.
                      </p>
                    </>
                  ) : (
                    <>
                      <Film className="w-9 h-9 text-slate-600" />
                      <div className="text-sm font-medium text-white">Edited MP4 Preview</div>
                      <p className="text-xs text-[#94A3B8] max-w-sm leading-relaxed">
                        Upload a video on the left, enter an instruction such as "Make my video cinematic.", and click Auto Edit to render and preview your MP4.
                      </p>
                    </>
                  )}
                </div>
              )
            ) : trimmedUrl && trimmedBlob ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Trimmed MP4 Ready</span>
                  </div>
                  <span className="text-[11px] text-[#94A3B8] font-mono-tabular">
                    {formatBytes(trimmedBlob.size)} · {trimStart}s → {trimEnd}s
                  </span>
                </div>

                <div className="rounded-xl overflow-hidden bg-black border border-white/[0.08]">
                  <video src={trimmedUrl} controls className="w-full max-h-[360px]" />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={trimmedUrl}
                    download={`LEGEND_AI_TRIM_${trimStart}s_${trimEnd}s.mp4`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-white text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Trimmed MP4</span>
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      void handleSendToManualEditor(
                        trimmedBlob,
                        `LEGEND_AI_TRIM_${trimStart}s_${trimEnd}s.mp4`,
                        'Video Trim'
                      )
                    }
                    disabled={openingManual}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111827] hover:bg-[#1E2942] border border-white/[0.08] text-white text-xs font-medium"
                  >
                    <Sliders className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>{openingManual ? 'Loading...' : 'Open in Manual Editor'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-[340px] rounded-xl bg-[#0B1020] border border-dashed border-white/15 flex flex-col items-center justify-center text-center p-6 space-y-3">
                {trimLoading ? (
                  <>
                    <Loader2 className="w-8 h-8 animate-spin text-[#38BDF8]" />
                    <div className="text-sm font-medium text-white">Trimming video on server...</div>
                  </>
                ) : (
                  <>
                    <Scissors className="w-9 h-9 text-slate-600" />
                    <div className="text-sm font-medium text-white">Trimmed MP4 Preview</div>
                    <p className="text-xs text-[#94A3B8] max-w-sm leading-relaxed">
                      Upload a video, set exact Start Seconds and End Seconds, and click Trim Video to cut cleanly via POST /video/trim.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
