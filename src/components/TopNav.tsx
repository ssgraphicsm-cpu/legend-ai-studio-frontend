import React, {useState} from 'react';
import {
  Check,
  Download,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  User as UserIcon,
} from 'lucide-react';
import {PlatformSection, RightPanelMode} from '../types/editor';

interface TopNavProps {
  activeSection: PlatformSection;
  onNavigate: (sec: PlatformSection) => void;
  onNewChat: () => void;
  projectName: string;
  onRenameProject: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  isSaving: boolean;
  lastSavedAt: number | null;
  isTheaterPreview: boolean;
  onToggleTheaterPreview: () => void;
  onOpenExport: () => void;
  rightPanelMode: RightPanelMode;
  onToggleAiAssistant: () => void;
  userDisplayName: string;
  onOpenAuth: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeSection,
  onNavigate,
  onNewChat,
  projectName,
  onRenameProject,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSave,
  isSaving,
  lastSavedAt,
  isTheaterPreview,
  onToggleTheaterPreview,
  onOpenExport,
  rightPanelMode,
  onToggleAiAssistant,
  userDisplayName,
  onOpenAuth,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(projectName);

  const commitName = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== projectName) {
      onRenameProject(trimmed);
    } else {
      setDraftName(projectName);
    }
    setEditingName(false);
  };

  const savedLabel = isSaving
    ? 'Saving...'
    : lastSavedAt
      ? `Saved ${new Date(lastSavedAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`
      : 'Local';

  const inEditor = activeSection === 'editor';

  return (
    <header className="h-14 bg-[#111827] border-b border-white/[0.08] px-4 flex items-center justify-between gap-8 shrink-0 z-30">
      {/* Zone 1: Brand Wordmark (+ Project Title in Manual Editor) */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex items-center gap-2.5 shrink-0 text-left focus:outline-none"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="32" height="32" rx="8" fill="#172033" />
            <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" stroke="rgba(255,255,255,0.12)" />
            <path
              d="M9 8.5V23.5H15.5"
              stroke="#6366F1"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M17.5 11.5L24 16L17.5 20.5V11.5Z" fill="#38BDF8" />
          </svg>
          <span className="text-sm font-bold tracking-tight text-white whitespace-nowrap">
            LEGEND AI STUDIO
          </span>
        </button>

        {inEditor && (
          <>
            <span className="hidden md:inline text-slate-600 select-none" aria-hidden="true">
              /
            </span>
            {editingName ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={commitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitName();
                    if (e.key === 'Escape') {
                      setDraftName(projectName);
                      setEditingName(false);
                    }
                  }}
                  autoFocus
                  aria-label="Project Name"
                  className="bg-[#0B1020] border border-indigo-500/60 rounded px-2 py-1 text-xs font-medium text-white focus:outline-none w-40 sm:w-52"
                />
                <button
                  type="button"
                  onClick={commitName}
                  className="p-1 rounded text-indigo-400 hover:bg-white/5"
                  aria-label="Confirm project rename"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDraftName(projectName);
                  setEditingName(true);
                }}
                title="Click to rename project"
                className="hidden sm:flex items-center gap-2 text-xs font-medium text-[#94A3B8] hover:text-white px-2 py-1 rounded hover:bg-[#172033] transition-colors truncate max-w-[180px]"
              >
                <span className="truncate">{projectName}</span>
              </button>
            )}
          </>
        )}
      </div>

      {/* Zone 2: Clean single-line Navigation or Editor Toolbar */}
      {inEditor ? (
        <div className="hidden lg:flex items-center gap-1.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#94A3B8] hover:text-white hover:bg-[#172033] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#94A3B8] hover:text-white hover:bg-[#172033] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
          >
            <Redo2 className="w-3.5 h-3.5" />
            <span>Redo</span>
          </button>

          <div className="w-px h-4 bg-white/10 mx-1" />

          <button
            type="button"
            onClick={onSave}
            title="Save project locally"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-white bg-[#172033] hover:bg-[#1F2B44] border border-white/[0.08] transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Save</span>
            <span className="text-[11px] text-[#94A3B8] font-normal">· {savedLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheaterPreview}
            title="Toggle expanded preview"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              isTheaterPreview
                ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'
                : 'text-[#94A3B8] hover:text-white hover:bg-[#172033] border-transparent'
            }`}
          >
            {isTheaterPreview ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span>Preview</span>
          </button>
        </div>
      ) : (
        <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-[#94A3B8]">
          {(
            [
              ['dashboard', 'Dashboard'],
              ['ai-chat', 'AI Chat'],
              ['ai-image-gen', 'Image Generator'],
              ['ai-auto-edit', 'Video Editor'],
              ['status', 'System Status'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                activeSection === id
                  ? 'text-white underline underline-offset-8 decoration-[#6366F1] decoration-2'
                  : ''
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      )}

      {/* Zone 3: Primary Action + Account */}
      <div className="flex items-center gap-2.5 shrink-0">
        {inEditor ? (
          <>
            <button
              type="button"
              onClick={onSave}
              className="lg:hidden p-2 rounded-md text-[#94A3B8] hover:text-white hover:bg-[#172033]"
              aria-label="Save project"
            >
              <Save className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleAiAssistant}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                rightPanelMode === 'ai-assistant'
                  ? 'bg-indigo-600/20 text-indigo-200 border-indigo-500/50'
                  : 'bg-[#172033] text-white hover:bg-[#1F2B44] border-white/[0.08]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="hidden sm:inline">Inspector AI</span>
            </button>
            <button
              type="button"
              onClick={onOpenExport}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#6366F1] hover:bg-indigo-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export MP4</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onNewChat}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#6366F1] hover:bg-indigo-500 transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenAuth}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#172033] hover:bg-[#1F2B44] border border-white/[0.08] text-xs font-medium text-white whitespace-nowrap shrink-0"
        >
          <UserIcon className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span className="max-w-[110px] truncate">{userDisplayName || 'Guest'}</span>
        </button>
      </div>
    </header>
  );
};
