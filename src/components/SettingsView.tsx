import React, {useState} from 'react';
import {
  Activity,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Server,
  Trash2,
} from 'lucide-react';
import {
  AspectRatio,
  ChatLanguage,
  EditorPreferences,
  ExportFps,
  ExportResolution,
  PlatformSection,
  Project,
} from '../types/editor';
import {
  DEFAULT_LEGEND_BACKEND_URL,
  fetchAvailableModels,
  fetchBackendHealth,
  getBackendBaseUrl,
  setBackendBaseUrl,
} from '../services/legendApi';
import {clearAllLocalStorageData} from '../services/storage';
import {useToast} from './ToastProvider';

interface SettingsViewProps {
  project: Project;
  onUpdateProjectMeta: (
    patch: Partial<Pick<Project, 'name' | 'aspectRatio' | 'fps' | 'resolution'>>
  ) => void;
  preferences: EditorPreferences;
  onUpdatePreferences: (patch: Partial<EditorPreferences>) => void;
  onResetWorkspace: () => Promise<void>;
  language: ChatLanguage;
  onChangeLanguage: (lang: ChatLanguage) => void;
  availableModels: string[];
  selectedModel: string;
  onSelectModel: (m: string) => void;
  onNavigate: (sec: PlatformSection) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  project,
  onUpdateProjectMeta,
  preferences,
  onUpdatePreferences,
  onResetWorkspace,
  language,
  onChangeLanguage,
  availableModels,
  selectedModel,
  onSelectModel,
  onNavigate,
}) => {
  const {showToast} = useToast();
  const [backendInput, setBackendInput] = useState(() => getBackendBaseUrl());
  const [testingBackend, setTestingBackend] = useState(false);
  const [backendTestMsg, setBackendTestMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSaveBackendUrl = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const saved = setBackendBaseUrl(backendInput);
      setBackendInput(saved);
      showToast(`Backend URL updated to ${saved}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid backend URL.', 'error');
    }
  };

  const handleResetBackendUrl = () => {
    const saved = setBackendBaseUrl('');
    setBackendInput(saved);
    showToast(`Reset backend URL to ${DEFAULT_LEGEND_BACKEND_URL}`, 'info');
  };

  const testConnection = async () => {
    setTestingBackend(true);
    setBackendTestMsg(null);
    try {
      const [healthRes, modelsRes] = await Promise.all([
        fetchBackendHealth(),
        fetchAvailableModels(),
      ]);
      setBackendTestMsg(
        `Healthy (${healthRes.latencyMs}ms) · Chat: ${healthRes.chat ? 'On' : 'Off'} · Image: ${
          healthRes.image_generation ? 'On' : 'Off'
        } · Models: ${modelsRes.available_models.join(', ')}`
      );
      showToast('Backend connection verified!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach backend.';
      setBackendTestMsg(`Connection error: ${msg}`);
      showToast(msg, 'error');
    } finally {
      setTestingBackend(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B1020] p-5 sm:p-8 pb-24 md:pb-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="text-xl font-bold text-white">Settings</h1>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Configure the backend URL, AI chat defaults, editor canvas preferences, and browser storage.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('status')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#172033] hover:bg-[#1F2B44] border border-white/[0.08] text-xs font-medium text-white"
          >
            <Activity className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>System Status</span>
          </button>
        </div>

        {/* Backend URL Configuration */}
        <section className="bg-[#172033] border border-white/[0.08] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-[#38BDF8]" />
              <span>Centralized Backend API URL</span>
            </h2>
            <button
              type="button"
              onClick={handleResetBackendUrl}
              className="inline-flex items-center gap-1 text-xs text-[#94A3B8] hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default</span>
            </button>
          </div>

          <form onSubmit={handleSaveBackendUrl} className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={backendInput}
              onChange={(e) => setBackendInput(e.target.value)}
              placeholder={DEFAULT_LEGEND_BACKEND_URL}
              aria-label="Backend base URL"
              className="flex-1 min-w-[220px] bg-[#0B1020] border border-white/[0.1] rounded-xl px-3.5 py-2 text-xs text-white font-mono-tabular focus:outline-none focus:border-[#6366F1]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-xs font-semibold text-white"
            >
              Save URL
            </button>
            <button
              type="button"
              onClick={() => void testConnection()}
              disabled={testingBackend}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-[#1E2942] border border-white/[0.08] text-xs font-medium text-white"
            >
              {testingBackend ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38BDF8]" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />
              )}
              <span>Test Health</span>
            </button>
          </form>

          {backendTestMsg && (
            <div className="p-3 rounded-xl bg-[#0B1020] border border-white/[0.08] text-xs text-slate-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{backendTestMsg}</span>
            </div>
          )}
        </section>

        {/* AI Preferences */}
        <section className="bg-[#172033] border border-white/[0.08] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">AI Chat & Model Defaults</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Default AI Language</label>
              <select
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value as ChatLanguage)}
                className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white"
              >
                <option value="auto">Auto (English / Roman Urdu / Urdu)</option>
                <option value="en">English</option>
                <option value="roman-ur">Roman Urdu</option>
                <option value="ur">Urdu (اردو)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Default AI Model</label>
              <select
                value={selectedModel}
                onChange={(e) => onSelectModel(e.target.value)}
                className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white"
              >
                {availableModels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Active Project Settings */}
        <section className="bg-[#172033] border border-white/[0.08] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">Active Video Project</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Project Name</label>
              <input
                type="text"
                value={project.name}
                onChange={(e) => onUpdateProjectMeta({name: e.target.value})}
                className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Aspect Ratio</label>
              <select
                value={project.aspectRatio}
                onChange={(e) => onUpdateProjectMeta({aspectRatio: e.target.value as AspectRatio})}
                className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white"
              >
                <option value="16:9">16:9 Widescreen</option>
                <option value="9:16">9:16 Vertical</option>
                <option value="1:1">1:1 Square</option>
                <option value="4:5">4:5 Portrait</option>
                <option value="21:9">21:9 Cinema</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Frame Rate</label>
              <select
                value={project.fps}
                onChange={(e) => onUpdateProjectMeta({fps: Number(e.target.value) as ExportFps})}
                className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white font-mono-tabular"
              >
                <option value={24}>24 FPS</option>
                <option value={30}>30 FPS</option>
                <option value={60}>60 FPS</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Export Resolution</label>
              <select
                value={project.resolution}
                onChange={(e) =>
                  onUpdateProjectMeta({resolution: e.target.value as ExportResolution})
                }
                className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white"
              >
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
                <option value="1440p">1440p</option>
                <option value="4k">4K UHD</option>
              </select>
            </div>
          </div>
        </section>

        {/* Browser Preferences & Storage */}
        <section className="bg-[#172033] border border-white/[0.08] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">Browser Workspace & Local Storage</h2>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-white">Local Autosave (IndexedDB)</div>
              <div className="text-[11px] text-[#94A3B8]">
                Automatically saves your project locally every {preferences.autosaveIntervalSec}s
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.autosaveEnabled}
              onChange={(e) => onUpdatePreferences({autosaveEnabled: e.target.checked})}
              className="w-4 h-4 accent-[#6366F1]"
            />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
            <div>
              <div className="text-xs font-medium text-white">Snap Clips to Grid</div>
              <div className="text-[11px] text-[#94A3B8]">
                Align timeline cuts cleanly with playhead and neighbors
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.snapToGrid}
              onChange={(e) => onUpdatePreferences({snapToGrid: e.target.checked})}
              className="w-4 h-4 accent-[#6366F1]"
            />
          </div>

          <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#94A3B8]">
              Clear all locally stored projects and media blobs from this browser.
            </div>
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await clearAllLocalStorageData();
                    await onResetWorkspace();
                    setConfirmClear(false);
                    showToast('Local browser workspace cleared.', 'info');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                >
                  Confirm Wipe
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#111827] text-xs text-slate-300"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-medium text-rose-200"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Local Storage</span>
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
