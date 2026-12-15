import React, {useMemo, useRef, useState} from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  Maximize2,
  Plus,
  Scissors,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {Clip, MediaItem, Track, TrackType} from '../types/editor';
import {formatDurationCompact} from '../utils/timecode';

interface TimelineProps {
  tracks: Track[];
  clips: Clip[];
  media: MediaItem[];
  playhead: number;
  setPlayhead: (t: number) => void;
  setIsPlaying: (playing: boolean) => void;
  selectedClipId: string | null;
  onSelectClip: (id: string | null) => void;
  onUpdateClip: (clipId: string, patch: Partial<Clip>, recordHistory?: boolean) => void;
  onSplitClip: (clipId: string, splitTime: number) => void;
  onDeleteClip: (clipId: string) => void;
  onDuplicateClip: (clipId: string) => void;
  onAddTrack: (type: TrackType) => void;
  onToggleTrackFlag: (trackId: string, flag: 'locked' | 'muted' | 'visible') => void;
  zoomPxPerSec: number;
  setZoomPxPerSec: (z: number) => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  projectDuration: number;
  onDropMediaOnTrack?: (mediaId: string, trackId: string, time: number) => void;
}

type DragAction =
  | {
      kind: 'move';
      clipId: string;
      startX: number;
      origStart: number;
      origTrackId: string;
    }
  | {
      kind: 'resize-left';
      clipId: string;
      startX: number;
      origStart: number;
      origDuration: number;
      origSourceStart: number;
    }
  | {
      kind: 'resize-right';
      clipId: string;
      startX: number;
      origDuration: number;
    };

