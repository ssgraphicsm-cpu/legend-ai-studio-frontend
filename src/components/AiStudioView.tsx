import React, {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Download,
  Film,
  Image as ImageIcon,
  Sparkles,
  Upload,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import {AspectRatio, PlatformSection} from '../types/editor';
import {formatBytes} from '../utils/timecode';

interface AiStudioViewProps {
  onNavigate: (sec: PlatformSection) => void;
}

const ASPECT_OPTIONS: Array<{ratio: AspectRatio; label: string}> = [
  {ratio: '16:9', label: '16:9 Landscape'},
  {ratio: '9:16', label: '9:16 Vertical'},
  {ratio: '1:1', label: '1:1 Square'},
  {ratio: '4:5', label: '4:5 Portrait'},
];

const DURATION_OPTIONS = ['4s', '6s', '8s', '10s'] as const;

export const AiStudioView: React.FC<AiStudioViewProps> = ({onNavigate}) => {
  const [mode, setMode] = useState<'text-to-video' | 'image-to-video'>('text-to-video');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [duration, setDuration] = useState<(typeof DURATION_OPTIONS)[number]>('6s');
  const [refImage, setRefImage] = useState<{file: File; previewUrl: string} | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Video generation provider is not configured yet. This feature will become available when a real generation backend is connected.'
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (refImage?.previewUrl) URL.revokeObjectURL(refImage.previewUrl);
    };
  }, [refImage]);

  const handleSelectImage = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    if (refImage?.previewUrl) URL.revokeObjectURL(refImage.previewUrl);
    setRefImage({file, previewUrl: URL.createObjectURL(file)});
  };

  const handleGenerateClick = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(
      'Video generation provider is not configured yet. This feature will become available when a real generation backend is connected.'
    );
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B1020] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Video className="w-5 h-5 text-[#38BDF8]" />
              <span>AI Video Generator</span>
            </h1>
            <p className="text-xs text-[#94A3B8] mt-1">
              Text-to-Video and Image-to-Video synthesis workspace prepared for future backend integration.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#111827] rounded-lg border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setMode('text-to-video')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                mode === 'text-to-video' ? 'bg-[#172033] text-white' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 text-[#6366F1]" />
              <span>Text-to-Video</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('image-to-video')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                mode === 'image-to-video' ? 'bg-[#172033] text-white' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Image-to-Video</span>
            </button>
          </div>
        </div>

        {/* Honest Provider Status Banner */}
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 max-w-3xl">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-semibold text-amber-200">Generation Status: Provider Pending</div>
              <p className="text-amber-100/85 leading-relaxed">{statusMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ai-auto-edit')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#172033] hover:bg-[#1F2B44] border border-white/[0.1] text-xs font-semibold text-white whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Edit Existing Video Instead</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Controls Form */}
          <form
            onSubmit={handleGenerateClick}
            className="lg:col-span-5 bg-[#172033] border border-white/[0.08] rounded-2xl p-5 space-y-4"
          >
            {mode === 'image-to-video' && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-white">
                  Reference Image
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSelectImage(f);
                    e.target.value = '';
                  }}
                />
                {refImage ? (
                  <div className="p-2.5 rounded-xl bg-[#0B1020] border border-white/[0.08] flex items-center gap-3">
                    <img
                      src={refImage.previewUrl}
                      alt={refImage.file.name}
                      className="w-14 h-14 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-white truncate">
                        {refImage.file.name}
                      </div>
                      <div className="text-[11px] text-[#94A3B8] font-mono-tabular">
                        {formatBytes(refImage.file.size)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(refImage.previewUrl);
                        setRefImage(null);
                      }}
                      className="p-1 text-[#94A3B8] hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-6 px-4 rounded-xl border border-dashed border-white/15 hover:border-[#6366F1] bg-[#0B1020] flex flex-col items-center justify-center gap-2 text-center transition-colors"
                  >
                    <Upload className="w-5 h-5 text-[#38BDF8]" />
                    <span className="text-xs text-white">Upload starting frame (PNG / JPG)</span>
                  </button>
                )}
              </div>
            )}

            <div>
              <label htmlFor="video-gen-prompt" className="block text-xs font-semibold text-white mb-2">
                {mode === 'image-to-video' ? 'Motion & Camera Prompt' : 'Text-to-Video Prompt'}
              </label>
              <textarea
                id="video-gen-prompt"
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe camera movement, lighting, subject motion, and atmosphere..."
                className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl p-3.5 text-sm text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#6366F1]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Aspect Ratio
                </label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                  className="w-full bg-[#0B1020] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white"
                >
                  {ASPECT_OPTIONS.map((o) => (
                    <option key={o.ratio} value={o.ratio}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Duration
                </label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(e.target.value as (typeof DURATION_OPTIONS)[number])}
                  className="w-full bg-[#0B1020] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white font-mono-tabular"
                >
                  {DURATION_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled
              title="Video generation provider is not configured yet"
              className="w-full py-2.5 px-4 rounded-xl bg-[#6366F1]/40 text-white/60 text-sm font-semibold flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <Video className="w-4 h-4" />
              <span>Generate Video (Provider Required)</span>
            </button>
          </form>

          {/* Preview Area */}
          <div className="lg:col-span-7 bg-[#172033] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Video Preview Area</span>
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#111827] border border-white/[0.08] text-xs font-medium text-[#94A3B8] opacity-50 cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download MP4</span>
              </button>
            </div>

            <div className="flex-1 min-h-[320px] rounded-xl bg-[#0B1020] border border-dashed border-white/15 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <Film className="w-9 h-9 text-slate-600" />
              <div className="text-sm font-semibold text-white">
                Video generation provider is not configured yet
              </div>
              <p className="text-xs text-[#94A3B8] max-w-md leading-relaxed">
                This feature will become available when a real generation backend is connected. No synthetic or placeholder videos will be shown here.
              </p>
              <div className="text-[11px] font-mono-tabular text-[#94A3B8] pt-1">
                Selected Config: {mode} · {aspectRatio} · {duration}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
