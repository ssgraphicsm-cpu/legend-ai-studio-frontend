import React, {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Edit3,
  Film,
  Globe,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCw,
  Search,
  Send,
  Settings,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  AiChatMessage,
  ChatLanguage,
  ChatThread,
  PlatformSection,
} from '../types/editor';
import {
  autoEditVideoOnBackend,
  sendChatMessage,
  validateVideoUploadFile,
} from '../services/legendApi';
import {formatBytes} from '../utils/timecode';
import {MarkdownMessage} from './MarkdownMessage';
import {useToast} from './ToastProvider';

interface AiChatWorkspaceProps {
  threads: ChatThread[];
  activeThreadId: string | null;
  onSelectThread: (id: string) => void;
  onNewThread: () => string;
  onRenameThread: (id: string, title: string) => void;
  onDeleteThread: (id: string) => void;
  onAppendMessage: (threadId: string, msg: AiChatMessage) => Promise<void>;
  onReplaceLastAssistantMessage: (threadId: string, msg: AiChatMessage) => void;
  availableModels: string[];
  selectedModel: string;
  onSelectModel: (model: string) => void;
  language: ChatLanguage;
  onChangeLanguage: (lang: ChatLanguage) => void;
  userDisplayName: string;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
  onOpenAutoVideoEditor: (instruction?: string) => void;
  onNavigate: (section: PlatformSection) => void;
}

const STARTER_PROMPTS: Array<{label: string; lang: ChatLanguage; text: string}> = [
  {
    label: 'English · Creative Script',
    lang: 'en',
    text: 'Write a 30-second launch video script with clear shot cues and pacing.',
  },
  {
    label: 'Roman Urdu · Video Ideas',
    lang: 'roman-ur',
    text: 'Mujhe YouTube Shorts ke liye 5 trending video ideas aur unke hooks Roman Urdu mein do.',
  },
  {
    label: 'Urdu · اردو اسکرپٹ',
    lang: 'ur',
    text: 'مجھے ایک مختصر ویڈیو کے لیے خوبصورت اردو اسکرپٹ لکھ کر دیں۔',
  },
  {
    label: 'Video Edit Request',
    lang: 'en',
    text: 'Edit my video: make it cinematic and slightly faster.',
  },
];

function isVideoEditIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const triggers = [
    'edit my video',
    'edit this video',
    'auto edit',
    'auto-edit',
    'trim my video',
    'trim video',
    'make my video',
    'video edit kar',
    'meri video edit',
    'video ko cinematic',
    'ویڈیو ایڈٹ',
    'ایڈٹ کر',
  ];
  return triggers.some((t) => lower.includes(t));
}

