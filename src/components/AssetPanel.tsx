import React, {useRef, useState} from 'react';
import {
  ArrowLeftRight,
  Captions,
  Clock,
  Film,
  Image as ImageIcon,
  Layers,
  Music,
  Plus,
  Search,
  Sliders,
  Sparkles,
  Sticker,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  Clip,
  EditorToolTab,
  FilterPreset,
  MediaItem,
} from '../types/editor';
import {processImportedFile} from '../services/mediaProcessor';
import {formatBytes, formatDurationCompact} from '../utils/timecode';

interface AssetPanelProps {
  activeTool: EditorToolTab;
  onChangeTool: (tab: EditorToolTab) => void;
  media: MediaItem[];
  mediaObjectUrls: Record<string, string>;
  selectedClip: Clip | null;
  onRegisterMedia: (item: MediaItem, blob: Blob) => void;
  onRemoveMedia: (mediaId: string) => void;
  onAddMediaToTimeline: (item: MediaItem) => void;
  onUpdateClip: (clipId: string, patch: Partial<Clip>) => void;
  onOpenAiAutoEdit: () => void;
}

const COMING_SOON_INFO: Record<
  Exclude<EditorToolTab, 'media' | 'effects' | 'export'>,
  {title: string; description: string}
> = {
  text: {
    title: 'Text Overlays',
    description: 'Server-rendered text titles and motion typography are coming soon.',
  },
  captions: {
    title: 'Subtitles & Captions',
    description: 'Automated speech-to-captions and burned-in subtitle tracks are coming soon.',
  },
  audio: {
    title: 'Background Music Mixing',
    description: 'Multi-track background music mixing and ducking controls are coming soon. You can mute clip audio in the Speed/Audio tab.',
  },
  transitions: {
    title: 'Transitions',
    description: 'Cross-dissolves and server-side clip transitions are coming soon.',
  },
  stickers: {
    title: 'Graphic Overlays',
    description: 'Animated graphic stickers and overlays are coming soon.',
  },
  templates: {
    title: 'Templates',
    description: 'Pre-built multi-track editing templates are coming soon.',
  },
};

