import React, {useRef, useState} from 'react';
import {
  Check,
  Clock,
  Edit3,
  Film,
  HelpCircle,
  Image as ImageIcon,
  Keyboard,
  LayoutTemplate,
  MessageSquare,
  Music,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ActivityItem,
  AspectRatio,
  ChatThread,
  MediaItem,
  PlatformSection,
} from '../types/editor';
import {processImportedFile} from '../services/mediaProcessor';
import {formatBytes, formatDurationCompact} from '../utils/timecode';
import {AdPlacement} from './AdPlacement';

interface MediaLibraryViewProps {
  media: MediaItem[];
  mediaObjectUrls: Record<string, string>;
  onRegisterMedia: (item: MediaItem, blob: Blob) => void;
  onRemoveMedia: (mediaId: string) => Promise<void> | void;
  onAddMediaToTimeline: (item: MediaItem) => void;
  onNavigate: (sec: PlatformSection) => void;
}

export const MediaLibraryView: React.FC<MediaLibraryViewProps> = ({
  media,
  mediaObjectUrls,
  onRegisterMedia,
  onRemoveMedia,
  onAddMediaToTimeline,
  onNavigate,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'video' | 'audio' | 'image'>('all');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);

  const handleImport = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      for (const f of arr) {
        const {item, blob} = await processImportedFile(f);
        onRegisterMedia(item, blob);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import media.');
    } finally {
      setImporting(false);
    }
  };

  const filtered = media.filter((m) => {
    const typeOk = filter === 'all' || m.type === filter;
    const textOk = m.name.toLowerCase().includes(query.trim().toLowerCase());
    return typeOk && textOk;
  });

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) void handleImport(e.dataTransfer.files);
      }}
      className="flex-1 overflow-y-auto bg-[#0B0D12] p-5 sm:p-8 pb-24 md:pb-10"
    >
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold text-white">Media Library</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Import real video, audio, and image files for your active project ({media.length} item{media.length === 1 ? '' : 's'}).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={importing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              <span>{importing ? 'Importing...' : 'Import Media'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('editor')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1B2230] hover:bg-[#242D40] border border-white/[0.08] text-xs font-medium text-white"
            >
              <Film className="w-4 h-4 text-emerald-400" />
              <span>Open Video Editor</span>
            </button>
          </div>
        </div>

        <input
          ref={fileRef}
          type="file"
          multiple
          accept="video/*,audio/*,image/*,.mkv,.mov,.webm,.mp4"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void handleImport(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search imported videos, images, audio..."
              className="w-full bg-[#141821] border border-white/[0.08] rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#141821] rounded-lg border border-white/[0.08]">
            {(['all', 'video', 'audio', 'image'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilter(t)}
                className={`px-3 py-1 rounded-md text-xs font-medium capitalize ${
                  filter === t ? 'bg-[#1B2230] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
            {error}
          </div>
        )}

        {filtered.length === 0 ? (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full py-16 px-6 rounded-xl border border-dashed border-white/15 hover:border-violet-500/60 bg-[#141821]/60 flex flex-col items-center justify-center gap-3 text-center transition-colors"
          >
            <Upload className="w-8 h-8 text-violet-400" />
            <div className="text-sm font-semibold text-white">
              Drag & drop MP4, MOV, WebM, MKV, Audio, or Images
            </div>
            <p className="text-xs text-slate-400 max-w-md">
              Media files stay stored locally in your browser (IndexedDB) for fast timeline editing and MP4 export.
            </p>
          </button>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#141821] border border-white/[0.08] overflow-hidden flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => setPreviewItem(item)}
                  className="h-40 bg-black flex items-center justify-center overflow-hidden relative group"
                >
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : item.type === 'audio' ? (
                    <Music className="w-8 h-8 text-emerald-400" />
                  ) : item.type === 'image' ? (
                    <ImageIcon className="w-8 h-8 text-blue-400" />
                  ) : (
                    <Film className="w-8 h-8 text-violet-400" />
                  )}
                </button>
                <div className="p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-white truncate">{item.name}</div>
                  <div className="text-[11px] text-slate-400 font-mono-tabular flex items-center gap-2">
                    <span className="capitalize">{item.type}</span>
                    <span>·</span>
                    <span>{item.type === 'image' ? 'Still' : formatDurationCompact(item.duration)}</span>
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
                  <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => {
                        onAddMediaToTimeline(item);
                        onNavigate('editor');
                      }}
                      className="flex-1 py-1.5 px-3 rounded-md bg-violet-600/25 hover:bg-violet-600 text-violet-200 hover:text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to Timeline</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRemoveMedia(item.id)}
                      title="Delete media"
                      className="p-1.5 rounded-md bg-[#1B2230] hover:bg-rose-500/20 text-slate-300 hover:text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {previewItem && mediaObjectUrls[previewItem.id] && (
          <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
            <div className="w-full max-w-2xl bg-[#141821] border border-white/[0.12] rounded-xl overflow-hidden shadow-2xl">
              <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
                <span className="text-xs font-semibold text-white truncate">{previewItem.name}</span>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="px-2.5 py-1 rounded bg-[#1B2230] text-xs text-slate-300 hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="p-4 bg-black flex items-center justify-center max-h-[65vh]">
                {previewItem.type === 'video' && (
                  <video src={mediaObjectUrls[previewItem.id]} controls autoPlay className="max-h-[55vh] max-w-full rounded" />
                )}
                {previewItem.type === 'image' && (
                  <img src={mediaObjectUrls[previewItem.id]} alt={previewItem.name} className="max-h-[55vh] max-w-full object-contain rounded" />
                )}
                {previewItem.type === 'audio' && (
                  <audio src={mediaObjectUrls[previewItem.id]} controls autoPlay className="w-full" />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface TemplatesViewProps {
  onApplyTemplate: (template: {
    name: string;
    aspectRatio: AspectRatio;
    titleText: string;
    subtitleText: string;
  }) => void;
}

const PLATFORM_TEMPLATES: Array<{
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  category: string;
  desc: string;
  titleText: string;
  subtitleText: string;
}> = [
  {
    id: 'tpl_reel_916',
    name: 'Vertical Creator Reel',
    aspectRatio: '9:16',
    category: 'Shorts & Reels',
    desc: '9:16 vertical stage with bold top headline and synchronized bottom caption rail.',
    titleText: 'THREE THINGS TO KNOW',
    subtitleText: 'Drop your vertical footage onto Video V1',
  },
  {
    id: 'tpl_doc_169',
    name: 'Widescreen Documentary Intro',
    aspectRatio: '16:9',
    category: 'YouTube & Film',
    desc: '16:9 widescreen format with editorial serif chapter title and cinema subtitles.',
    titleText: 'Chapter One: The Architecture',
    subtitleText: 'Recorded on location · 2026',
  },
  {
    id: 'tpl_square_11',
    name: 'Square Product Showcase',
    aspectRatio: '1:1',
    category: 'Social Feed',
    desc: '1:1 square layout tailored for feed launches with crisp lower-third captioning.',
    titleText: 'DESIGNED FOR PRECISION',
    subtitleText: 'Crafted in every detail',
  },
  {
    id: 'tpl_portrait_45',
    name: 'Editorial Portrait Promo',
    aspectRatio: '4:5',
    category: 'Feed & Stories',
    desc: '4:5 tall frame optimized for high-retention mobile feeds with clean headline overlay.',
    titleText: 'NEW STUDIO RELEASE',
    subtitleText: 'Edit, caption, and export in minutes',
  },
  {
    id: 'tpl_scope_219',
    name: 'Anamorphic Cinema Scope',
    aspectRatio: '21:9',
    category: 'Cinema',
    desc: '21:9 ultrawide frame with widescreen film credits and atmospheric subtitle track.',
    titleText: 'LEGEND PRODUCTIONS',
    subtitleText: 'An original short film',
  },
];

export const TemplatesView: React.FC<TemplatesViewProps> = ({onApplyTemplate}) => {
  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D12] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="border-b border-white/[0.08] pb-4">
          <h1 className="text-xl font-bold text-white">Studio Templates</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Apply aspect ratios, title layouts, and subtitle presets directly to your Video Editor timeline.
          </p>
        </div>

        <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#141821] grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-5 bg-black">
            <img
              src="/src/assets/images/template_cinema_reel_1797223993868.jpg"
              alt="LEGEND AI STUDIO Cinema Template"
              referrerPolicy="no-referrer"
              className="w-full h-full min-h-[180px] max-h-[240px] object-cover"
            />
          </div>
          <div className="md:col-span-7 p-6 flex flex-col justify-center space-y-3">
            <div className="text-xs font-medium text-violet-400">Ready-to-Edit Timeline Presets</div>
            <h2 className="text-lg font-bold text-white">
              Start with real timeline tracks, titles, and framing
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Every template configures your canvas aspect ratio and places editable title and subtitle clips onto your timeline so you can immediately drop in your own video and audio files.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PLATFORM_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-xl p-5 bg-[#141821] border border-white/[0.08] flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-blue-300">{tpl.category}</span>
                  <span className="font-mono-tabular text-[11px] text-violet-300">
                    {tpl.aspectRatio}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-white">{tpl.name}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{tpl.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => onApplyTemplate(tpl)}
                className="w-full py-2 px-3 rounded-lg bg-[#1B2230] hover:bg-violet-600 border border-white/[0.08] text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors"
              >
                <LayoutTemplate className="w-3.5 h-3.5" />
                <span>Apply & Open Editor</span>
              </button>
            </div>
          ))}
        </div>

        <AdPlacement />
      </div>
    </div>
  );
};

interface RecentHistoryViewProps {
  activities: ActivityItem[];
  isLoggedInAndVerified: boolean;
  onNavigate: (sec: PlatformSection) => void;
  onOpenAuth: () => void;
}

export const RecentHistoryView: React.FC<RecentHistoryViewProps> = ({
  activities,
  isLoggedInAndVerified,
  onNavigate,
  onOpenAuth,
}) => {
  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D12] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold text-white">Recent History</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {isLoggedInAndVerified
                ? 'Synced activity across your AI Chat, Image Tools, and Video Studio sessions.'
                : 'Temporary session activity. Sign in with a verified account to sync history across devices.'}
            </p>
          </div>
          {!isLoggedInAndVerified && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white"
            >
              Sign In to Sync History
            </button>
          )}
        </div>

        {activities.length === 0 ? (
          <div className="p-10 rounded-xl bg-[#141821] border border-white/[0.08] text-center space-y-3">
            <Clock className="w-8 h-8 text-slate-500 mx-auto" />
            <div className="text-sm font-medium text-white">No recent activity logged yet</div>
            <p className="text-xs text-slate-400">
              Start an AI Chat, analyze an image, or save a video project to populate your activity log.
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('ai-chat')}
                className="px-3.5 py-1.5 rounded-lg bg-[#1B2230] hover:bg-[#242D40] text-xs font-medium text-white"
              >
                Open AI Chat
              </button>
              <button
                type="button"
                onClick={() => onNavigate('editor')}
                className="px-3.5 py-1.5 rounded-lg bg-[#1B2230] hover:bg-[#242D40] text-xs font-medium text-white"
              >
                Open Video Editor
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {activities.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-[#141821] border border-white/[0.08] flex items-start justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-violet-300">{item.section}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-xs font-semibold text-white truncate">{item.title}</span>
                  </div>
                  {item.summary && (
                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                      {item.summary}
                    </p>
                  )}
                </div>
                <span className="text-[11px] font-mono-tabular text-slate-500 shrink-0">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

interface HelpCenterViewProps {
  onNavigate: (sec: PlatformSection) => void;
}

export const HelpCenterView: React.FC<HelpCenterViewProps> = ({onNavigate}) => {
  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D12] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="border-b border-white/[0.08] pb-4">
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-violet-400" />
            <span>Help Center & Studio Guide</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Learn how LEGEND AI STUDIO handles multilingual chat, local MP4 video editing, cloud sync, and live AI endpoints.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 rounded-xl bg-[#141821] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <MessageSquare className="w-4 h-4 text-violet-400" />
              <span>Multilingual AI Chat</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Switch between Auto Language, English, Roman Urdu, and Urdu (اردو) from the chat top bar. Attach images for multimodal Q&A or text/subtitle files for analysis.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('ai-chat')}
              className="text-xs font-medium text-violet-300 hover:text-violet-200"
            >
              Open AI Chat →
            </button>
          </div>

          <div className="p-5 rounded-xl bg-[#141821] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Keyboard className="w-4 h-4 text-blue-400" />
              <span>Video Editor Shortcuts</span>
            </div>
            <ul className="text-xs text-slate-400 space-y-1">
              <li><span className="font-mono-tabular text-slate-200">Space</span> — Play / Pause preview</li>
              <li><span className="font-mono-tabular text-slate-200">S</span> — Split selected clip at playhead</li>
              <li><span className="font-mono-tabular text-slate-200">Ctrl/Cmd + Z</span> — Undo · <span className="font-mono-tabular text-slate-200">Ctrl/Cmd + Shift + Z</span> — Redo</li>
              <li><span className="font-mono-tabular text-slate-200">Ctrl/Cmd + S</span> — Save project</li>
              <li><span className="font-mono-tabular text-slate-200">Delete / Backspace</span> — Remove selected clip</li>
            </ul>
          </div>

          <div className="p-5 rounded-xl bg-[#141821] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Guest Mode vs Verified Account</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Guests can chat (up to 15 daily AI requests) and edit videos locally in browser storage. Signing in with Google or a verified email unlocks up to 40 daily AI requests and private cloud syncing of chats, project timelines, saved analyses, and history.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-[#141821] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Honest AI & Export Capabilities</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Video rendering runs locally via FFmpeg WebAssembly, and server-side FFmpeg handles AI Auto Video Editing, scene detection, and audio noise reduction. Features that require a dedicated paid billing key (such as image generation) or external neural video synthesis display clear notices instead of simulated outputs.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ChatHistoryViewProps {
  threads: ChatThread[];
  onSelectThread: (id: string) => void;
  onRenameThread: (id: string, title: string) => void;
  onToggleStarThread: (id: string) => void;
  onDeleteThread: (id: string) => void;
  onNewThread: () => void;
  isLoggedInAndVerified: boolean;
  onOpenAuth: () => void;
}

export const ChatHistoryView: React.FC<ChatHistoryViewProps> = ({
  threads,
  onSelectThread,
  onRenameThread,
  onToggleStarThread,
  onDeleteThread,
  onNewThread,
  isLoggedInAndVerified,
  onOpenAuth,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'saved'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const filtered = threads.filter((t) => {
    const matchesSaved = filter === 'all' || Boolean(t.starred);
    const q = query.trim().toLowerCase();
    const matchesText =
      !q ||
      t.title.toLowerCase().includes(q) ||
      (t.lastMessagePreview || '').toLowerCase().includes(q);
    return matchesSaved && matchesText;
  });

  const savedCount = threads.filter((t) => Boolean(t.starred)).length;

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D12] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold text-white">Chat History & Saved Conversations</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {isLoggedInAndVerified
                ? `${threads.length} synced conversation${threads.length === 1 ? '' : 's'} · ${savedCount} starred`
                : `${threads.length} local conversation${threads.length === 1 ? '' : 's'} · Sign in to sync across devices`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!isLoggedInAndVerified && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3.5 py-2 rounded-lg bg-[#1B2230] hover:bg-[#242D40] border border-white/[0.08] text-xs font-medium text-white"
              >
                Sign In to Sync
              </button>
            )}
            <button
              type="button"
              onClick={onNewThread}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs font-semibold text-white"
            >
              <Plus className="w-4 h-4" />
              <span>New Chat</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles or message previews..."
              className="w-full bg-[#141821] border border-white/[0.08] rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#141821] rounded-lg border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1 rounded-md text-xs font-medium ${
                filter === 'all' ? 'bg-[#1B2230] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              All ({threads.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('saved')}
              className={`px-3 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 ${
                filter === 'saved' ? 'bg-[#1B2230] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Star className="w-3 h-3 text-amber-400" />
              <span>Saved ({savedCount})</span>
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 rounded-xl bg-[#141821] border border-white/[0.08] text-center space-y-3">
            <MessageSquare className="w-8 h-8 text-slate-500 mx-auto" />
            <div className="text-sm font-medium text-white">
              {filter === 'saved'
                ? 'No saved conversations yet'
                : 'No matching conversations found'}
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {filter === 'saved'
                ? 'Star important AI Chat threads to keep them pinned here for quick access.'
                : 'Start a fresh multilingual chat in English, Urdu, or Roman Urdu.'}
            </p>
            <button
              type="button"
              onClick={onNewThread}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Start New Chat</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filtered.map((thread) => {
              const isEditing = editingId === thread.id;
              return (
                <div
                  key={thread.id}
                  className="rounded-xl bg-[#141821] border border-white/[0.08] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      {isEditing ? (
                        <div className="flex-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                onRenameThread(thread.id, editTitle);
                                setEditingId(null);
                              } else if (e.key === 'Escape') {
                                setEditingId(null);
                              }
                            }}
                            autoFocus
                            className="flex-1 bg-[#0B0D12] border border-violet-500 rounded px-2 py-1 text-xs text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onRenameThread(thread.id, editTitle);
                              setEditingId(null);
                            }}
                            className="p-1 text-emerald-400 hover:text-emerald-300"
                            title="Save title"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="p-1 text-slate-400 hover:text-white"
                            title="Cancel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <h3 className="text-sm font-semibold text-white truncate flex-1">
                          {thread.title}
                        </h3>
                      )}

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleStarThread(thread.id)}
                          title={thread.starred ? 'Remove from saved' : 'Save conversation'}
                          className={`p-1 rounded hover:bg-white/[0.06] ${
                            thread.starred ? 'text-amber-400' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${thread.starred ? 'fill-amber-400' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(thread.id);
                            setEditTitle(thread.title);
                          }}
                          title="Rename conversation"
                          className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.06]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteThread(thread.id)}
                          title="Delete conversation"
                          className="p-1 rounded text-slate-400 hover:text-rose-300 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                      {thread.lastMessagePreview || 'No messages yet — click below to open conversation.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/[0.06]">
                    <div className="text-[11px] text-slate-500 font-mono-tabular truncate">
                      {thread.language} · {thread.messageCount} msgs ·{' '}
                      {new Date(thread.updatedAt).toLocaleDateString()}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectThread(thread.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#1B2230] hover:bg-violet-600 text-xs font-medium text-white transition-colors shrink-0"
                    >
                      Open in AI Chat
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <AdPlacement />
      </div>
    </div>
  );
};
