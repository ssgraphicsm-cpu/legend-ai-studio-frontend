import React from 'react';
import {
  Activity,
  ArrowRight,
  FolderKanban,
  MessageSquare,
  MessageSquarePlus,
  Settings,
  Sliders,
  Sparkles,
  Video,
  Wand2,
} from 'lucide-react';
import {ChatThread, PlatformSection, ProjectSummary} from '../types/editor';
import {formatDurationCompact} from '../utils/timecode';

interface DashboardViewProps {
  projects: ProjectSummary[];
  chatThreads: ChatThread[];
  onNavigate: (sec: PlatformSection) => void;
  onNewChat: () => void;
  onOpenProject: (id: string) => Promise<void>;
  onOpenChatThread: (id: string) => void;
}

const CORE_CARDS: Array<{
  id: PlatformSection;
  title: string;
  desc: string;
  statusText: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {
    id: 'ai-chat',
    title: 'AI Chat Assistant',
    desc: 'Conversational AI supporting English, Urdu, and Roman Urdu with markdown formatting, code blocks, and smart video edit routing.',
    statusText: 'Connected · /chat',
    icon: MessageSquare,
  },
  {
    id: 'ai-image-gen',
    title: 'AI Image Generator',
    desc: 'Text-to-image workspace powered by Cloudflare Workers AI FLUX.1 Schnell with real status inspection and image downloads.',
    statusText: 'Cloudflare FLUX.1 · /image/generate',
    icon: Wand2,
  },
  {
    id: 'ai-video-gen',
    title: 'AI Video Generator',
    desc: 'Text-to-Video and Image-to-Video workspace ready for video synthesis provider integration.',
    statusText: 'Provider Not Configured',
    icon: Video,
  },
  {
    id: 'ai-auto-edit',
    title: 'AI Video Editor',
    desc: 'Upload MP4/MOV/WebM videos, apply AI auto-edits, trim clips on the server, and download processed MP4 files.',
    statusText: 'FFmpeg + AI · /video/auto-edit',
    icon: Sparkles,
  },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  chatThreads,
  onNavigate,
  onNewChat,
  onOpenProject,
  onOpenChatThread,
}) => {
  const recentProjects = [...projects].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4);
  const recentChats = chatThreads.slice(0, 4);

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B1020] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Welcome Hero */}
        <section className="rounded-2xl bg-[#111827] border border-white/[0.08] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-2.5 text-xs font-medium text-[#38BDF8]">
              <svg
                width="24"
                height="24"
                viewBox="0 0 32 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect width="32" height="32" rx="8" fill="#172033" />
                <path
                  d="M9 8.5V23.5H15.5"
                  stroke="#6366F1"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M17.5 11.5L24 16L17.5 20.5V11.5Z" fill="#38BDF8" />
              </svg>
              <span>LEGEND AI STUDIO 2.0</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight text-balance">
              Welcome to LEGEND AI STUDIO
            </h1>
            <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed">
              Your creative workspace powered by artificial intelligence.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>New Chat</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ai-auto-edit')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#172033] hover:bg-[#1F2B44] border border-white/[0.08] text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-[#38BDF8]" />
              <span>Open Video Editor</span>
            </button>
          </div>
        </section>

        {/* Primary 4 Workspace Cards */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-white">AI Workspaces</h2>
            <button
              type="button"
              onClick={() => onNavigate('status')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:text-sky-300"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>View API System Status</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CORE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigate(card.id)}
                  className="group p-6 rounded-2xl bg-[#172033] border border-white/[0.08] hover:border-[#6366F1]/60 text-left flex flex-col justify-between gap-4 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-[#111827] border border-white/[0.08] flex items-center justify-center">
                        <Icon className="w-5 h-5 text-[#38BDF8]" />
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#94A3B8] group-hover:text-white group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-white">{card.title}</h3>
                      <p className="text-xs text-[#94A3B8] leading-relaxed mt-1.5">{card.desc}</p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-white/[0.06] text-[11px] font-mono-tabular text-[#94A3B8]">
                    {card.statusText}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Secondary Workspace Links */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('editor')}
            className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] hover:border-white/20 text-left flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Sliders className="w-4 h-4 text-[#6366F1] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">Manual Video Editor</div>
                <div className="text-[11px] text-[#94A3B8] truncate">Trim, color, speed & MP4 export</div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] hover:border-white/20 text-left flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <FolderKanban className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">Projects Dashboard</div>
                <div className="text-[11px] text-[#94A3B8] truncate">Local browser projects</div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] hover:border-white/20 text-left flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Settings className="w-4 h-4 text-[#94A3B8] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">Settings</div>
                <div className="text-[11px] text-[#94A3B8] truncate">Backend URL, language & storage</div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
          </button>
        </section>

        {/* Recent Local Activity (Real items only, zero fake stats) */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Local Browser Projects</h2>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs text-[#38BDF8] hover:text-sky-300"
              >
                Manage Projects
              </button>
            </div>
            {recentProjects.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-4">
                No projects saved in this browser yet. Open the AI Video Editor or Manual Editor to start creating.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {recentProjects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void onOpenProject(p.id)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#172033] px-2 rounded transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{p.name}</div>
                      <div className="text-[11px] text-[#94A3B8] font-mono-tabular">
                        {p.projectType || 'Manual Video'} · {p.aspectRatio} ·{' '}
                        {formatDurationCompact(p.duration)}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#38BDF8] shrink-0">Open</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Recent AI Conversations</h2>
              <button
                type="button"
                onClick={onNewChat}
                className="text-xs text-[#38BDF8] hover:text-sky-300"
              >
                Start New Chat
              </button>
            </div>
            {recentChats.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-4">
                No conversations in this browser yet. Click New Chat to ask LEGEND AI in English, Urdu, or Roman Urdu.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {recentChats.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOpenChatThread(c.id)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#172033] px-2 rounded transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{c.title}</div>
                      <div className="text-[11px] text-[#94A3B8] truncate">
                        {c.lastMessagePreview || 'Empty conversation'}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#38BDF8] shrink-0">Resume</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