export const AssetPanel: React.FC<AssetPanelProps> = ({
  activeTool,
  onChangeTool,
  media,
  mediaObjectUrls,
  selectedClip,
  onRegisterMedia,
  onRemoveMedia,
  onAddMediaToTimeline,
  onUpdateClip,
  onOpenAiAutoEdit,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'video' | 'audio' | 'image'>('all');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<MediaItem | null>(null);

  const handleFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setImporting(true);
    setImportError(null);
    try {
      for (const file of arr) {
        const {item, blob} = await processImportedFile(file);
        onRegisterMedia(item, blob);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import media file.');
    } finally {
      setImporting(false);
    }
  };

  const filteredMedia = media.filter((m) => {
    const matchesType = mediaFilter === 'all' || m.type === mediaFilter;
    const matchesQuery = m.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
    return matchesType && matchesQuery;
  });

  const renderPanelContent = () => {
    if (activeTool === 'effects') {
      const presets: Array<{id: FilterPreset; name: string; desc: string; swatch: string}> = [
        {id: 'none', name: 'Original', desc: 'Neutral unmodified color', swatch: 'from-slate-600 to-slate-800'},
        {id: 'cinematic', name: 'Cinematic', desc: 'Cinematic contrast & tone', swatch: 'from-amber-700/70 to-slate-900'},
        {id: 'vivid', name: 'Vibrant', desc: 'Rich dynamic color boost', swatch: 'from-sky-500 to-indigo-600'},
        {id: 'noir', name: 'Black & White', desc: 'Crisp monochrome look', swatch: 'from-zinc-300 to-zinc-900'},
        {id: 'warm', name: 'Warm Color', desc: 'Golden tungsten warmth', swatch: 'from-orange-500/80 to-amber-900'},
      ];

      const isVisualClip =
        selectedClip && (selectedClip.type === 'video' || selectedClip.type === 'image');

      return (
        <div className="p-3 space-y-3 overflow-y-auto flex-1">
          <div>
            <h2 className="text-xs font-semibold text-white">Color Presets</h2>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              {isVisualClip
                ? `Applying to: ${selectedClip.name}`
                : 'Select a video clip on the timeline to apply supported color presets.'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {presets.map((p) => {
              const active = isVisualClip && selectedClip.filterPreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!isVisualClip}
                  onClick={() => isVisualClip && onUpdateClip(selectedClip.id, {filterPreset: p.id})}
                  className={`p-2 rounded-lg border text-left transition-colors disabled:opacity-40 ${
                    active
                      ? 'bg-[#172033] border-[#6366F1] text-white'
                      : 'bg-[#111827] border-white/[0.08] hover:border-white/20 text-slate-200'
                  }`}
                >
                  <div className={`h-9 rounded mb-1.5 bg-gradient-to-br ${p.swatch}`} />
                  <div className="text-xs font-medium truncate">{p.name}</div>
                  <div className="text-[10px] text-[#94A3B8] truncate">{p.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="p-3 rounded-lg bg-[#0B1020] border border-white/[0.06] space-y-1">
            <div className="text-[11px] font-medium text-[#94A3B8] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Advanced Filters & LUTs — Coming soon</span>
            </div>
            <p className="text-[10px] text-slate-500 leading-relaxed">
              Need custom prompt-driven color or speed edits? Use AI Auto Edit on the backend.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAiAutoEdit}
            className="w-full py-2 px-3 rounded-lg bg-[#6366F1]/20 hover:bg-[#6366F1]/35 border border-[#6366F1]/40 text-xs font-medium text-indigo-200 inline-flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Open AI Video Editor</span>
          </button>
        </div>
      );
    }

    if (activeTool !== 'media' && activeTool !== 'export') {
      const info = COMING_SOON_INFO[activeTool];
      return (
        <div className="p-4 flex-1 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-[#172033] border border-white/[0.08] flex items-center justify-center">
            <Clock className="w-5 h-5 text-[#38BDF8]" />
          </div>
          <div className="space-y-1">
            <div className="text-xs font-semibold text-white">{info.title}</div>
            <div className="text-[11px] font-medium text-[#38BDF8]">Coming soon</div>
            <p className="text-[11px] text-[#94A3B8] leading-relaxed max-w-[230px]">
              {info.description}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeTool('media')}
            className="px-3 py-1.5 rounded-lg bg-[#172033] hover:bg-[#1E2942] border border-white/[0.08] text-xs font-medium text-white"
          >
            Back to Media
          </button>
        </div>
      );
    }

    // Default: Media Library
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files?.length) {
            void handleFiles(e.dataTransfer.files);
          }
        }}
        className="flex-1 flex flex-col min-h-0 p-3 space-y-3 overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2 shrink-0">
          <h2 className="text-xs font-semibold text-white">Project Media</h2>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#6366F1] hover:bg-indigo-500 text-white text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{importing ? 'Importing...' : 'Import'}</span>
          </button>
        </div>

        <div className="space-y-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search imported media..."
              className="w-full bg-[#0B1020] border border-white/[0.08] rounded-md pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#6366F1]"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-[#0B1020] rounded-md border border-white/[0.06]">
            {(['all', 'video', 'audio', 'image'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setMediaFilter(t)}
                className={`flex-1 py-1 text-[11px] font-medium rounded capitalize transition-colors ${
                  mediaFilter === t ? 'bg-[#172033] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {importError && (
          <div className="p-2.5 rounded-md bg-rose-500/15 border border-rose-500/30 text-[11px] text-rose-200 shrink-0">
            {importError}
          </div>
        )}

        <div
          className={`flex-1 overflow-y-auto space-y-2 rounded-lg transition-colors ${
            dragActive ? 'ring-2 ring-[#6366F1] bg-[#6366F1]/10' : ''
          }`}
        >
          {filteredMedia.length === 0 ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-44 rounded-lg border border-dashed border-white/15 hover:border-[#6366F1]/60 bg-[#0B1020]/70 flex flex-col items-center justify-center gap-2 p-4 text-center transition-colors"
            >
              <Upload className="w-6 h-6 text-[#38BDF8]" />
              <div className="text-xs font-medium text-slate-200">
                Drop MP4, MOV, WebM, MKV, Audio, or Images
              </div>
              <div className="text-[11px] text-[#94A3B8]">
                Files stay locally in your browser storage
              </div>
            </button>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {filteredMedia.map((item) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-legend-media-id', item.id);
                  }}
                  className="group rounded-lg bg-[#172033] border border-white/[0.08] hover:border-white/20 p-2 flex items-center gap-2.5 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewMedia(item)}
                    className="w-16 h-11 rounded bg-[#0B1020] overflow-hidden shrink-0 relative flex items-center justify-center border border-white/[0.06]"
                    title="Preview file"
                  >
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    ) : item.type === 'audio' ? (
                      <Music className="w-4 h-4 text-emerald-400" />
                    ) : item.type === 'image' ? (
                      <ImageIcon className="w-4 h-4 text-[#38BDF8]" />
                    ) : (
                      <Film className="w-4 h-4 text-[#6366F1]" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-white truncate">{item.name}</div>
                    <div className="text-[10px] text-[#94A3B8] flex items-center gap-1.5 font-mono-tabular mt-0.5">
                      <span>{item.type === 'image' ? 'Image' : formatDurationCompact(item.duration)}</span>
                      {item.width > 0 && (
                        <>
                          <span>·</span>
                          <span>
                            {item.width}×{item.height}
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>{formatBytes(item.size)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAddMediaToTimeline(item)}
                      title="Add to timeline"
                      className="p-1.5 rounded bg-[#6366F1]/25 hover:bg-[#6366F1] text-indigo-200 hover:text-white transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveMedia(item.id)}
                      title="Delete from library"
                      className="p-1.5 rounded hover:bg-rose-500/20 text-[#94A3B8] hover:text-rose-300 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {previewMedia && mediaObjectUrls[previewMedia.id] && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="w-full max-w-2xl bg-[#111827] border border-white/[0.12] rounded-xl overflow-hidden shadow-2xl">
              <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-4">
                <div className="text-xs font-semibold text-white truncate">{previewMedia.name}</div>
                <button
                  type="button"
                  onClick={() => setPreviewMedia(null)}
                  className="text-xs text-slate-300 hover:text-white px-2 py-1 rounded bg-[#172033]"
                >
                  Close
                </button>
              </div>
              <div className="p-4 bg-black flex items-center justify-center max-h-[65vh]">
                {previewMedia.type === 'video' && (
                  <video
                    src={mediaObjectUrls[previewMedia.id]}
                    controls
                    autoPlay
                    className="max-h-[55vh] max-w-full rounded"
                  />
                )}
                {previewMedia.type === 'image' && (
                  <img
                    src={mediaObjectUrls[previewMedia.id]}
                    alt={previewMedia.name}
                    className="max-h-[55vh] max-w-full object-contain rounded"
                  />
                )}
                {previewMedia.type === 'audio' && (
                  <audio src={mediaObjectUrls[previewMedia.id]} controls autoPlay className="w-full" />
                )}
              </div>
              <div className="px-4 py-3 border-t border-white/[0.08] flex items-center justify-between">
                <span className="text-[11px] text-[#94A3B8] font-mono-tabular">
                  {previewMedia.width > 0 ? `${previewMedia.width}×${previewMedia.height} · ` : ''}
                  {formatBytes(previewMedia.size)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onAddMediaToTimeline(previewMedia);
                    setPreviewMedia(null);
                  }}
                  className="px-3 py-1.5 rounded bg-[#6366F1] hover:bg-indigo-500 text-white text-xs font-medium"
                >
                  Add to Timeline
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      aria-label="Video editor assets"
      className="w-full lg:w-[290px] xl:w-[310px] bg-[#111827] border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col shrink-0 min-h-0 max-h-[340px] lg:max-h-none"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,audio/*,image/*,.mkv,.mov,.webm,.mp4"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="h-9 px-2 border-b border-white/[0.08] flex items-center gap-1 overflow-x-auto shrink-0 bg-[#0B1020]">
        {(
          [
            ['media', 'Media', Layers, false],
            ['effects', 'Color', Sliders, false],
            ['text', 'Text', Type, true],
            ['captions', 'Subs', Captions, true],
            ['audio', 'Music', Music, true],
            ['transitions', 'Trans', ArrowLeftRight, true],
            ['stickers', 'Stickers', Sticker, true],
          ] as Array<[EditorToolTab, string, React.ComponentType<{className?: string}>, boolean]>
        ).map(([tab, label, Icon, comingSoon]) => {
          const active = activeTool === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onChangeTool(tab)}
              title={comingSoon ? `${label} (Coming soon)` : label}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#172033] text-white'
                  : comingSoon
                    ? 'text-slate-500 hover:text-slate-300'
                    : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {renderPanelContent()}
    </aside>
  );
};
