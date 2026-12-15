import React, {useCallback, useEffect, useState} from 'react';
import {AiAutoEditorView} from './components/AiAutoEditorView';
import {AiChatWorkspace} from './components/AiChatWorkspace';
import {AiImageToolsView} from './components/AiImageToolsView';
import {AiStudioView} from './components/AiStudioView';
import {AssetPanel} from './components/AssetPanel';
import {AuthModal} from './components/AuthModal';
import {DashboardView} from './components/DashboardView';
import {ExportView} from './components/ExportView';
import {HomeView} from './components/HomeView';
import {InspectorPanel} from './components/InspectorPanel';
import {LeftSidebar} from './components/LeftSidebar';
import {SettingsView} from './components/SettingsView';
import {SystemStatusView} from './components/SystemStatusView';
import {Timeline} from './components/Timeline';
import {TopNav} from './components/TopNav';
import {VideoPlayer} from './components/VideoPlayer';
import {
  FALLBACK_MODELS,
  fetchAvailableModels,
  sendChatMessage,
} from './services/legendApi';
import {useEditorStore} from './store/useEditorStore';
import {
  AiChatMessage,
  AspectRatio,
  ChatLanguage,
  ChatThread,
  EditorToolTab,
  FilterPreset,
  MediaItem,
  PlatformSection,
  PlaybackSpeed,
  RightPanelMode,
  SavedImageItem,
} from './types/editor';
import {parseNaturalLanguageAction} from './utils/aiCommandParser';

const LOCAL_CHATS_KEY = 'legend_ai_studio_chats_v2';
const LOCAL_IMAGES_KEY = 'legend_ai_studio_images_v2';
const LOCAL_LANG_KEY = 'legend_ai_studio_language_v2';
const LOCAL_GUEST_NAME_KEY = 'legend_ai_studio_guest_name_v2';

