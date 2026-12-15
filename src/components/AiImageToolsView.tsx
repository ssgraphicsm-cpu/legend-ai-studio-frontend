import React, {useCallback, useEffect, useState} from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eraser,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Wand2,
} from 'lucide-react';
import {
  fetchImageStatus,
  generateImageFromBackend,
  ImageStatusResponse,
} from '../services/legendApi';
import {processImportedFile} from '../services/mediaProcessor';
import {MediaItem, SavedImageItem} from '../types/editor';
import {useToast} from './ToastProvider';

interface AiImageToolsViewProps {
  savedImages: SavedImageItem[];
  onSaveImageRecord: (item: SavedImageItem) => Promise<void>;
  onDeleteImageRecord: (id: string) => Promise<void>;
  onAddToMediaLibrary: (item: MediaItem, blob: Blob) => void;
}

const PROMPT_IDEAS = [
  'Minimalist architectural workspace at night with warm desk lamp and soft blue rim light',
  'Macro studio product shot of brushed anodized aluminum headphones on dark slate',
  'Cinematic wide mountain valley at dawn with low atmospheric mist and crisp light',
  'Clean isometric 3D studio render of a futuristic camera lens on dark obsidian',
];

export const AiImageToolsView: React.FC<AiImageToolsViewProps> = ({
  savedImages,
  onSaveImageRecord,
  onDeleteImageRecord,
  onAddToMediaLibrary,
}) => {
  const {showToast} = useToast();
  const [status, setStatus] = useState<ImageStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await fetchImageStatus();
      setStatus(res);
    } catch (err) {
      setStatus(null);
      setStatusError(err instanceof Error ? err.message : 'Unable to check /image/status.');
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('Please enter a prompt to generate an image.');
      return;
    }
    if (generating) return;

    setGenerating(true);
    setError(null);
    setImageUrl(null);
    try {
      const res = await generateImageFromBackend(trimmed);
      setImageUrl(res.image_url);
      showToast('Image generated successfully!', 'success');

      await onSaveImageRecord({
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: trimmed.slice(0, 80),
        prompt: trimmed,
        kind: 'generated',
        analysisText: `Generated via ${status?.provider || 'Cloudflare Workers AI'} (${status?.model || 'FLUX.1 Schnell'})`,
        imageDataUrl: res.image_url.length < 320000 ? res.image_url : undefined,
        createdAt: Date.now(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Image generation failed.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyPrompt = () => {
    if (!prompt.trim()) return;
    navigator.clipboard?.writeText(prompt);
    setCopiedPrompt(true);
    showToast('Prompt copied.', 'success');
    window.setTimeout(() => setCopiedPrompt(false), 1500);
  };

  const handleSaveToMedia = async () => {
    if (!imageUrl) return;
    try {
      const res = await fetch(imageUrl);
      const blob = await res.blob();
      const file = new File([blob], `LEGEND_AI_IMAGE_${Date.now()}.png`, {
        type: blob.type || 'image/png',
      });
      const processed = await processImportedFile(file);
      onAddToMediaLibrary(processed.item, processed.blob);
      showToast('Saved image to local Media Library.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to import image locally.', 'error');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B1020] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header + Live Provider Status */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Wand2 className="w-5 h-5 text-[#6366F1]" />
              <span>AI Image Generator</span>
            </h1>
            <p className="text-xs text-[#94A3B8] mt-1">
              Connected to backend image generation (/image/status & /image/generate).
            </p>
          </div>

          <div className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-[#111827] border border-white/[0.08] text-xs">
            {statusLoading ? (
              <span className="inline-flex items-center gap-1.5 text-[#94A3B8]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38BDF8]" />
                <span>Checking provider...</span>
              </span>
            ) : statusError ? (
              <span className="inline-flex items-center gap-1.5 text-rose-300">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Status unavailable</span>
              </span>
            ) : status ? (
              <div className="flex flex-wrap items-center gap-2 font-mono-tabular">
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${
                    status.configured && status.status === 'ready'
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                  }`}
                />
                <span className="text-white">{status.provider}</span>
                <span className="text-slate-500">·</span>
                <span className="text-[#38BDF8]">{status.model}</span>
                <span className="text-slate-500">·</span>
                <span className="capitalize text-emerald-400">{status.status}</span>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => void loadStatus()}
              title="Refresh image provider status"
              className="p-1 rounded hover:bg-[#172033] text-[#94A3B8] hover:text-white"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Prompt Controls */}
          <form
            onSubmit={handleGenerate}
            className="lg:col-span-5 bg-[#172033] border border-white/[0.08] rounded-2xl p-5 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="image-prompt-input" className="text-xs font-semibold text-white">
                    Image Prompt
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      disabled={!prompt.trim()}
                      className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-white disabled:opacity-40"
                    >
                      {copiedPrompt ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPrompt('');
                        setError(null);
                      }}
                      disabled={!prompt}
                      className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-white disabled:opacity-40"
                    >
                      <Eraser className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  </div>
                </div>

                <textarea
                  id="image-prompt-input"
                  rows={6}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe the image you want Cloudflare Workers AI FLUX.1 Schnell to generate..."
                  className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl p-3.5 text-sm text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#6366F1]"
                />
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-medium text-[#94A3B8]">Example Prompts</div>
                <div className="space-y-1.5">
                  {PROMPT_IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => setPrompt(idea)}
                      className="w-full text-left px-3 py-2 rounded-lg bg-[#111827] hover:bg-[#1E2942] border border-white/[0.06] text-[11px] text-slate-200 transition-colors"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {error && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span className="break-words">{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={generating || !prompt.trim()}
                className="w-full py-2.5 px-4 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40 transition-colors"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating Image...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Generate Image</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Image Preview Viewport */}
          <div className="lg:col-span-7 bg-[#172033] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Generated Image Preview</span>
              {imageUrl && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveToMedia()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] hover:bg-[#1E2942] border border-white/[0.08] text-xs font-medium text-white"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>Save to Media</span>
                  </button>
                  <a
                    href={imageUrl}
                    download={`LEGEND_AI_IMAGE_${Date.now()}.png`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-xs font-semibold text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Image</span>
                  </a>
                </div>
              )}
            </div>

            {generating ? (
              <div className="flex-1 min-h-[340px] rounded-xl bg-[#0B1020] border border-white/[0.08] flex flex-col items-center justify-center gap-3 p-6 text-center">
                <Loader2 className="w-8 h-8 animate-spin text-[#38BDF8]" />
                <div className="text-sm font-medium text-white">
                  Requesting image from {status?.provider || 'Cloudflare Workers AI'}...
                </div>
                <p className="text-xs text-[#94A3B8] max-w-sm">
                  Waiting for a genuine image response from POST /image/generate.
                </p>
              </div>
            ) : imageUrl ? (
              <div className="flex-1 rounded-xl bg-[#0B1020] border border-white/[0.08] p-3 flex items-center justify-center overflow-hidden">
                <img
                  src={imageUrl}
                  alt={prompt || 'Generated AI image'}
                  referrerPolicy="no-referrer"
                  className="max-h-[440px] max-w-full rounded-lg object-contain"
                />
              </div>
            ) : (
              <div className="flex-1 min-h-[340px] rounded-xl bg-[#0B1020] border border-dashed border-white/15 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <ImageIcon className="w-9 h-9 text-slate-600" />
                <div className="text-sm font-medium text-white">No image generated yet</div>
                <p className="text-xs text-[#94A3B8] max-w-sm leading-relaxed">
                  Enter a descriptive prompt on the left and click Generate Image. Only real backend outputs returned by /image/generate are displayed here.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Local Gallery of Previously Generated Images (if any) */}
        {savedImages.length > 0 && (
          <section className="space-y-3 pt-2">
            <h2 className="text-sm font-semibold text-white">Recent Local Image History</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedImages.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#172033] border border-white/[0.08] overflow-hidden p-3.5 space-y-2.5"
                >
                  {item.imageDataUrl && (
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-36 object-cover rounded-lg bg-[#0B1020]"
                    />
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{item.title}</div>
                      <div className="text-[11px] text-[#94A3B8] font-mono-tabular">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteImageRecord(item.id)}
                      className="text-[11px] text-rose-300 hover:text-rose-200 shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
