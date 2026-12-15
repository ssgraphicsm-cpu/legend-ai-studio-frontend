import React, {useState} from 'react';
import {AlertCircle, Info, User as UserIcon, X} from 'lucide-react';
import {ChatLanguage} from '../types/editor';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  userDisplayName: string;
  onUpdateGuestName: (name: string) => void;
  preferredLanguage: ChatLanguage;
  onChangeLanguage: (lang: ChatLanguage) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  userDisplayName,
  onUpdateGuestName,
  preferredLanguage,
  onChangeLanguage,
}) => {
  const [tab, setTab] = useState<'guest' | 'login' | 'signup'>('guest');
  const [guestName, setGuestName] = useState(userDisplayName || 'Guest');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  if (!open) return null;

  const handleSaveGuest = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = guestName.trim().slice(0, 60) || 'Guest';
    onUpdateGuestName(cleaned);
    onClose();
  };

  const handleUnavailableSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(
      'Account authentication is not configured yet on the LEGEND AI STUDIO backend. Continue in Guest Mode to use all available features.'
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111827] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-[#38BDF8]" />
            <h2 className="text-sm font-semibold text-white">Profile & Workspace Access</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile dialog"
            className="p-1 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#172033]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Account authentication is not configured on the backend yet. You are in{' '}
              <strong className="text-white">Guest Mode</strong>, and all available AI &amp; video tools work without signing in.
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B1020] rounded-xl border border-white/[0.08]">
            {(
              [
                ['guest', 'Guest Profile'],
                ['login', 'Log In'],
                ['signup', 'Sign Up'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setAuthNotice(null);
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  tab === id ? 'bg-[#172033] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'guest' ? (
            <form onSubmit={handleSaveGuest} className="space-y-3.5">
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Local Guest Display Name
                </label>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Guest"
                  className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#6366F1]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Default AI Chat Language
                </label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => onChangeLanguage(e.target.value as ChatLanguage)}
                  className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#6366F1]"
                >
                  <option value="auto">Auto (English / Urdu / Roman Urdu)</option>
                  <option value="en">English</option>
                  <option value="roman-ur">Roman Urdu</option>
                  <option value="ur">Urdu (اردو)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#172033] text-xs font-medium text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-xs font-semibold text-white"
                >
                  Continue in Guest Mode
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleUnavailableSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#0B1020] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>

              {authNotice && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{authNotice}</span>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-[#172033] border border-white/[0.12] text-xs font-semibold text-slate-300 hover:text-white"
                >
                  {tab === 'login' ? 'Log In (Backend Not Configured)' : 'Sign Up (Backend Not Configured)'}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('guest')}
                  className="w-full py-2 px-4 rounded-xl bg-[#6366F1] hover:bg-indigo-500 text-xs font-semibold text-white"
                >
                  Use Guest Mode Instead
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
