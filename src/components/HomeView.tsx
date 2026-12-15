import React, {useState} from 'react';
import {
  Copy,
  Film,
  FolderOpen,
  HardDrive,
  Info,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {AspectRatio, PlatformSection, ProjectSummary} from '../types/editor';
import {formatDurationCompact} from '../utils/timecode';

interface HomeViewProps {
  currentProjectId: string;
  projects: ProjectSummary[];
  onCreateProject: (name: string, aspectRatio: AspectRatio) => Promise<void>;
  onOpenProject: (id: string) => Promise<void>;
  onDuplicateProject: (id: string) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onNavigate: (sec: PlatformSection) => void;
}

const ASPECT_PRESETS: Array<{ratio: AspectRatio; label: string}> = [
  {ratio: '16:9', label: '16:9 Widescreen'},
  {ratio: '9:16', label: '9:16 Vertical'},
  {ratio: '1:1', label: '1:1 Square'},
  {ratio: '4:5', label: '4:5 Portrait'},
  {ratio: '21:9', label: '21:9 Cinema'},
];

export const HomeView: React.FC<HomeViewProps> = ({
  currentProjectId,
  projects,
  onCreateProject,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
  onNavigate,
}) => {
  const [newName, setNewName] = useState('New Production Cut');
  const [newRatio, setNewRatio] = useState<AspectRatio>('16:9');
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      await onCreateProject(newName.trim() || 'Untitled Studio Project', newRatio);
      onNavigate('editor');
    } finally {
      setCreating(false);
    }
  };

  const sortedProjects = [...projects].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B1020] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header + Create Form */}
        <section className="rounded-2xl bg-[#111827] border border-white/[0.08] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-[#38BDF8]">Projects Dashboard</div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Local Browser Projects
              </h1>
              <p className="text-xs text-[#94A3B8] max-w-2xl leading-relaxed">
                Manage your video editing projects saved locally in this browser.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('ai-auto-edit')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#172033] hover:bg-[#1F2B44] border border-white/[0.08] text-xs font-medium text-white"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>AI Video Editor</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ai-chat')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#172033] hover:bg-[#1F2B44] border border-white/[0.08] text-xs font-medium text-white"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#6366F1]" />
                <span>AI Chat</span>
              </button>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#0B1020] border border-white/[0.08] flex items-start gap-2.5 text-xs text-[#94A3B8]">
            <Info className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
            <span>
              Projects and imported video blobs are stored locally in this browser (IndexedDB / localStorage). Server cloud project sync is not configured yet.
            </span>
          </div>

          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-white/[0.06]">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New project title..."
              aria-label="New project name"
              className="sm:col-span-6 bg-[#0B1020] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#6366F1]"
            />
            <select
              value={newRatio}
              onChange={(e) => setNewRatio(e.target.value as AspectRatio)}
              aria-label="Aspect ratio"
              className="sm:col-span-3 bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#6366F1]"
            >
              {ASPECT_PRESETS.map((p) => (
                <option key={p.ratio} value={p.ratio}>
                  {p.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={creating}
              className="sm:col-span-3 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{creating ? 'Creating...' : 'New Project'}</span>
            </button>
          </form>
        </section>

        {/* Saved Projects List */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-white">
              Saved Projects ({sortedProjects.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('editor')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:text-sky-300"
            >
              <Film className="w-3.5 h-3.5" />
              <span>Open Active Editor</span>
            </button>
          </div>

          {sortedProjects.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[#172033] border border-white/[0.08] text-center space-y-2">
              <FolderOpen className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm font-medium text-white">No saved projects yet</p>
              <p className="text-xs text-[#94A3B8]">
                Create a new project above or send an edited clip from AI Video Editor to the Manual Editor.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {sortedProjects.map((p) => {
                const isActive = p.id === currentProjectId;
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl p-5 bg-[#172033] border transition-colors flex flex-col justify-between gap-4 ${
                      isActive
                        ? 'border-[#6366F1]'
                        : 'border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-white truncate">{p.name}</h3>
                        <span className="font-mono-tabular text-[11px] text-[#38BDF8] shrink-0">
                          {p.aspectRatio}
                        </span>
                      </div>

                      <div className="text-xs text-[#94A3B8] font-mono-tabular">
                        {p.projectType || 'Manual Video'} · {formatDurationCompact(p.duration)} ·{' '}
                        {p.clipCount} clips
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                        <span>
                          Created {new Date(p.createdAt || p.updatedAt).toLocaleDateString()}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#94A3B8]">
                          <HardDrive className="w-3 h-3" />
                          <span>Browser Local</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={async () => {
                          await onOpenProject(p.id);
                          onNavigate('editor');
                        }}
                        className="flex-1 py-1.5 px-3 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-xs font-semibold text-white transition-colors"
                      >
                        {isActive ? 'Resume Project' : 'Open Project'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDuplicateProject(p.id)}
                        title="Duplicate project"
                        className="p-2 rounded-lg bg-[#111827] hover:bg-[#1E2942] border border-white/[0.08] text-slate-300"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteProject(p.id)}
                        title="Delete project"
                        className="p-2 rounded-lg bg-[#111827] hover:bg-rose-500/20 border border-white/[0.08] text-slate-300 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
