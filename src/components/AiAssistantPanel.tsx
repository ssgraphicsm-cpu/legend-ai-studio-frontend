import React, {useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Loader2, Send, Sparkles} from 'lucide-react';
import {AiChatMessage} from '../types/editor';

interface AiAssistantPanelProps {
  messages: AiChatMessage[];
  onSend: (message: string, model: string) => Promise<void>;
  availableModels: string[];
  selectedModel: string;
  onSelectModel: (model: string) => void;
  isLoading: boolean;
  onExecuteAction: (action: NonNullable<AiChatMessage['suggestedAction']>) => void;
}

const QUICK_PROMPTS = [
  'Switch to 9:16 vertical for Reels',
  'Split clip at playhead',
  'Apply cinematic color grade',
  'Give me pacing & cut tips for a 30s edit',
];

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  messages,
  onSend,
  availableModels,
  selectedModel,
  onSelectModel,
  isLoading,
  onExecuteAction,
}) => {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    await onSend(trimmed, selectedModel);
    window.setTimeout(() => endRef.current?.scrollIntoView({behavior: 'smooth'}), 50);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#141821]">
      {/* Model Selector Header */}
      <div className="px-3 py-2.5 border-b border-white/[0.06] space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-300">Model</span>
          <span className="text-[10px] text-slate-400">Legend AI Backend</span>
        </div>
        <select
          value={selectedModel}
          onChange={(e) => onSelectModel(e.target.value)}
          aria-label="Select AI Model"
          className="w-full bg-[#0B0D12] border border-white/[0.1] rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-violet-500"
        >
          {availableModels.map((m) => (
            <option key={m} value={m}>
              {m === 'qwen/qwen3.8-27b'
                ? 'Qwen 3.8 27B (qwen/qwen3.8-27b)'
                : m === 'openai/gpt-oss-20b'
                  ? 'GPT OSS 20B (openai/gpt-oss-20b)'
                  : m}
            </option>
          ))}
        </select>
      </div>

      {/* Chat Transcript */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 ? (
          <div className="space-y-3 py-2">
            <div className="p-3 rounded-lg bg-[#1B2230] border border-white/[0.08] space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                <span>LEGEND AI Editing Assistant</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Ask for editing guidance, pacing advice, or give natural-language timeline commands powered by Qwen & GPT OSS.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-medium text-slate-500">Quick Instructions</div>
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSend(q, selectedModel)}
                  className="w-full text-left px-2.5 py-2 rounded-md bg-[#0B0D12] hover:bg-[#1B2230] border border-white/[0.06] text-[11px] text-slate-300 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col gap-1 ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[92%] rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-violet-600 text-white'
                    : msg.error
                      ? 'bg-rose-500/15 border border-rose-500/35 text-rose-200'
                      : 'bg-[#1B2230] border border-white/[0.08] text-slate-200'
                }`}
              >
                {msg.error ? (
                  <div className="flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    <span>{msg.error}</span>
                  </div>
                ) : (
                  msg.content
                )}
              </div>

              {msg.suggestedAction && (
                <button
                  type="button"
                  onClick={() => onExecuteAction(msg.suggestedAction!)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-[11px] font-medium text-blue-200 transition-colors"
                >
                  <CheckCircle2 className="w-3 h-3 text-blue-400" />
                  <span>{msg.suggestedAction.label}</span>
                </button>
              )}

              {msg.model && msg.role === 'assistant' && !msg.error && (
                <span className="text-[10px] text-slate-500 px-1">{msg.model}</span>
              )}
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-slate-400 px-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
            <span>Thinking via {selectedModel}...</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t border-white/[0.08] bg-[#11151E] flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask or command (e.g. set 9:16)..."
          className="flex-1 bg-[#0B0D12] border border-white/[0.1] rounded-md px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          aria-label="Send chat message"
          className="p-2 rounded-md bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-40 transition-colors shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