export const AiChatWorkspace: React.FC<AiChatWorkspaceProps> = ({
  threads,
  activeThreadId,
  onSelectThread,
  onNewThread,
  onRenameThread,
  onDeleteThread,
  onAppendMessage,
  onReplaceLastAssistantMessage,
  availableModels,
  selectedModel,
  onSelectModel,
  language,
  onChangeLanguage,
  userDisplayName,
  onOpenAuth,
  onOpenSettings,
onOpenAutoVideoEditor,
onNavigate,
}) => {
  const {showToast} = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [attachedImage, setAttachedImage] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);

  const [attachedVideo, setAttachedVideo] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);

  // Inline Video Editing Confirmation Panel when a video is attached
  const [videoConfirmOpen, setVideoConfirmOpen] = useState(false);
  const [videoEditPrompt, setVideoEditPrompt] = useState('Make my video cinematic.');
  const [videoEditProcessing, setVideoEditProcessing] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

  const activeThread = threads.find((t) => t.id === activeThreadId) || null;
  const messages = activeThread?.messages || [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [messages.length, activeThreadId, videoConfirmOpen]);

  useEffect(() => {
    return () => {
      for (const u of createdUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
    };
  }, []);

  const filteredThreads = threads.filter((t) =>
    t.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const buildLanguageSystemHint = (lang: ChatLanguage): string => {
    if (lang === 'roman-ur') {
      return 'Respond naturally in Roman Urdu (Urdu written in Latin script).';
    }
    if (lang === 'ur') {
      return 'Respond naturally in clear Urdu script (اردو).';
    }
    if (lang === 'en') {
      return 'Respond clearly in English.';
    }
    return 'Detect whether the user writes in English, Urdu script, or Roman Urdu, and reply in that same language.';
  };

  const handleSelectImage = (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file.', 'error');
      return;
    }
    if (attachedImage) URL.revokeObjectURL(attachedImage.previewUrl);
    const previewUrl = URL.createObjectURL(file);
    createdUrlsRef.current.push(previewUrl);
    setAttachedImage({file, previewUrl});
    if (attachedVideo) {
      URL.revokeObjectURL(attachedVideo.previewUrl);
      setAttachedVideo(null);
      setVideoConfirmOpen(false);
    }
  };

  const handleSelectVideo = (file: File) => {
    const check = validateVideoUploadFile(file, 100);
    if (!check.valid) {
      showToast(check.error || 'Invalid video file.', 'error');
      return;
    }
    if (attachedVideo) URL.revokeObjectURL(attachedVideo.previewUrl);
    const previewUrl = URL.createObjectURL(file);
    createdUrlsRef.current.push(previewUrl);
    setAttachedVideo({file, previewUrl});
    if (attachedImage) {
      URL.revokeObjectURL(attachedImage.previewUrl);
      setAttachedImage(null);
    }
    setVideoConfirmOpen(true);
    if (inputText.trim()) {
      setVideoEditPrompt(inputText.trim());
    }
  };

  const clearAttachments = () => {
    if (attachedImage) URL.revokeObjectURL(attachedImage.previewUrl);
    if (attachedVideo) URL.revokeObjectURL(attachedVideo.previewUrl);
    setAttachedImage(null);
    setAttachedVideo(null);
    setVideoConfirmOpen(false);
  };

  const handleConfirmVideoAutoEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attachedVideo || videoEditProcessing) return;
    const instruction = videoEditPrompt.trim();
    if (!instruction) {
      showToast('Enter a video editing instruction first.', 'error');
      return;
    }

    const threadId = activeThreadId || onNewThread();
    const videoFile = attachedVideo.file;
    const localVideoUrl = attachedVideo.previewUrl;

    // Clear composer state while keeping preview URL tracked in createdUrlsRef
    setAttachedVideo(null);
    setVideoConfirmOpen(false);
    setInputText('');

    await onAppendMessage(threadId, {
      id: `msg_${Date.now()}_uvid`,
      role: 'user',
      content: instruction,
      attachmentName: videoFile.name,
      attachmentType: 'video',
      attachmentSize: videoFile.size,
      attachmentPreviewUrl: localVideoUrl,
      timestamp: Date.now(),
    });

    setVideoEditProcessing(true);
    try {
      const result = await autoEditVideoOnBackend({
        video: videoFile,
        prompt: instruction,
        model: selectedModel,
      });
      const editedUrl = URL.createObjectURL(result.blob);
      createdUrlsRef.current.push(editedUrl);

      await onAppendMessage(threadId, {
        id: `msg_${Date.now()}_avid`,
        role: 'assistant',
        content: `Your video **${videoFile.name}** has been processed with the instruction: "${instruction}". Preview or download the edited MP4 below.`,
        model: selectedModel,
        videoResultUrl: editedUrl,
        videoResultName: result.fileName,
        timestamp: Date.now(),
      });
      showToast('Video auto-edit completed!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Video editing failed.';
      await onAppendMessage(threadId, {
        id: `msg_${Date.now()}_evid`,
        role: 'assistant',
        content: '',
        error: msg,
        model: selectedModel,
        timestamp: Date.now(),
      });
      showToast(msg, 'error');
    } finally {
      setVideoEditProcessing(false);
    }
  };

  const sendMessageFlow = async (promptOverride?: string, regenerateMode = false) => {
    const text = (promptOverride ?? inputText).trim();

    // If a video is attached, open the Editing Confirmation Panel instead of sending video to /chat!
    if (attachedVideo && !regenerateMode) {
      if (text) setVideoEditPrompt(text);
      setVideoConfirmOpen(true);
      return;
    }

    if (!text || isSending) return;

    const threadId = activeThreadId || onNewThread();

    // Detect video editing intent when no video is attached
    if (!regenerateMode && isVideoEditIntent(text)) {
      setInputText('');
      await onAppendMessage(threadId, {
        id: `msg_${Date.now()}_u`,
        role: 'user',
        content: text,
        language,
        timestamp: Date.now(),
      });
      await onAppendMessage(threadId, {
        id: `msg_${Date.now()}_askvid`,
        role: 'assistant',
        content:
          'I detected that you want to edit a video. Please attach a video file here using the Video button below (or open the AI Video Editor workspace) so I can send it directly to `/video/auto-edit`.',
        timestamp: Date.now(),
        suggestedAction: {
          label: 'Attach Video to Edit',
          type: 'attach-video-for-edit',
          payload: {instruction: text},
        },
      });
      return;
    }

    const imageSnapshot = attachedImage;
    if (!regenerateMode) {
      setInputText('');
      if (imageSnapshot) {
        setAttachedImage(null);
      }
      await onAppendMessage(threadId, {
        id: `msg_${Date.now()}_u`,
        role: 'user',
        content: text,
        language,
        ...(imageSnapshot
          ? {
              attachmentName: imageSnapshot.file.name,
              attachmentType: 'image' as const,
              attachmentSize: imageSnapshot.file.size,
              attachmentPreviewUrl: imageSnapshot.previewUrl,
            }
          : {}),
        timestamp: Date.now(),
      });
    }

    setIsSending(true);
    try {
      const langHint = buildLanguageSystemHint(language);
      const historyContext = messages
        .slice(-6)
        .filter((m) => !m.error && m.content)
        .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content.slice(0, 500)}`)
        .join('\n');

      const composedPrompt = [
        `System guidance: You are LEGEND AI, a helpful multilingual assistant supporting English, Urdu, and Roman Urdu. ${langHint}`,
        historyContext ? `Recent conversation:\n${historyContext}` : '',
        `User message: ${text}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await sendChatMessage(composedPrompt, selectedModel);
      const assistantMsg: AiChatMessage = {
        id: `msg_${Date.now()}_a`,
        role: 'assistant',
        content: res.reply || '',
        model: res.model || selectedModel,
        language,
        timestamp: Date.now(),
      };

      if (regenerateMode) {
        onReplaceLastAssistantMessage(threadId, assistantMsg);
      } else {
        await onAppendMessage(threadId, assistantMsg);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach /chat backend.';
      await onAppendMessage(threadId, {
        id: `msg_${Date.now()}_err`,
        role: 'assistant',
        content: '',
        error: message,
        model: selectedModel,
        timestamp: Date.now(),
      });
      showToast(message, 'error');
    } finally {
      setIsSending(false);
    }
  };

  const handleRegenerate = async () => {
    const lastUser = [...messages]
      .reverse()
      .find((m) => m.role === 'user' && m.attachmentType !== 'video');
    if (!lastUser) {
      showToast('No text prompt available to regenerate.', 'info');
      return;
    }
    await sendMessageFlow(lastUser.content, true);
  };

  return (
    <div className="flex-1 min-h-0 flex bg-[#0B1020] overflow-hidden pb-12 md:pb-0">
      {/* Collapsible Conversations Sidebar */}
      {sidebarOpen && (
        <aside
          aria-label="Conversations history"
          className="w-72 bg-[#111827] border-r border-white/[0.08] flex flex-col shrink-0 min-h-0"
        >
          <div className="p-3 border-b border-white/[0.08] space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onNewThread()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
              >
                <MessageSquarePlus className="w-4 h-4" />
                <span>New Chat</span>
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Collapse conversations"
                className="p-2 rounded-lg bg-[#172033] hover:bg-[#1F2B44] text-[#94A3B8] hover:text-white"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations..."
                className="w-full bg-[#0B1020] border border-white/[0.08] rounded-md pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#6366F1]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            <div className="px-2 py-1 text-[11px] text-[#94A3B8]">
              Local Browser Conversations
            </div>
            {filteredThreads.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-[#94A3B8]">
                No conversations yet. Click New Chat to begin.
              </div>
            ) : (
              filteredThreads.map((t) => {
                const isActive = t.id === activeThreadId;
                return (
                  <div
                    key={t.id}
                    className={`group rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 transition-colors ${
                      isActive
                        ? 'bg-[#172033] border border-indigo-500/40 text-white'
                        : 'hover:bg-[#172033]/60 text-[#94A3B8] border border-transparent'
                    }`}
                  >
                    {editingThreadId === t.id ? (
                      <div className="flex items-center gap-1 flex-1 min-w-0">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onRenameThread(t.id, editingTitle.trim() || t.title);
                              setEditingThreadId(null);
                            }
                          }}
                          autoFocus
                          className="flex-1 min-w-0 bg-[#0B1020] border border-[#6366F1] rounded px-1.5 py-0.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onRenameThread(t.id, editingTitle.trim() || t.title);
                            setEditingThreadId(null);
                          }}
                          className="p-1 text-[#38BDF8]"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onSelectThread(t.id)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="text-xs font-medium text-white truncate">{t.title}</div>
                          <div className="text-[11px] text-[#94A3B8] truncate">
                            {t.lastMessagePreview || 'Empty chat'}
                          </div>
                        </button>
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingThreadId(t.id);
                              setEditingTitle(t.title);
                            }}
                            title="Rename"
                            className="p-1 rounded hover:bg-white/10 text-[#94A3B8] hover:text-white"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteThread(t.id)}
                            title="Delete"
                            className="p-1 rounded hover:bg-rose-500/20 text-[#94A3B8] hover:text-rose-300"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="p-2.5 border-t border-white/[0.08] flex items-center justify-between gap-2 shrink-0 bg-[#0F1526]">
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex items-center gap-2 min-w-0 flex-1 px-2 py-1.5 rounded-lg hover:bg-[#172033] text-left"
            >
              <UserIcon className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-white truncate">{userDisplayName}</div>
                <div className="text-[10px] text-[#94A3B8]">Guest Browser Session</div>
              </div>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              title="Settings"
              className="p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#172033]"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </aside>
      )}

      {/* Main Chat Viewport */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        {/* Chat Top Bar */}
        <div className="h-12 px-4 border-b border-white/[0.08] bg-[#111827] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Show conversations"
                className="p-1.5 rounded-lg bg-[#172033] hover:bg-[#1F2B44] text-white"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}
            <select
              value={selectedModel}
              onChange={(e) => onSelectModel(e.target.value)}
              aria-label="Chat AI model"
              className="bg-[#172033] border border-white/[0.08] rounded-md px-2.5 py-1 text-xs font-medium text-white"
            >
              {availableModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Globe className="w-3.5 h-3.5 text-[#94A3B8] hidden sm:inline" />
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as ChatLanguage)}
              aria-label="Assistant language"
              className="bg-[#172033] border border-white/[0.08] rounded-md px-2.5 py-1 text-xs text-white"
            >
              <option value="auto">Auto Language</option>
              <option value="en">English</option>
              <option value="roman-ur">Roman Urdu</option>
              <option value="ur">Urdu (اردو)</option>
            </select>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.length === 0 ? (
              <div className="py-10 space-y-6">
                <div className="text-center space-y-2">
                  <div className="w-11 h-11 rounded-xl bg-[#172033] border border-indigo-500/40 flex items-center justify-center mx-auto">
                    <Sparkles className="w-5 h-5 text-[#38BDF8]" />
                  </div>
                  <h1 className="text-2xl font-bold text-white">LEGEND AI Assistant</h1>
                  <p className="text-xs text-[#94A3B8] max-w-md mx-auto leading-relaxed">
                    Chat in English, Urdu, or Roman Urdu. Attach a video to send directly to the AI Auto Video Editor, or ask anything.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {STARTER_PROMPTS.map((sp) => (
                    <button
                      key={sp.label}
                      type="button"
                      onClick={() => {
                        onChangeLanguage(sp.lang);
                        void sendMessageFlow(sp.text);
                      }}
                      className="p-4 rounded-xl bg-[#172033] hover:bg-[#1E2942] border border-white/[0.08] text-left transition-colors space-y-1"
                    >
                      <div className="text-[11px] font-medium text-[#38BDF8]">{sp.label}</div>
                      <div className="text-xs text-white leading-relaxed">{sp.text}</div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isLastAssistant =
                  msg.role === 'assistant' && idx === messages.length - 1 && !msg.videoResultUrl;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-2 ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    {msg.attachmentPreviewUrl && msg.attachmentType === 'image' && (
                      <div className="rounded-xl overflow-hidden border border-white/10 bg-[#172033] max-w-xs">
                        <img
                          src={msg.attachmentPreviewUrl}
                          alt={msg.attachmentName || 'Image attachment'}
                          className="max-h-48 w-full object-cover"
                        />
                        <div className="px-2.5 py-1 text-[10px] text-[#94A3B8] font-mono-tabular truncate">
                          {msg.attachmentName}
                          {msg.attachmentSize ? ` · ${formatBytes(msg.attachmentSize)}` : ''}
                        </div>
                      </div>
                    )}

                    {msg.attachmentPreviewUrl && msg.attachmentType === 'video' && (
                      <div className="rounded-xl overflow-hidden border border-white/10 bg-[#172033] max-w-xs">
                        <video
                          src={msg.attachmentPreviewUrl}
                          controls
                          muted
                          className="max-h-44 w-full bg-black"
                        />
                        <div className="px-2.5 py-1 text-[10px] text-[#94A3B8] font-mono-tabular truncate">
                          {msg.attachmentName}
                          {msg.attachmentSize ? ` · ${formatBytes(msg.attachmentSize)}` : ''}
                        </div>
                      </div>
                    )}

                    <div
                      className={`max-w-[90%] rounded-2xl px-4 py-3 ${
                        msg.role === 'user'
                          ? 'bg-[#6366F1] text-white text-sm leading-relaxed rounded-br-sm whitespace-pre-wrap'
                          : msg.error
                            ? 'bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs'
                            : 'bg-[#172033] border border-white/[0.08] text-white rounded-bl-sm'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        msg.content
                      ) : msg.error ? (
                        <div className="flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          <span>{msg.error}</span>
                        </div>
                      ) : (
                        <MarkdownMessage content={msg.content} />
                      )}

                      {msg.videoResultUrl && (
                        <div className="mt-3 pt-3 border-t border-white/[0.08] space-y-2.5">
                          <video
                            src={msg.videoResultUrl}
                            controls
                            className="w-full max-w-md max-h-64 rounded-lg bg-black border border-white/10"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={msg.videoResultUrl}
                              download={msg.videoResultName || 'LEGEND_AI_AUTO_EDITED.mp4'}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-white text-xs font-semibold"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download {msg.videoResultName || 'LEGEND_AI_AUTO_EDITED.mp4'}</span>
                            </a>
                          </div>
                        </div>
                      )}
                    </div>

                    {msg.role === 'assistant' && !msg.error && (
                      <div className="flex flex-wrap items-center gap-3 px-1 text-[11px] text-[#94A3B8]">
                        {msg.model && <span className="font-mono-tabular">{msg.model}</span>}
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(msg.content);
                            setCopiedId(msg.id);
                            showToast('Response copied to clipboard.', 'success');
                            window.setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 hover:text-white transition-colors"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>

                        {isLastAssistant && (
                          <button
                            type="button"
                            onClick={handleRegenerate}
                            disabled={isSending}
                            className="inline-flex items-center gap-1 hover:text-white transition-colors disabled:opacity-40"
                          >
                            <RotateCw className="w-3 h-3" />
                            <span>Regenerate</span>
                          </button>
                        )}

                        {msg.suggestedAction?.type === 'attach-video-for-edit' && (
                          <>
                            <button
                              type="button"
                              onClick={() => videoInputRef.current?.click()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#6366F1] hover:bg-indigo-500 text-white font-medium"
                            >
                              <Film className="w-3 h-3" />
                              <span>Attach Video</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenAutoVideoEditor(
                                  String(msg.suggestedAction?.payload?.instruction || '')
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#172033] hover:bg-[#1F2B44] border border-white/10 text-white"
                            >
                              <Sparkles className="w-3 h-3 text-[#38BDF8]" />
                              <span>Open AI Video Editor</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {(isSending || videoEditProcessing) && (
              <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
                <span>
                  {videoEditProcessing
                    ? 'Sending video to /video/auto-edit and rendering MP4...'
                    : 'Generating response...'}
                </span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Composer + Inline Video Editing Confirmation Panel */}
        <div className="p-3 sm:p-4 border-t border-white/[0.08] bg-[#111827] shrink-0">
          <div className="max-w-3xl mx-auto space-y-2.5">
            {/* Video Editing Confirmation Panel */}
            {attachedVideo && videoConfirmOpen && (
              <form
                onSubmit={handleConfirmVideoAutoEdit}
                className="p-4 rounded-xl bg-[#172033] border border-indigo-500/40 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <video
                      src={attachedVideo.previewUrl}
                      muted
                      className="w-16 h-11 rounded object-cover bg-black shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        Video Editing Confirmation · {attachedVideo.file.name}
                      </div>
                      <div className="text-[11px] text-[#94A3B8] font-mono-tabular">
                        {formatBytes(attachedVideo.file.size)} · Sends directly to POST /video/auto-edit
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearAttachments}
                    aria-label="Remove video"
                    className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">
                    Editing Instruction
                  </label>
                  <input
                    type="text"
                    value={videoEditPrompt}
                    onChange={(e) => setVideoEditPrompt(e.target.value)}
                    placeholder="e.g. Make my video cinematic."
                    className="w-full bg-[#0B1020] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#6366F1]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={clearAttachments}
                    className="px-3 py-1.5 rounded-lg bg-[#111827] hover:bg-white/10 text-xs text-[#94A3B8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={videoEditProcessing}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {videoEditProcessing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{videoEditProcessing ? 'Processing MP4...' : 'Edit Video Now'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Image Attachment Preview (with honest text-only notice) */}
            {attachedImage && (
              <div className="p-2.5 rounded-xl bg-[#172033] border border-white/[0.08] flex items-center gap-3">
                <img
                  src={attachedImage.previewUrl}
                  alt={attachedImage.file.name}
                  className="w-12 h-12 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-white truncate">
                    {attachedImage.file.name}
                  </div>
                  <div className="text-[11px] text-[#94A3B8] font-mono-tabular">
                    {formatBytes(attachedImage.file.size)} · Note: /chat currently processes text messages only.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearAttachments}
                  aria-label="Remove image"
                  className="p-1 text-[#94A3B8] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessageFlow();
              }}
              className="flex items-end gap-2 bg-[#172033] border border-white/[0.1] rounded-xl p-2 focus-within:border-[#6366F1]"
            >
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleSelectImage(f);
                  e.target.value = '';
                }}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*,.mp4,.mov,.webm,.mkv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleSelectVideo(f);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                title="Attach Image"
                className="p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#111827] shrink-0"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                title="Attach Video to Edit"
                className="p-2 rounded-lg text-[#94A3B8] hover:text-[#38BDF8] hover:bg-[#111827] shrink-0"
              >
                <Film className="w-4 h-4" />
              </button>

              <textarea
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessageFlow();
                  }
                }}
                placeholder="Message LEGEND AI (Enter to send, Shift+Enter for new line)..."
                className="flex-1 bg-transparent px-2 py-2 text-sm text-white placeholder:text-[#94A3B8] focus:outline-none resize-none max-h-36"
              />

              <button
                type="submit"
                disabled={isSending || videoEditProcessing || (!inputText.trim() && !attachedVideo)}
                aria-label="Send message"
                className="p-2.5 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-white disabled:opacity-40 shrink-0 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
