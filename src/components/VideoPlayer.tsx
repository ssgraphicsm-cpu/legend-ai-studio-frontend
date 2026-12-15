import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {AspectRatio, Clip, EditorPreferences, Project} from '../types/editor';
import {drawTextOrSubtitleClip, drawVisualSourceOnCanvas} from '../utils/canvasRenderer';
import {formatTimecode, getAspectDimensions} from '../utils/timecode';

interface VideoPlayerProps {
  project: Project;
  mediaObjectUrls: Record<string, string>;
  playhead: number;
  setPlayhead: (t: number) => void;
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
  projectDuration: number;
  selectedClipId: string | null;
  onSelectClip: (id: string | null) => void;
  onUpdateClip: (clipId: string, patch: Partial<Clip>, recordHistory?: boolean) => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  preferences: EditorPreferences;
  onChangePreviewQuality: (q: EditorPreferences['previewQuality']) => void;
  isTheaterPreview: boolean;
  onToggleTheaterPreview: () => void;
}

const ASPECT_OPTIONS: AspectRatio[] = ['16:9', '9:16', '1:1', '4:5', '21:9'];

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  project,
  mediaObjectUrls,
  playhead,
  setPlayhead,
  isPlaying,
  setIsPlaying,
  projectDuration,
  selectedClipId,
  onSelectClip,
  onUpdateClip,
  onChangeAspectRatio,
  preferences,
  onChangePreviewQuality,
  isTheaterPreview,
  onToggleTheaterPreview,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElementsRef = useRef<Record<string, HTMLVideoElement>>({});
  const audioElementsRef = useRef<Record<string, HTMLAudioElement>>({});
  const imageElementsRef = useRef<Record<string, HTMLImageElement>>({});

  const [mutedAll, setMutedAll] = useState(false);
  const [draggingOverlay, setDraggingOverlay] = useState<{
    clipId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const playheadRef = useRef(playhead);
  useEffect(() => {
    playheadRef.current = playhead;
  }, [playhead]);

  const canvasDims = useMemo(() => {
    const res =
      preferences.previewQuality === '480p'
        ? '720p'
        : preferences.previewQuality === '720p'
          ? '720p'
          : '1080p';
    const d = getAspectDimensions(project.aspectRatio, res);
    if (preferences.previewQuality === '480p') {
      return {
        width: Math.round(d.width * 0.65),
        height: Math.round(d.height * 0.65),
      };
    }
    return d;
  }, [project.aspectRatio, preferences.previewQuality]);

  // Synchronize hidden media element pool with project media
  useEffect(() => {
    const activeIds = new Set(project.media.map((m) => m.id));

    for (const id of Object.keys(videoElementsRef.current)) {
      if (!activeIds.has(id)) {
        videoElementsRef.current[id].pause();
        videoElementsRef.current[id].removeAttribute('src');
        delete videoElementsRef.current[id];
      }
    }
    for (const id of Object.keys(audioElementsRef.current)) {
      if (!activeIds.has(id)) {
        audioElementsRef.current[id].pause();
        audioElementsRef.current[id].removeAttribute('src');
        delete audioElementsRef.current[id];
      }
    }
    for (const id of Object.keys(imageElementsRef.current)) {
      if (!activeIds.has(id)) {
        delete imageElementsRef.current[id];
      }
    }

    for (const item of project.media) {
      const url = mediaObjectUrls[item.id];
      if (!url) continue;

      if (item.type === 'video' && !videoElementsRef.current[item.id]) {
        const vid = document.createElement('video');
        vid.src = url;
        vid.preload = 'auto';
        vid.playsInline = true;
        vid.muted = false;
        videoElementsRef.current[item.id] = vid;
      } else if (item.type === 'audio' && !audioElementsRef.current[item.id]) {
        const aud = document.createElement('audio');
        aud.src = url;
        aud.preload = 'auto';
        audioElementsRef.current[item.id] = aud;
      } else if (item.type === 'image' && !imageElementsRef.current[item.id]) {
        const img = new Image();
        img.src = url;
        imageElementsRef.current[item.id] = img;
      }
    }
  }, [project.media, mediaObjectUrls]);

  const computeEffectiveVolume = useCallback(
    (clip: Clip, localTime: number, trackMuted: boolean): number => {
      if (mutedAll || trackMuted) return 0;
      let vol = Math.max(0, Math.min(1, (clip.volume ?? 100) / 100));
      if (clip.fadeIn > 0 && localTime < clip.fadeIn) {
        vol *= Math.max(0, localTime / clip.fadeIn);
      }
      const rem = clip.duration - localTime;
      if (clip.fadeOut > 0 && rem < clip.fadeOut) {
        vol *= Math.max(0, rem / clip.fadeOut);
      }
      return Math.max(0, Math.min(1, vol));
    },
    [mutedAll]
  );

  // Render single frame at given time t
  const renderFrameAt = useCallback(
    (t: number, playingState: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const {width, height} = canvasDims;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      ctx.fillStyle = '#05070B';
      ctx.fillRect(0, 0, width, height);

      const trackMap = new Map(project.tracks.map((tr) => [tr.id, tr]));
      const trackOrder = new Map(project.tracks.map((tr, idx) => [tr.id, idx]));

      const activeClips = project.clips
        .filter((c) => t >= c.startTime && t < c.startTime + c.duration)
        .sort((a, b) => (trackOrder.get(b.trackId) ?? 0) - (trackOrder.get(a.trackId) ?? 0));

      const activeVideoIds = new Set<string>();
      const activeAudioIds = new Set<string>();

      // Draw visual tracks (video & image) first, then text & subtitle
      const visualClips = activeClips.filter((c) => c.type === 'video' || c.type === 'image');
      const overlayClips = activeClips.filter((c) => c.type === 'text' || c.type === 'subtitle');
      const audioClips = activeClips.filter((c) => c.type === 'audio');

      for (const clip of visualClips) {
        const track = trackMap.get(clip.trackId);
        if (!track || !track.visible) continue;
        if (!clip.mediaId) continue;

        const localTime = t - clip.startTime;

        if (clip.type === 'image') {
          const img = imageElementsRef.current[clip.mediaId];
          if (img && img.complete && img.naturalWidth > 0) {
            drawVisualSourceOnCanvas(
              ctx,
              img,
              img.naturalWidth,
              img.naturalHeight,
              clip,
              width,
              height,
              localTime
            );
          }
        } else if (clip.type === 'video') {
          const vid = videoElementsRef.current[clip.mediaId];
          if (!vid) continue;
          activeVideoIds.add(clip.mediaId);

          const mediaTimeOffset = localTime * (clip.speed || 1);
          const targetSrcTime = clip.reversed
            ? Math.max(0, clip.sourceStart + clip.duration * (clip.speed || 1) - mediaTimeOffset)
            : clip.sourceStart + mediaTimeOffset;

          const clampedSrcTime =
            Number.isFinite(vid.duration) && vid.duration > 0
              ? Math.max(0, Math.min(vid.duration - 0.02, targetSrcTime))
              : Math.max(0, targetSrcTime);

          const vol = computeEffectiveVolume(clip, localTime, track.muted);
          vid.volume = vol;
          vid.muted = vol === 0;

          if (playingState && !clip.reversed) {
            vid.playbackRate = Math.max(0.25, Math.min(4, clip.speed || 1));
            if (Math.abs(vid.currentTime - clampedSrcTime) > 0.25) {
              try {
                vid.currentTime = clampedSrcTime;
              } catch {
                // ignore seek errors while buffering
              }
            }
            if (vid.paused) {
              vid.play().catch(() => {});
            }
          } else {
            if (!vid.paused) vid.pause();
            if (Math.abs(vid.currentTime - clampedSrcTime) > 0.04) {
              try {
                vid.currentTime = clampedSrcTime;
              } catch {
                // ignore
              }
            }
          }

          if (vid.readyState >= 2) {
            drawVisualSourceOnCanvas(
              ctx,
              vid,
              vid.videoWidth,
              vid.videoHeight,
              clip,
              width,
              height,
              localTime
            );
          }
        }
      }

      // Sync audio clips
      for (const clip of audioClips) {
        const track = trackMap.get(clip.trackId);
        if (!track || !clip.mediaId) continue;
        const aud = audioElementsRef.current[clip.mediaId];
        if (!aud) continue;

        activeAudioIds.add(clip.mediaId);
        const localTime = t - clip.startTime;
        const targetSrcTime = clip.reversed
          ? Math.max(0, clip.sourceStart + clip.duration * (clip.speed || 1) - localTime * (clip.speed || 1))
          : clip.sourceStart + localTime * (clip.speed || 1);

        const vol = computeEffectiveVolume(clip, localTime, track.muted);
        aud.volume = vol;
        aud.muted = vol === 0;

        if (playingState && !clip.reversed) {
          aud.playbackRate = Math.max(0.25, Math.min(4, clip.speed || 1));
          if (Math.abs(aud.currentTime - targetSrcTime) > 0.25) {
            try {
              aud.currentTime = Math.max(0, targetSrcTime);
            } catch {
              // ignore
            }
          }
          if (aud.paused) aud.play().catch(() => {});
        } else {
          if (!aud.paused) aud.pause();
          if (Math.abs(aud.currentTime - targetSrcTime) > 0.1) {
            try {
              aud.currentTime = Math.max(0, targetSrcTime);
            } catch {
              // ignore
            }
          }
        }
      }

      // Pause inactive video/audio elements
      for (const [id, vid] of Object.entries(videoElementsRef.current)) {
        if (!activeVideoIds.has(id) && !vid.paused) vid.pause();
      }
      for (const [id, aud] of Object.entries(audioElementsRef.current)) {
        if (!activeAudioIds.has(id) && !aud.paused) aud.pause();
      }

      // Draw text & subtitle overlays
      for (const clip of overlayClips) {
        const track = trackMap.get(clip.trackId);
        if (!track || !track.visible) continue;
        drawTextOrSubtitleClip(ctx, clip, width, height, t - clip.startTime);
      }

      // Empty timeline prompt inside canvas
      if (project.clips.length === 0) {
        ctx.save();
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Import media and drop clips onto the timeline below', width / 2, height / 2 - 10);
        ctx.fillStyle = '#64748B';
        ctx.font = '400 13px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`Canvas ${width} × ${height} (${project.aspectRatio}) · ${project.fps} FPS`, width / 2, height / 2 + 18);
        ctx.restore();
      }
    },
    [canvasDims, project, computeEffectiveVolume]
  );

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying) {
      renderFrameAt(playhead, false);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      const next = playheadRef.current + dt;
      if (next >= projectDuration) {
        setPlayhead(0);
        setIsPlaying(false);
        renderFrameAt(0, false);
        return;
      }
      playheadRef.current = next;
      setPlayhead(next);
      renderFrameAt(next, true);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, projectDuration, renderFrameAt, setIsPlaying, setPlayhead]);

  // Re-render when paused and clips/playhead/properties update
  useEffect(() => {
    if (!isPlaying) {
      renderFrameAt(playhead, false);
    }
  }, [isPlaying, playhead, project, renderFrameAt]);

  // Reposition selected clip directly on canvas
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const activeAtPlayhead = project.clips.filter(
      (c) => playhead >= c.startTime && playhead < c.startTime + c.duration && c.type !== 'audio'
    );
    const targetClip =
      activeAtPlayhead.find((c) => c.id === selectedClipId) ||
      activeAtPlayhead[activeAtPlayhead.length - 1];
    if (!targetClip) return;

    onSelectClip(targetClip.id);
    setDraggingOverlay({
      clipId: targetClip.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: targetClip.x,
      origY: targetClip.y,
    });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingOverlay || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dxPct = ((e.clientX - draggingOverlay.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - draggingOverlay.startY) / rect.height) * 100;
    onUpdateClip(
      draggingOverlay.clipId,
      {
        x: Math.round((draggingOverlay.origX + dxPct) * 10) / 10,
        y: Math.round((draggingOverlay.origY + dyPct) * 10) / 10,
      },
      false
    );
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingOverlay) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDraggingOverlay(null);
    }
  };

  const frameStep = 1 / (project.fps || 30);

  return (
    <section
      aria-label="Video preview player"
      className="flex flex-col flex-1 min-w-0 min-h-0 bg-[#0B0D12]"
    >
      {/* Top Preview Meta Bar */}
      <div className="h-9 px-3 border-b border-white/[0.06] bg-[#10131B] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 text-[11px] text-slate-400 whitespace-nowrap overflow-hidden">
          <span className="font-medium text-slate-200">Program Monitor</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            {canvasDims.width}×{canvasDims.height}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">{project.fps} FPS</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label className="sr-only" htmlFor="aspect-ratio-select">
            Aspect Ratio
          </label>
          <select
            id="aspect-ratio-select"
            value={project.aspectRatio}
            onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)}
            className="bg-[#1B2230] border border-white/[0.08] rounded px-2 py-0.5 text-[11px] font-medium text-slate-200 focus:outline-none focus:border-violet-500"
          >
            {ASPECT_OPTIONS.map((ar) => (
              <option key={ar} value={ar}>
                {ar}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="preview-quality-select">
            Preview Quality
          </label>
          <select
            id="preview-quality-select"
            value={preferences.previewQuality}
            onChange={(e) =>
              onChangePreviewQuality(e.target.value as EditorPreferences['previewQuality'])
            }
            title="Preview proxy quality"
            className="hidden sm:block bg-[#1B2230] border border-white/[0.08] rounded px-2 py-0.5 text-[11px] font-medium text-slate-300 focus:outline-none focus:border-violet-500"
          >
            <option value="auto">Preview: Full</option>
            <option value="720p">Preview: 720p</option>
            <option value="480p">Preview: Proxy 480p</option>
          </select>

          <button
            type="button"
            onClick={onToggleTheaterPreview}
            title={isTheaterPreview ? 'Exit Theater Preview' : 'Theater Preview'}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            {isTheaterPreview ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-4 overflow-hidden bg-[#080A0E]">
        <div
          className="relative flex items-center justify-center max-w-full max-h-full shadow-2xl border border-white/[0.08] bg-black rounded-sm overflow-hidden"
          style={{
            aspectRatio: project.aspectRatio.replace(':', ' / '),
            height: '100%',
            width: 'auto',
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            className="w-full h-full object-contain cursor-move touch-none"
          />
        </div>
      </div>

      {/* Transport Bar */}
      <div className="h-11 px-3 border-t border-white/[0.08] bg-[#141821] flex items-center justify-between gap-3 shrink-0">
        {/* Timecode */}
        <div className="flex items-center gap-1.5 font-mono-tabular text-xs shrink-0">
          <span className="text-violet-300 font-semibold">
            {formatTimecode(playhead, true, project.fps)}
          </span>
          <span className="text-slate-600">/</span>
          <span className="text-slate-400">
            {formatTimecode(projectDuration, true, project.fps)}
          </span>
        </div>

        {/* Play Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setPlayhead(0);
            }}
            title="Jump to start"
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-[#1B2230] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setPlayhead(Math.max(0, playhead - frameStep));
            }}
            title="Previous frame"
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-[#1B2230] transition-colors"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsPlaying(!isPlaying)}
            title="Play / Pause (Space)"
            className="w-8 h-8 rounded-full flex items-center justify-center bg-violet-600 hover:bg-violet-500 text-white transition-colors mx-1"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setPlayhead(Math.min(projectDuration, playhead + frameStep));
            }}
            title="Next frame"
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-[#1B2230] transition-colors"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Audio Mute */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMutedAll((m) => !m)}
            title={mutedAll ? 'Unmute preview audio' : 'Mute preview audio'}
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-[#1B2230] transition-colors"
          >
            {mutedAll ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </section>
  );
};