export const Timeline: React.FC<TimelineProps> = ({
  tracks,
  clips,
  media,
  playhead,
  setPlayhead,
  setIsPlaying,
  selectedClipId,
  onSelectClip,
  onUpdateClip,
  onSplitClip,
  onDeleteClip,
  onDuplicateClip,
  onAddTrack,
  onToggleTrackFlag,
  zoomPxPerSec,
  setZoomPxPerSec,
  snapEnabled,
  onToggleSnap,
  projectDuration,
  onDropMediaOnTrack,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [dragAction, setDragAction] = useState<DragAction | null>(null);
  const [addTrackMenuOpen, setAddTrackMenuOpen] = useState(false);

  const mediaMap = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const totalTimelineSec = Math.max(projectDuration + 12, 30);
  const timelineWidthPx = Math.max(800, totalTimelineSec * zoomPxPerSec);

  const selectedClip = clips.find((c) => c.id === selectedClipId) || null;
  const canSplitSelected =
    selectedClip !== null &&
    playhead > selectedClip.startTime + 0.15 &&
    playhead < selectedClip.startTime + selectedClip.duration - 0.15;

  const snapTime = (rawTime: number, excludeClipId?: string): number => {
    if (!snapEnabled) return Math.max(0, rawTime);
    const thresholdSec = 8 / zoomPxPerSec;
    const candidates: number[] = [0, playhead, Math.round(rawTime * 2) / 2];
    for (const c of clips) {
      if (c.id === excludeClipId) continue;
      candidates.push(c.startTime, c.startTime + c.duration);
    }
    let best = rawTime;
    let bestDist = thresholdSec;
    for (const cand of candidates) {
      const dist = Math.abs(rawTime - cand);
      if (dist < bestDist) {
        bestDist = dist;
        best = cand;
      }
    }
    return Math.max(0, Math.round(best * 100) / 100);
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const updateFromClientX = (clientX: number) => {
      const relX = clientX - rect.left;
      const t = Math.max(0, Math.min(totalTimelineSec, relX / zoomPxPerSec));
      setIsPlaying(false);
      setPlayhead(t);
    };
    updateFromClientX(e.clientX);
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);

    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
  };

  const handleClipPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    clip: Clip,
    kind: DragAction['kind']
  ) => {
    e.stopPropagation();
    onSelectClip(clip.id);
    const track = tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;

    setDragAction({
      kind,
      clipId: clip.id,
      startX: e.clientX,
      origStart: clip.startTime,
      origDuration: clip.duration,
      origSourceStart: clip.sourceStart,
      origTrackId: clip.trackId,
    } as DragAction);

    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
  };

  const handleClipPointerMove = (e: React.PointerEvent<HTMLDivElement>, clip: Clip) => {
    if (!dragAction || dragAction.clipId !== clip.id) return;
    const dxSec = (e.clientX - dragAction.startX) / zoomPxPerSec;

    if (dragAction.kind === 'move') {
      const nextStart = snapTime(dragAction.origStart + dxSec, clip.id);
      // Detect vertical track switch if hovering another compatible track
      let nextTrackId = clip.trackId;
      const trackEls = document.querySelectorAll<HTMLElement>('[data-track-row-id]');
      for (const el of trackEls) {
        const r = el.getBoundingClientRect();
        if (e.clientY >= r.top && e.clientY <= r.bottom) {
          const candId = el.dataset.trackRowId!;
          const candTrack = tracks.find((t) => t.id === candId);
          if (candTrack && !candTrack.locked && isTrackCompatible(candTrack.type, clip.type)) {
            nextTrackId = candId;
          }
          break;
        }
      }
      onUpdateClip(clip.id, {startTime: nextStart, trackId: nextTrackId}, false);
    } else if (dragAction.kind === 'resize-right') {
      const nextDur = Math.max(0.25, dragAction.origDuration + dxSec);
      const snappedEnd = snapTime(clip.startTime + nextDur, clip.id);
      onUpdateClip(clip.id, {duration: Math.max(0.25, snappedEnd - clip.startTime)}, false);
    } else if (dragAction.kind === 'resize-left') {
      const maxShift = dragAction.origDuration - 0.25;
      const clampedShift = Math.min(maxShift, Math.max(-dragAction.origStart, dxSec));
      const nextStart = Math.max(0, dragAction.origStart + clampedShift);
      const actualShift = nextStart - dragAction.origStart;
      const nextDuration = Math.max(0.25, dragAction.origDuration - actualShift);
      const nextSourceStart = Math.max(0, dragAction.origSourceStart + actualShift * clip.speed);
      onUpdateClip(
        clip.id,
        {
          startTime: nextStart,
          duration: nextDuration,
          sourceStart: nextSourceStart,
        },
        false
      );
    }
  };

  const handleClipPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragAction) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragAction(null);
    }
  };

  const rulerStepSec = zoomPxPerSec >= 80 ? 1 : zoomPxPerSec >= 35 ? 2 : 5;
  const rulerMarks: number[] = [];
  for (let s = 0; s <= totalTimelineSec; s += rulerStepSec) {
    rulerMarks.push(s);
  }

  const fitTimeline = () => {
    if (!scrollContainerRef.current) return;
    const avail = Math.max(300, scrollContainerRef.current.clientWidth - 40);
    const nextZoom = Math.max(12, Math.min(140, Math.floor(avail / Math.max(10, projectDuration))));
    setZoomPxPerSec(nextZoom);
  };

  return (
    <section
      aria-label="Multitrack timeline"
      className="h-[270px] sm:h-[295px] bg-[#141821] border-t border-white/[0.08] flex flex-col shrink-0 select-none"
    >
      {/* Timeline Toolbar */}
      <div className="h-10 px-3 border-b border-white/[0.08] bg-[#11151E] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => selectedClip && canSplitSelected && onSplitClip(selectedClip.id, playhead)}
            disabled={!canSplitSelected}
            title="Split clip at playhead (S)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium text-slate-200 hover:bg-[#1B2230] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            <Scissors className="w-3.5 h-3.5 text-violet-400" />
            <span>Split</span>
          </button>

          <button
            type="button"
            onClick={() => selectedClip && onDuplicateClip(selectedClip.id)}
            disabled={!selectedClip}
            title="Duplicate selected clip"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium text-slate-200 hover:bg-[#1B2230] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Duplicate</span>
          </button>

          <button
            type="button"
            onClick={() => selectedClip && onDeleteClip(selectedClip.id)}
            disabled={!selectedClip}
            title="Delete selected clip (Delete)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium text-rose-300 hover:bg-rose-500/15 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </button>

          <div className="w-px h-4 bg-white/10 mx-1" />

          <div className="relative">
            <button
              type="button"
              onClick={() => setAddTrackMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium text-slate-200 bg-[#1B2230] hover:bg-[#242D40] border border-white/[0.08] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-blue-400" />
              <span>Track</span>
            </button>
            {addTrackMenuOpen && (
              <div className="absolute left-0 bottom-9 w-40 bg-[#1B2230] border border-white/[0.1] rounded-lg shadow-xl py-1 z-50">
                {(
                  [
                    ['video', 'Video Track'],
                    ['overlay', 'Overlay Track'],
                    ['audio', 'Audio Track'],
                    ['text', 'Text Track'],
                    ['subtitle', 'Subtitle Track'],
                  ] as Array<[TrackType, string]>
                ).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      onAddTrack(type);
                      setAddTrackMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-slate-200 hover:bg-violet-600/25"
                  >
                    + {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Zoom & Snap */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleSnap}
            title="Toggle Snap-to-Grid & Edges"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
              snapEnabled
                ? 'bg-violet-600/20 text-violet-300 border-violet-500/40'
                : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-white/[0.04]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Snap</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoomPxPerSec(Math.max(12, zoomPxPerSec - 12))}
              aria-label="Zoom out timeline"
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.06]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={12}
              max={150}
              value={zoomPxPerSec}
              onChange={(e) => setZoomPxPerSec(Number(e.target.value))}
              aria-label="Timeline zoom"
              className="studio-slider w-20 sm:w-28"
            />
            <button
              type="button"
              onClick={() => setZoomPxPerSec(Math.min(150, zoomPxPerSec + 12))}
              aria-label="Zoom in timeline"
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.06]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={fitTimeline}
              title="Fit timeline to window"
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-300 hover:text-white hover:bg-white/[0.06]"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Fit</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Track Headers + Scrollable Lanes */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Track Headers Column */}
        <div className="w-36 sm:w-44 bg-[#10141D] border-r border-white/[0.08] shrink-0 overflow-y-auto">
          {/* Spacer matching time ruler height */}
          <div className="h-7 border-b border-white/[0.08] px-2.5 flex items-center text-[10px] font-medium text-slate-500">
            Tracks
          </div>
          {tracks.map((track) => (
            <div
              key={track.id}
              style={{height: track.height}}
              className="border-b border-white/[0.06] px-2.5 flex items-center justify-between gap-1.5"
            >
              <span className="text-[11px] font-medium text-slate-200 truncate">{track.name}</span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleTrackFlag(track.id, 'locked')}
                  title={track.locked ? 'Unlock track' : 'Lock track'}
                  className={`p-1 rounded hover:bg-white/[0.08] ${
                    track.locked ? 'text-amber-400' : 'text-slate-500 hover:text-slate-200'
                  }`}
                >
                  {track.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                </button>
                {(track.type === 'video' || track.type === 'audio' || track.type === 'overlay') && (
                  <button
                    type="button"
                    onClick={() => onToggleTrackFlag(track.id, 'muted')}
                    title={track.muted ? 'Unmute track' : 'Mute track'}
                    className={`p-1 rounded hover:bg-white/[0.08] ${
                      track.muted ? 'text-rose-400' : 'text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {track.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  </button>
                )}
                {track.type !== 'audio' && (
                  <button
                    type="button"
                    onClick={() => onToggleTrackFlag(track.id, 'visible')}
                    title={track.visible ? 'Hide track' : 'Show track'}
                    className={`p-1 rounded hover:bg-white/[0.08] ${
                      !track.visible ? 'text-slate-600' : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {track.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Right Scrollable Time Ruler + Tracks */}
        <div
          ref={scrollContainerRef}
          onClick={() => onSelectClip(null)}
          className="flex-1 overflow-x-auto overflow-y-auto relative bg-[#0B0D12]"
        >
          <div style={{width: timelineWidthPx}} className="relative min-h-full">
            {/* Time Ruler */}
            <div
              onPointerDown={handleRulerPointerDown}
              className="h-7 sticky top-0 z-20 bg-[#141821] border-b border-white/[0.08] cursor-ew-resize relative"
            >
              {rulerMarks.map((sec) => (
                <div
                  key={sec}
                  style={{left: sec * zoomPxPerSec}}
                  className="absolute top-0 bottom-0 border-l border-white/15 pl-1 flex items-center pointer-events-none"
                >
                  <span className="font-mono-tabular text-[10px] text-slate-400">
                    {formatDurationCompact(sec)}
                  </span>
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            {tracks.map((track) => {
              const trackClips = clips.filter((c) => c.trackId === track.id);
              return (
                <div
                  key={track.id}
                  data-track-row-id={track.id}
                  style={{height: track.height}}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const mediaId = e.dataTransfer.getData('application/x-legend-media-id');
                    if (mediaId && onDropMediaOnTrack) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const dropTime = Math.max(0, (e.clientX - rect.left) / zoomPxPerSec);
                      onDropMediaOnTrack(mediaId, track.id, snapTime(dropTime));
                    }
                  }}
                  className={`relative border-b border-white/[0.06] ${
                    track.locked ? 'bg-[#0F1219]/80' : 'bg-[#0D1017]'
                  }`}
                >
                  {trackClips.map((clip) => {
                    const isSelected = clip.id === selectedClipId;
                    const leftPx = clip.startTime * zoomPxPerSec;
                    const widthPx = Math.max(24, clip.duration * zoomPxPerSec);
                    const mediaItem = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
                    const colorClass = getClipStyle(clip.type, isSelected);

                    return (
                      <div
                        key={clip.id}
                        style={{left: leftPx, width: widthPx}}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => handleClipPointerDown(e, clip, 'move')}
                        onPointerMove={(e) => handleClipPointerMove(e, clip)}
                        onPointerUp={handleClipPointerUp}
                        className={`group absolute top-1 bottom-1 rounded-md border overflow-hidden cursor-grab active:cursor-grabbing flex flex-col justify-between transition-shadow ${colorClass}`}
                      >
                        {/* Left Trim Handle */}
                        <div
                          onPointerDown={(e) => handleClipPointerDown(e, clip, 'resize-left')}
                          onPointerMove={(e) => handleClipPointerMove(e, clip)}
                          onPointerUp={handleClipPointerUp}
                          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30 z-10"
                          title="Trim start"
                        />

                        {/* Clip Header */}
                        <div className="px-2 pt-0.5 flex items-center justify-between gap-1 text-[10px] font-medium text-white/95 truncate pointer-events-none">
                          <span className="truncate">
                            {clip.type === 'text' || clip.type === 'subtitle'
                              ? clip.text || clip.name
                              : clip.name}
                          </span>
                          {clip.speed !== 1 && (
                            <span className="font-mono-tabular text-[9px] text-violet-200 shrink-0">
                              {clip.speed}x
                            </span>
                          )}
                        </div>

                        {/* Waveform or Thumbnail Accent */}
                        {mediaItem?.waveform && mediaItem.waveform.length > 0 && (
                          <div className="px-1.5 pb-1 flex items-end gap-[1.5px] h-5 opacity-75 pointer-events-none">
                            {mediaItem.waveform.slice(0, Math.max(8, Math.floor(widthPx / 4))).map((amp, i) => (
                              <span
                                key={i}
                                style={{height: `${Math.max(15, Math.round(amp * 100))}%`}}
                                className="flex-1 bg-white/70 rounded-t-[1px]"
                              />
                            ))}
                          </div>
                        )}

                        {/* Right Trim Handle */}
                        <div
                          onPointerDown={(e) => handleClipPointerDown(e, clip, 'resize-right')}
                          onPointerMove={(e) => handleClipPointerMove(e, clip)}
                          onPointerUp={handleClipPointerUp}
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30 z-10"
                          title="Trim end"
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Playhead Needle */}
            <div
              style={{left: playhead * zoomPxPerSec}}
              className="absolute top-0 bottom-0 w-[1.5px] bg-violet-400 z-30 pointer-events-none"
            >
              <div className="w-2.5 h-3 -ml-[4.5px] bg-violet-400 rounded-b-sm" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

function isTrackCompatible(trackType: TrackType, clipType: Clip['type']): boolean {
  if (clipType === 'audio') return trackType === 'audio';
  if (clipType === 'text') return trackType === 'text' || trackType === 'subtitle';
  if (clipType === 'subtitle') return trackType === 'subtitle' || trackType === 'text';
  return trackType === 'video' || trackType === 'overlay';
}

function getClipStyle(type: Clip['type'], isSelected: boolean): string {
  const ring = isSelected ? 'ring-2 ring-white/90 border-white' : 'border-white/15';
  switch (type) {
    case 'video':
      return `bg-gradient-to-b from-blue-600/55 to-blue-900/65 ${ring}`;
    case 'image':
      return `bg-gradient-to-b from-indigo-600/55 to-indigo-900/65 ${ring}`;
    case 'audio':
      return `bg-gradient-to-b from-emerald-600/45 to-emerald-950/70 ${ring}`;
    case 'text':
      return `bg-gradient-to-b from-violet-600/55 to-violet-950/70 ${ring}`;
    case 'subtitle':
      return `bg-gradient-to-b from-amber-600/50 to-amber-950/70 ${ring}`;
  }
}