function loadLocalChats(): ChatThread[] {
  try {
    const raw = localStorage.getItem(LOCAL_CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalChats(threads: ChatThread[]): void {
  try {
    // Strip transient blob object URLs before serializing to localStorage
    const sanitized = threads.map((t) => ({
      ...t,
      messages: t.messages.map((m) => ({
        ...m,
        attachmentPreviewUrl:
          m.attachmentPreviewUrl && m.attachmentPreviewUrl.startsWith('blob:')
            ? undefined
            : m.attachmentPreviewUrl,
        videoResultUrl: undefined,
      })),
    }));
    localStorage.setItem(LOCAL_CHATS_KEY, JSON.stringify(sanitized.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

function loadLocalSavedImages(): SavedImageItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_IMAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalSavedImages(items: SavedImageItem[]): void {
  try {
    localStorage.setItem(LOCAL_IMAGES_KEY, JSON.stringify(items.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

function loadLocalLanguage(): ChatLanguage {
  try {
    const saved = localStorage.getItem(LOCAL_LANG_KEY);
    if (saved === 'en' || saved === 'ur' || saved === 'roman-ur' || saved === 'auto') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'auto';
}

function loadLocalGuestName(): string {
  try {
    return localStorage.getItem(LOCAL_GUEST_NAME_KEY) || 'Guest';
  } catch {
    return 'Guest';
  }
}

export default function App() {
  const store = useEditorStore();
  const [activeSection, setActiveSection] = useState<PlatformSection>('dashboard');
  const [editorTool, setEditorTool] = useState<EditorToolTab>('media');
  const [rightPanelMode, setRightPanelMode] = useState<RightPanelMode>('inspector');
  const [isTheaterPreview, setIsTheaterPreview] = useState(false);
  const [autoEditInitialInstruction, setAutoEditInitialInstruction] = useState<string | undefined>(
    undefined
  );

  // Guest profile / Auth modal state
  const [guestDisplayName, setGuestDisplayName] = useState<string>(() => loadLocalGuestName());
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // AI Models, Language & Local Chat/Image History
  const [availableModels, setAvailableModels] = useState<string[]>(FALLBACK_MODELS);
  const [selectedModel, setSelectedModel] = useState<string>(FALLBACK_MODELS[0]);
  const [language, setLanguage] = useState<ChatLanguage>(() => loadLocalLanguage());
  const [chatThreads, setChatThreads] = useState<ChatThread[]>(() => loadLocalChats());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(
    () => loadLocalChats()[0]?.id || null
  );
  const [savedImages, setSavedImages] = useState<SavedImageItem[]>(() => loadLocalSavedImages());

  // Inline Manual Editor AI Assistant state
  const [editorChatMessages, setEditorChatMessages] = useState<AiChatMessage[]>([]);
  const [isEditorChatLoading, setIsEditorChatLoading] = useState(false);

  // Fetch available LLM models from LEGEND AI STUDIO backend
  useEffect(() => {
    let mounted = true;
    fetchAvailableModels()
      .then((res) => {
        if (!mounted) return;
        setAvailableModels(res.available_models);
        if (res.default_model) setSelectedModel(res.default_model);
      })
      .catch(() => {
        // Keep fallback models while backend wakes up
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    saveLocalChats(chatThreads);
  }, [chatThreads]);

  useEffect(() => {
    saveLocalSavedImages(savedImages);
  }, [savedImages]);

  const handleChangeLanguage = useCallback((nextLang: ChatLanguage) => {
    setLanguage(nextLang);
    try {
      localStorage.setItem(LOCAL_LANG_KEY, nextLang);
    } catch {
      // ignore
    }
  }, []);

  const handleUpdateGuestName = useCallback((name: string) => {
    setGuestDisplayName(name);
    try {
      localStorage.setItem(LOCAL_GUEST_NAME_KEY, name);
    } catch {
      // ignore
    }
  }, []);

  const handleSaveProject = useCallback(async () => {
    await store.saveNow();
  }, [store]);

  // Desktop editing keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeSection !== 'editor' || editorTool === 'export') return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveProject();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        store.setIsPlaying(!store.isPlaying);
        return;
      }

      if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        if (store.selectedClipId) {
          store.splitClipAtTime(store.selectedClipId, store.playhead);
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selectedClipId) {
          store.deleteClip(store.selectedClipId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSection, editorTool, store, handleSaveProject]);

  // Chat thread handlers
  const handleNewThread = useCallback((): string => {
    const now = Date.now();
    const newThread: ChatThread = {
      id: `chat_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: 'New Conversation',
      language,
      model: selectedModel,
      messageCount: 0,
      lastMessagePreview: '',
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    setChatThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(newThread.id);
    return newThread.id;
  }, [language, selectedModel]);

  const handleNewChatAndNavigate = useCallback(() => {
    handleNewThread();
    setActiveSection('ai-chat');
    setIsTheaterPreview(false);
  }, [handleNewThread]);

  const handleRenameThread = useCallback((id: string, title: string) => {
    const clean = title.trim() || 'Conversation';
    setChatThreads((prev) =>
      prev.map((t) => (t.id === id ? {...t, title: clean, updatedAt: Date.now()} : t))
    );
  }, []);

  const handleDeleteThread = useCallback(
    (id: string) => {
      setChatThreads((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (activeThreadId === id) {
          setActiveThreadId(next[0]?.id || null);
        }
        return next;
      });
    },
    [activeThreadId]
  );

  const handleAppendMessage = useCallback(async (threadId: string, msg: AiChatMessage) => {
    const preview = (msg.content || msg.error || '').slice(0, 140);
    setChatThreads((prev) =>
      prev.map((t) => {
        if (t.id !== threadId) return t;
        const updatedMsgs = [...t.messages, msg];
        const nextTitle =
          t.title === 'New Conversation' && msg.role === 'user' && msg.content.trim()
            ? msg.content.trim().slice(0, 48)
            : t.title;
        return {
          ...t,
          title: nextTitle,
          messageCount: updatedMsgs.length,
          lastMessagePreview: preview,
          messages: updatedMsgs,
          updatedAt: Date.now(),
        };
      })
    );
  }, []);

  const handleReplaceLastAssistantMessage = useCallback(
    (threadId: string, msg: AiChatMessage) => {
      setChatThreads((prev) =>
        prev.map((t) => {
          if (t.id !== threadId) return t;
          const msgs = [...t.messages];
          if (msgs.length > 0 && msgs[msgs.length - 1].role === 'assistant') {
            msgs[msgs.length - 1] = msg;
          } else {
            msgs.push(msg);
          }
          return {
            ...t,
            messages: msgs,
            lastMessagePreview: (msg.content || msg.error || '').slice(0, 140),
            updatedAt: Date.now(),
          };
        })
      );
    },
    []
  );

  const handleSaveImageRecord = useCallback(async (item: SavedImageItem) => {
    setSavedImages((prev) => [item, ...prev]);
  }, []);

  const handleDeleteImageRecord = useCallback(async (id: string) => {
    setSavedImages((prev) => prev.filter((img) => img.id !== id));
  }, []);

  const handleExecuteAiAction = useCallback(
    (action: NonNullable<AiChatMessage['suggestedAction']>) => {
      if (action.type === 'open-auto-editor') {
        setAutoEditInitialInstruction(
          typeof action.payload.instruction === 'string' ? action.payload.instruction : undefined
        );
        setActiveSection('ai-auto-edit');
      } else if (action.type === 'set-aspect-ratio') {
        store.updateProjectMeta({aspectRatio: action.payload.aspectRatio as AspectRatio});
      } else if (action.type === 'split-at-playhead') {
        const targetId =
          store.selectedClipId ||
          store.project.clips.find(
            (c) => store.playhead > c.startTime + 0.15 && store.playhead < c.startTime + c.duration - 0.15
          )?.id;
        if (targetId) {
          store.splitClipAtTime(targetId, store.playhead);
        }
      } else if (action.type === 'set-speed' && store.selectedClipId) {
        store.updateClip(store.selectedClipId, {speed: action.payload.speed as PlaybackSpeed});
      } else if (action.type === 'apply-filter' && store.selectedClipId) {
        store.updateClip(store.selectedClipId, {
          filterPreset: action.payload.filterPreset as FilterPreset,
        });
      } else if (action.type === 'add-text') {
        store.addTextOrSubtitleClip({
          kind: 'text',
          text: String(action.payload.text || 'Studio Title'),
          startTime: store.playhead,
          duration: 4,
        });
      }
    },
    [store]
  );

  const handleOpenInManualEditor = useCallback(
    async (opts: {
      fileName: string;
      mediaItem: MediaItem;
      blob: Blob;
      projectType: 'AI Auto Edit' | 'Video Trim';
    }) => {
      await store.createAndOpenProject(
        `${opts.projectType} · ${opts.fileName.slice(0, 26)}`,
        '16:9',
        opts.projectType
      );
      store.registerMediaItem(opts.mediaItem, opts.blob);
      store.addMediaToTimeline(opts.mediaItem, 0);
      setEditorTool('media');
      setActiveSection('editor');
    },
    [store]
  );

  const handleSendEditorChat = useCallback(
    async (userMessage: string, model: string) => {
      const userEntry: AiChatMessage = {
        id: `msg_${Date.now()}_u`,
        role: 'user',
        content: userMessage,
        timestamp: Date.now(),
      };
      const suggestedAction = parseNaturalLanguageAction(userMessage);
      setEditorChatMessages((prev) => [...prev, userEntry]);
      setIsEditorChatLoading(true);

      const contextSummary = [
        `[Editor Context] Project "${store.project.name}", Aspect Ratio: ${store.project.aspectRatio}, Clips: ${store.project.clips.length}, Playhead: ${store.playhead.toFixed(1)}s`,
        store.selectedClip
          ? `Selected Clip: "${store.selectedClip.name}" (${store.selectedClip.type}, ${store.selectedClip.duration.toFixed(1)}s, speed ${store.selectedClip.speed}x, filter ${store.selectedClip.filterPreset})`
          : 'Selected Clip: None',
      ].join('. ');

      try {
        const fullPrompt = `${contextSummary}\n\nUser request: ${userMessage}`;
        const res = await sendChatMessage(fullPrompt, model);
        setEditorChatMessages((prev) => [
          ...prev,
          {
            id: `msg_${Date.now()}_a`,
            role: 'assistant',
            content: res.reply || '',
            model: res.model || model,
            timestamp: Date.now(),
            suggestedAction,
          },
        ]);
      } catch (err) {
        setEditorChatMessages((prev) => [
          ...prev,
          {
            id: `msg_${Date.now()}_e`,
            role: 'assistant',
            content: '',
            error:
              err instanceof Error ? err.message : 'Unable to reach LEGEND AI STUDIO backend.',
            model,
            timestamp: Date.now(),
            suggestedAction,
          },
        ]);
      } finally {
        setIsEditorChatLoading(false);
      }
    },
    [store.project, store.playhead, store.selectedClip]
  );

  const handleDropMediaOnTrack = useCallback(
    (mediaId: string, trackId: string, time: number) => {
      const item = store.project.media.find((m) => m.id === mediaId);
      if (!item) return;
      store.addMediaToTimeline(item, time, trackId);
    },
    [store]
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0B1020] text-[#FFFFFF]">
      <TopNav
        activeSection={activeSection}
        onNavigate={(sec) => {
          setActiveSection(sec);
          if (sec !== 'editor') setIsTheaterPreview(false);
        }}
        onNewChat={handleNewChatAndNavigate}
        projectName={store.project.name}
        onRenameProject={(name) => store.updateProjectMeta({name})}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        onUndo={store.undo}
        onRedo={store.redo}
        onSave={() => void handleSaveProject()}
        isSaving={store.isSaving}
        lastSavedAt={store.lastSavedAt}
        isTheaterPreview={isTheaterPreview}
        onToggleTheaterPreview={() => setIsTheaterPreview((v) => !v)}
        onOpenExport={() => {
          setActiveSection('editor');
          setEditorTool('export');
          setIsTheaterPreview(false);
        }}
        rightPanelMode={rightPanelMode}
        onToggleAiAssistant={() => {
          setRightPanelMode((m) => (m === 'ai-assistant' ? 'inspector' : 'ai-assistant'));
          setActiveSection('editor');
          if (editorTool === 'export') setEditorTool('media');
        }}
        userDisplayName={guestDisplayName}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <LeftSidebar
          activeSection={activeSection}
          onSelectSection={(sec) => {
            setActiveSection(sec);
            if (sec !== 'editor') {
              setIsTheaterPreview(false);
            } else if (editorTool === 'export') {
              setEditorTool('media');
            }
          }}
          onNewChat={handleNewChatAndNavigate}
        />

        {activeSection === 'dashboard' && (
          <DashboardView
            projects={store.projectIndex}
            chatThreads={chatThreads}
            onNavigate={setActiveSection}
            onNewChat={handleNewChatAndNavigate}
            onOpenProject={async (id) => {
              await store.openProject(id);
              setEditorTool('media');
              setActiveSection('editor');
            }}
            onOpenChatThread={(id) => {
              setActiveThreadId(id);
              setActiveSection('ai-chat');
            }}
          />
        )}

        {activeSection === 'ai-chat' && (
          <AiChatWorkspace
            threads={chatThreads}
            activeThreadId={activeThreadId}
            onSelectThread={(id) => setActiveThreadId(id)}
            onNewThread={handleNewThread}
            onRenameThread={handleRenameThread}
            onDeleteThread={handleDeleteThread}
            onAppendMessage={handleAppendMessage}
            onReplaceLastAssistantMessage={handleReplaceLastAssistantMessage}
            availableModels={availableModels}
            selectedModel={selectedModel}
            onSelectModel={setSelectedModel}
            language={language}
            onChangeLanguage={handleChangeLanguage}
            userDisplayName={guestDisplayName}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenSettings={() => setActiveSection('settings')}
            onNavigate={setActiveSection}
            onOpenAutoVideoEditor={(instr) => {
              setAutoEditInitialInstruction(instr);
              setActiveSection('ai-auto-edit');
            }}
          />
        )}

        {activeSection === 'ai-image-gen' && (
          <AiImageToolsView
            savedImages={savedImages}
            onSaveImageRecord={handleSaveImageRecord}
            onDeleteImageRecord={handleDeleteImageRecord}
            onAddToMediaLibrary={(item, blob) => {
              store.registerMediaItem(item, blob);
            }}
          />
        )}

        {activeSection === 'ai-video-gen' && <AiStudioView onNavigate={setActiveSection} />}

        {activeSection === 'ai-auto-edit' && (
          <AiAutoEditorView
            availableModels={availableModels}
            selectedModel={selectedModel}
            onSelectModel={setSelectedModel}
            initialInstruction={autoEditInitialInstruction}
            onOpenInManualEditor={handleOpenInManualEditor}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'projects' && (
          <HomeView
            currentProjectId={store.project.id}
            projects={store.projectIndex}
            onCreateProject={async (name, ratio) => {
              await store.createAndOpenProject(name, ratio, 'Manual Video');
              setEditorTool('media');
            }}
            onOpenProject={async (id) => {
              await store.openProject(id);
              setEditorTool('media');
            }}
            onDuplicateProject={store.duplicateProject}
            onDeleteProject={store.deleteProject}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'status' && <SystemStatusView />}

        {activeSection === 'settings' && (
          <SettingsView
            project={store.project}
            onUpdateProjectMeta={store.updateProjectMeta}
            preferences={store.preferences}
            onUpdatePreferences={store.updatePreferences}
            onResetWorkspace={async () => {
              await store.createAndOpenProject('Untitled Studio Project', '16:9', 'Manual Video');
            }}
            language={language}
            onChangeLanguage={handleChangeLanguage}
            availableModels={availableModels}
            selectedModel={selectedModel}
            onSelectModel={setSelectedModel}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'editor' && editorTool === 'export' && (
          <ExportView
            project={store.project}
            selectedModel={selectedModel}
            onUpdateProjectMeta={store.updateProjectMeta}
            onBackToEditor={() => setEditorTool('media')}
          />
        )}

        {activeSection === 'editor' && editorTool !== 'export' && (
          <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden pb-12 md:pb-0">
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {!isTheaterPreview && (
                <AssetPanel
                  activeTool={editorTool}
                  onChangeTool={setEditorTool}
                  media={store.project.media}
                  mediaObjectUrls={store.mediaObjectUrls}
                  selectedClip={store.selectedClip}
                  onRegisterMedia={store.registerMediaItem}
                  onRemoveMedia={store.removeMediaItem}
                  onAddMediaToTimeline={(item) => store.addMediaToTimeline(item)}
                  onUpdateClip={(id, patch) => store.updateClip(id, patch)}
                  onOpenAiAutoEdit={() => setActiveSection('ai-auto-edit')}
                />
              )}

              <VideoPlayer
                project={store.project}
                mediaObjectUrls={store.mediaObjectUrls}
                playhead={store.playhead}
                setPlayhead={store.setPlayhead}
                isPlaying={store.isPlaying}
                setIsPlaying={store.setIsPlaying}
                projectDuration={store.projectDuration}
                selectedClipId={store.selectedClipId}
                onSelectClip={store.setSelectedClipId}
                onUpdateClip={store.updateClip}
                onChangeAspectRatio={(aspectRatio) => store.updateProjectMeta({aspectRatio})}
                preferences={store.preferences}
                onChangePreviewQuality={(previewQuality) =>
                  store.updatePreferences({previewQuality})
                }
                isTheaterPreview={isTheaterPreview}
                onToggleTheaterPreview={() => setIsTheaterPreview((v) => !v)}
              />

              {!isTheaterPreview && (
                <InspectorPanel
                  rightPanelMode={rightPanelMode}
                  onChangeRightPanelMode={setRightPanelMode}
                  selectedClip={store.selectedClip}
                  onUpdateClip={store.updateClip}
                  onDeleteClip={store.deleteClip}
                  chatMessages={editorChatMessages}
                  onSendChat={handleSendEditorChat}
                  availableModels={availableModels}
                  selectedModel={selectedModel}
                  onSelectModel={setSelectedModel}
                  isChatLoading={isEditorChatLoading}
                  onExecuteAiAction={handleExecuteAiAction}
                />
              )}
            </div>

            {!isTheaterPreview && (
              <Timeline
                tracks={store.project.tracks}
                clips={store.project.clips}
                media={store.project.media}
                playhead={store.playhead}
                setPlayhead={store.setPlayhead}
                setIsPlaying={store.setIsPlaying}
                selectedClipId={store.selectedClipId}
                onSelectClip={store.setSelectedClipId}
                onUpdateClip={store.updateClip}
                onSplitClip={store.splitClipAtTime}
                onDeleteClip={store.deleteClip}
                onDuplicateClip={store.duplicateClip}
                onAddTrack={store.addTrack}
                onToggleTrackFlag={store.toggleTrackFlag}
                zoomPxPerSec={store.zoomPxPerSec}
                setZoomPxPerSec={store.setZoomPxPerSec}
                snapEnabled={store.preferences.snapToGrid}
                onToggleSnap={() =>
                  store.updatePreferences({snapToGrid: !store.preferences.snapToGrid})
                }
                projectDuration={store.projectDuration}
                onDropMediaOnTrack={handleDropMediaOnTrack}
              />
            )}
          </main>
        )}
      </div>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        userDisplayName={guestDisplayName}
        onUpdateGuestName={handleUpdateGuestName}
        preferredLanguage={language}
        onChangeLanguage={handleChangeLanguage}
      />
    </div>
  );
}
