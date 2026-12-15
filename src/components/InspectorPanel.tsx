import React, {useState} from 'react';
import {
  Clock,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AiChatMessage,
  Clip,
  FilterPreset,
  PlaybackSpeed,
  RightPanelMode,
} from '../types/editor';
import {AiAssistantPanel} from './AiAssistantPanel';

interface InspectorPanelProps {
  rightPanelMode: RightPanelMode;
  onChangeRightPanelMode: (mode: RightPanelMode) => void;
  selectedClip: Clip | null;
  onUpdateClip: (clipId: string, patch: Partial<Clip>, recordHistory?: boolean) => void;
  onDeleteClip: (clipId: string) => void;
  chatMessages: AiChatMessage[];
  onSendChat: (text: string, model: string) => Promise<void>;
  availableModels: string[];
  selectedModel: string;
  onSelectModel: (m: string) => void;
  isChatLoading: boolean;
  onExecuteAiAction: (action: NonNullable<AiChatMessage['suggestedAction']>) => void;
}

const SPEED_OPTIONS: PlaybackSpeed[] = [0.5, 1, 1.2, 1.5, 2];

const COLOR_PRESETS: Array<{id: FilterPreset; label: string}> = [
  {id: 'none', label: 'Original'},
  {id: 'cinematic', label: 'Cinematic'},
  {id: 'vivid', label: 'Vibrant'},
  {id: 'noir', label: 'Black & White'},
  {id: 'warm', label: 'Warm'},
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  rightPanelMode,
  onChangeRightPanelMode,
  selectedClip,
  onUpdateClip,
  onDeleteClip,
  chatMessages,
  onSendChat,
  availableModels,
  selectedModel,
  onSelectModel,
  isChatLoading,
  onExecuteAiAction,
}) => {
  const [inspectorTab, setInspectorTab] = useState<'color' | 'audio' | 'advanced'>('color');
  const isAudioOnly = selectedClip?.type === 'audio';
  const isMuted = selectedClip ? selectedClip.volume === 0 : false;

  return (
    <aside
      aria-label="Properties inspector and AI assistant"
      className="w-full lg:w-[310px] xl:w-[330px] bg-[#111827] border-t lg:border-t-0 lg:border-l border-white/[0.08] flex flex-col shrink-0 min-h-0"
    >
      {/* Top Switcher: Inspector vs AI Assistant */}
      <div className="h-10 px-2 border-b border-white/[0.08] bg-[#0B1020] flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onChangeRightPanelMode('inspector')}
          className={`flex-1 py-1.5 px-2 rounded text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
            rightPanelMode === 'inspector'
              ? 'bg-[#172033] text-white'
              : 'text-[#94A3B8] hover:text-white'
          }`}
        >
          <Sliders className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span>Inspector</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeRightPanelMode('ai-assistant')}
          className={`flex-1 py-1.5 px-2 rounded text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
            rightPanelMode === 'ai-assistant'
              ? 'bg-[#172033] text-white'
              : 'text-[#94A3B8] hover:text-white'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#6366F1]" />
          <span>AI Assistant</span>
        </button>
      </div>

      {rightPanelMode === 'ai-assistant' ? (
        <AiAssistantPanel
          messages={chatMessages}
          onSend={onSendChat}
          availableModels={availableModels}
          selectedModel={selectedModel}
          onSelectModel={onSelectModel}
          isLoading={isChatLoading}
          onExecuteAction={onExecuteAiAction}
        />
      ) : !selectedClip ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-[#94A3B8]">
          <Sliders className="w-7 h-7 text-slate-600 mb-2" />
          <p className="text-xs font-medium text-slate-200">No Clip Selected</p>
          <p className="text-[11px] text-[#94A3B8] mt-1">
            Select a video or audio clip on the timeline to adjust Color Presets, Speed, Audio Mute, or Trim.
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="px-3 py-2.5 border-b border-white/[0.06] space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{selectedClip.name}</div>
                <div className="text-[10px] text-[#94A3B8] font-mono-tabular">
                  {selectedClip.type.toUpperCase()} · {selectedClip.duration.toFixed(2)}s
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDeleteClip(selectedClip.id)}
                title="Delete clip"
                className="p-1.5 rounded text-[#94A3B8] hover:text-rose-300 hover:bg-rose-500/15"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1 bg-[#0B1020] p-0.5 rounded-md border border-white/[0.06]">
              {!isAudioOnly && (
                <button
                  type="button"
                  onClick={() => setInspectorTab('color')}
                  className={`flex-1 py-1 text-[11px] font-medium rounded ${
                    inspectorTab === 'color' ? 'bg-[#172033] text-white' : 'text-[#94A3B8]'
                  }`}
                >
                  Color
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectorTab('audio')}
                className={`flex-1 py-1 text-[11px] font-medium rounded ${
                  inspectorTab === 'audio' || isAudioOnly ? 'bg-[#172033] text-white' : 'text-[#94A3B8]'
                }`}
              >
                Speed & Mute
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('advanced')}
                className={`flex-1 py-1 text-[11px] font-medium rounded ${
                  inspectorTab === 'advanced' ? 'bg-[#172033] text-white' : 'text-[#94A3B8]'
                }`}
              >
                More
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {!isAudioOnly && inspectorTab === 'color' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-200">Color Grade</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClip(selectedClip.id, {
                          brightness: 100,
                          contrast: 100,
                          saturation: 100,
                          filterPreset: 'none',
                        })
                      }
                      className="text-[11px] text-[#38BDF8] hover:text-sky-300"
                    >
                      Reset
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onUpdateClip(selectedClip.id, {filterPreset: preset.id})}
                        className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
                          selectedClip.filterPreset === preset.id
                            ? 'bg-[#6366F1]/25 border-[#6366F1] text-white'
                            : 'bg-[#172033] border-white/[0.08] text-slate-300 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                  <SliderRow
                    label="Brightness"
                    value={selectedClip.brightness}
                    min={40}
                    max={180}
                    unit="%"
                    onChange={(v) => onUpdateClip(selectedClip.id, {brightness: v}, false)}
                  />
                  <SliderRow
                    label="Contrast"
                    value={selectedClip.contrast}
                    min={40}
                    max={180}
                    unit="%"
                    onChange={(v) => onUpdateClip(selectedClip.id, {contrast: v}, false)}
                  />
                  <SliderRow
                    label="Saturation"
                    value={selectedClip.saturation}
                    min={0}
                    max={180}
                    unit="%"
                    onChange={(v) => onUpdateClip(selectedClip.id, {saturation: v}, false)}
                  />
                </div>
              </div>
            )}

            {(isAudioOnly || inspectorTab === 'audio') && (
              <div className="space-y-4">
                {(selectedClip.type === 'video' || selectedClip.type === 'audio') && (
                  <>
                    <div>
                      <span className="block text-[11px] font-semibold text-slate-200 mb-2">
                        Speed Adjustment
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {SPEED_OPTIONS.map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => onUpdateClip(selectedClip.id, {speed: spd})}
                            className={`py-1.5 rounded-lg text-xs font-mono-tabular border transition-colors ${
                              selectedClip.speed === spd
                                ? 'bg-[#6366F1]/30 border-[#6366F1] text-white'
                                : 'bg-[#172033] border-white/[0.08] text-slate-300 hover:text-white'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-200">Audio Mute</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateClip(selectedClip.id, {volume: isMuted ? 100 : 0})
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                            isMuted
                              ? 'bg-rose-500/20 border-rose-500/40 text-rose-200'
                              : 'bg-[#172033] border-white/[0.08] text-slate-200 hover:text-white'
                          }`}
                        >
                          {isMuted ? (
                            <>
                              <VolumeX className="w-3.5 h-3.5" />
                              <span>Muted (Click to Unmute)</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5 text-[#38BDF8]" />
                              <span>Mute Audio</span>
                            </>
                          )}
                        </button>
                      </div>

                      <SliderRow
                        label="Volume"
                        value={selectedClip.volume}
                        min={0}
                        max={200}
                        unit="%"
                        onChange={(v) => onUpdateClip(selectedClip.id, {volume: v}, false)}
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {inspectorTab === 'advanced' && (
              <div className="space-y-3">
                {[
                  ['Keyframes', 'Animated property keyframes are coming soon.'],
                  ['Transitions', 'Cross-dissolves and motion wipes are coming soon.'],
                  ['Advanced Audio Controls', 'Multi-band EQ and noise suppression are coming soon.'],
                ].map(([title, desc]) => (
                  <div
                    key={title}
                    className="p-3 rounded-xl bg-[#0B1020] border border-white/[0.06] space-y-1 opacity-80"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-white">{title}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-[#38BDF8]">
                        <Clock className="w-3 h-3" />
                        <span>Coming soon</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8]">{desc}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-slate-300">{label}</span>
      <span className="font-mono-tabular text-slate-200">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="studio-slider w-full"
    />
  </div>
);
