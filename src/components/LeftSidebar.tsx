import React, {useState} from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Film,
  FolderKanban,
  LayoutDashboard,
  MessageSquare,
  MessageSquarePlus,
  Settings,
  Sliders,
  Sparkles,
  Video,
  Wand2,
} from 'lucide-react';
import {PlatformSection} from '../types/editor';

interface LeftSidebarProps {
  activeSection: PlatformSection;
  onSelectSection: (section: PlatformSection) => void;
  onNewChat: () => void;
}

const NAV_ITEMS: Array<{
  id: PlatformSection;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard},
  {id: 'ai-chat', label: 'AI Chat', icon: MessageSquare},
  {id: 'ai-image-gen', label: 'Image Generator', icon: Wand2},
  {id: 'ai-video-gen', label: 'Video Generator', icon: Video},
  {id: 'ai-auto-edit', label: 'AI Video Editor', icon: Sparkles},
  {id: 'editor', label: 'Manual Editor', icon: Sliders},
  {id: 'projects', label: 'Projects', icon: FolderKanban},
  {id: 'status', label: 'System Status', icon: Activity},
  {id: 'settings', label: 'Settings', icon: Settings},
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeSection,
  onSelectSection,
  onNewChat,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      <aside
        aria-label="Workspace navigation"
        className={`hidden md:flex flex-col bg-[#111827] border-r border-white/[0.08] py-3 px-2 gap-2 shrink-0 transition-all ${
          collapsed ? 'w-[60px]' : 'w-[216px]'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5 pb-2 border-b border-white/[0.08]">
          {!collapsed && (
            <button
              type="button"
              onClick={onNewChat}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
              <span>New Chat</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#172033] transition-colors shrink-0"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={onNewChat}
            title="New Chat"
            aria-label="New Chat"
            className="w-full p-2 rounded-lg bg-[#6366F1] hover:bg-indigo-500 text-white flex items-center justify-center transition-colors"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>
        )}

        <nav className="flex-1 overflow-y-auto space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={item.label}
                className={`group w-full flex items-center gap-2.5 py-2.5 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  collapsed ? 'justify-center px-1' : 'justify-start'
                } ${
                  isActive
                    ? 'bg-[#172033] text-white border border-indigo-500/50'
                    : 'text-[#94A3B8] hover:text-white hover:bg-[#172033]/60 border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-[#38BDF8]' : 'text-[#94A3B8] group-hover:text-white'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="pt-2 border-t border-white/[0.08] px-2 text-[11px] text-[#94A3B8] flex items-center gap-2">
            <Film className="w-3.5 h-3.5 text-[#6366F1] shrink-0" />
            <span className="truncate">LEGEND AI STUDIO 2.0</span>
          </div>
        )}
      </aside>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 bg-[#111827]/95 backdrop-blur border-t border-white/[0.08] flex items-center gap-1 px-2 py-1.5 overflow-x-auto z-40"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-md text-[10px] font-medium whitespace-nowrap shrink-0 ${
                isActive ? 'bg-[#172033] text-[#38BDF8]' : 'text-[#94A3B8]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
