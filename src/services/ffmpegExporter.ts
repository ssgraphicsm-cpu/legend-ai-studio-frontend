import {FFmpeg} from '@ffmpeg/ffmpeg';
import {fetchFile} from '@ffmpeg/util';
import {Clip, ExportFps, ExportResolution, Project} from '../types/editor';
import {renderTextClipToPngUint8} from '../utils/canvasRenderer';
import {getAspectDimensions} from '../utils/timecode';
import {loadMediaBlob} from './storage';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoaded = false;

export interface ExportProgressInfo {
  phase: 'loading' | 'preparing' | 'audio' | 'rendering' | 'finalizing';
  percent: number;
  message: string;
}

async function getFFmpeg(onProgress: (info: ExportProgressInfo) => void): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegLoaded) {
    return ffmpegInstance;
  }

  onProgress({
    phase: 'loading',
    percent: 5,
    message: 'Loading local FFmpeg.wasm video engine...',
  });

  const ffmpeg = new FFmpeg();
  await ffmpeg.load({
    coreURL: '/ffmpeg/ffmpeg-core.js',
    wasmURL: '/ffmpeg/ffmpeg-core.wasm',
  });

  ffmpegInstance = ffmpeg;
  ffmpegLoaded = true;
  return ffmpeg;
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Uint8Array {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Uint8Array(out);
}

async function buildMasterAudioTrack(
  project: Project,
  totalDuration: number,
  blobsByMediaId: Map<string, Blob>
): Promise<Uint8Array | null> {
  const trackMap = new Map(project.tracks.map((t) => [t.id, t]));
  const audioClips = project.clips.filter((c) => {
    const tr = trackMap.get(c.trackId);
    if (!tr || tr.muted || !tr.visible) return false;
    if (c.volume <= 0) return false;
    return c.type === 'audio' || c.type === 'video';
  });

  if (audioClips.length === 0) return null;

  const sampleRate = 44100;
  const totalSamples = Math.max(1, Math.ceil(totalDuration * sampleRate));
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as {webkitOfflineAudioContext: typeof OfflineAudioContext}).webkitOfflineAudioContext;
  if (!OfflineCtx) return null;

  const offline = new OfflineCtx(2, totalSamples, sampleRate);
  let hasAnyAudioNode = false;

  const decodedCache = new Map<string, AudioBuffer>();

  for (const clip of audioClips) {
    if (!clip.mediaId) continue;
    const blob = blobsByMediaId.get(clip.mediaId);
    if (!blob || blob.size > 110 * 1024 * 1024) continue;

    let audioBuf = decodedCache.get(clip.mediaId);
    if (!audioBuf) {
      try {
        const arr = await blob.arrayBuffer();
        audioBuf = await offline.decodeAudioData(arr);
        decodedCache.set(clip.mediaId, audioBuf);
      } catch {
        // File might have no audio track (e.g. silent screen recording)
        continue;
      }
    }

    const src = offline.createBufferSource();
    src.buffer = audioBuf;
    src.playbackRate.value = clip.speed || 1;

    const gain = offline.createGain();
    const targetVol = Math.max(0, Math.min(2, (clip.volume ?? 100) / 100));
    const startT = Math.max(0, clip.startTime);
    const endT = startT + clip.duration;

    if (clip.fadeIn > 0) {
      gain.gain.setValueAtTime(0.0001, startT);
      gain.gain.linearRampToValueAtTime(targetVol, Math.min(endT, startT + clip.fadeIn));
    } else {
      gain.gain.setValueAtTime(targetVol, startT);
    }

    if (clip.fadeOut > 0) {
      const fadeOutStart = Math.max(startT, endT - clip.fadeOut);
      gain.gain.setValueAtTime(targetVol, fadeOutStart);
      gain.gain.linearRampToValueAtTime(0.0001, endT);
    }

    src.connect(gain);
    gain.connect(offline.destination);

    const srcOffset = Math.max(0, clip.sourceStart);
    const srcDur = Math.max(0.05, clip.duration * (clip.speed || 1));
    src.start(startT, srcOffset, srcDur);
    hasAnyAudioNode = true;
  }

  if (!hasAnyAudioNode) return null;

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWav(rendered);
}

function getFileExtension(name: string, mimeType: string): string {
  const fromName = name.split('.').pop()?.toLowerCase();
  if (fromName && ['mp4', 'mov', 'webm', 'mkv', 'png', 'jpg', 'jpeg', 'webp', 'mp3', 'wav', 'aac'].includes(fromName)) {
    return fromName;
  }
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  if (mimeType.includes('webm')) return 'webm';
  return 'mp4';
}

export async function exportProjectToMp4(
  project: Project,
  resolution: ExportResolution,
  fps: ExportFps,
  onProgress: (info: ExportProgressInfo) => void
): Promise<Blob> {
  const totalDuration = project.clips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);
  if (totalDuration <= 0.05 || project.clips.length === 0) {
    throw new Error('Your timeline is empty. Add at least one video, image, or audio clip before exporting.');
  }

  const {width, height} = getAspectDimensions(project.aspectRatio, resolution);

  if (resolution === '4k' && totalDuration > 45) {
    throw new Error(
      '4K browser WASM export is capped at 45 seconds to prevent browser memory exhaustion. Choose 1080p or 1440p, or shorten the timeline.'
    );
  }

  const ffmpeg = await getFFmpeg(onProgress);

  onProgress({
    phase: 'preparing',
    percent: 12,
    message: 'Gathering local media files...',
  });

  const trackMap = new Map(project.tracks.map((t) => [t.id, t]));
  const trackOrder = new Map(project.tracks.map((t, idx) => [t.id, idx]));

  const blobsByMediaId = new Map<string, Blob>();
  for (const media of project.media) {
    const blob = await loadMediaBlob(media.id);
    if (blob) blobsByMediaId.set(media.id, blob);
  }

  onProgress({
    phase: 'audio',
    percent: 22,
    message: 'Mixing multi-track audio and fades...',
  });

  const masterAudioWav = await buildMasterAudioTrack(project, totalDuration, blobsByMediaId);

  const visibleVisualClips = project.clips
    .filter((c) => {
      const tr = trackMap.get(c.trackId);
      return tr && tr.visible && (c.type === 'video' || c.type === 'image') && c.mediaId && blobsByMediaId.has(c.mediaId);
    })
    .sort((a, b) => {
      // Lower tracks (larger index in UI if V1 is bottom, wait: in UI V2 is above V1, so reverse track index)
      const ta = trackOrder.get(a.trackId) ?? 0;
      const tb = trackOrder.get(b.trackId) ?? 0;
      if (ta !== tb) return tb - ta;
      return a.startTime - b.startTime;
    });

  const visibleOverlayClips = project.clips
    .filter((c) => {
      const tr = trackMap.get(c.trackId);
      return tr && tr.visible && (c.type === 'text' || c.type === 'subtitle') && (c.text || '').trim().length > 0;
    })
    .sort((a, b) => a.startTime - b.startTime);

  const createdFiles: string[] = [];

  try {
    const args: string[] = [];
    const filterSteps: string[] = [];

    // Input 0: Black/studio canvas base
    // Actually FFmpeg lavfi color source is input 0
    args.push('-f', 'lavfi', '-i', `color=c=0x0B0D12:s=${width}x${height}:r=${fps}:d=${totalDuration.toFixed(3)}`);

    let nextInputIdx = 1;
    let currentVideoLabel = '[0:v]';

    // Write visual clip inputs
    for (let i = 0; i < visibleVisualClips.length; i++) {
      const clip = visibleVisualClips[i];
      const media = project.media.find((m) => m.id === clip.mediaId);
      const blob = blobsByMediaId.get(clip.mediaId!);
      if (!blob) continue;

      const ext = getFileExtension(media?.name || clip.name, media?.mimeType || '');
      const fsName = `vis_${i}.${ext}`;
      await ffmpeg.writeFile(fsName, await fetchFile(blob));
      createdFiles.push(fsName);

      if (clip.type === 'image') {
        args.push('-loop', '1', '-t', clip.duration.toFixed(3), '-i', fsName);
      } else {
        const srcDur = Math.max(0.05, clip.duration * (clip.speed || 1));
        args.push('-ss', clip.sourceStart.toFixed(3), '-t', srcDur.toFixed(3), '-i', fsName);
      }

      const inIdx = nextInputIdx++;
      const vLabel = `vc_${i}`;
      const filters: string[] = [];

      if (clip.type === 'video') {
        if (clip.reversed) {
          if (clip.duration * (clip.speed || 1) > 25) {
            throw new Error(
              `Reversed clip "${clip.name}" exceeds 25 seconds, which exceeds browser FFmpeg memory limits. Split or shorten the reversed segment.`
            );
          }
          filters.push('reverse');
        }
        if (clip.speed !== 1) {
          filters.push(`setpts=(PTS-STARTPTS)/${clip.speed}`);
        } else {
          filters.push('setpts=PTS-STARTPTS');
        }
      } else {
        filters.push('setpts=PTS-STARTPTS');
      }

      // Crop
      if (clip.cropLeft > 0 || clip.cropRight > 0 || clip.cropTop > 0 || clip.cropBottom > 0) {
        const wFactor = Math.max(0.1, 1 - (clip.cropLeft + clip.cropRight) / 100);
        const hFactor = Math.max(0.1, 1 - (clip.cropTop + clip.cropBottom) / 100);
        const xFactor = clip.cropLeft / 100;
        const yFactor = clip.cropTop / 100;
        filters.push(`crop=iw*${wFactor.toFixed(4)}:ih*${hFactor.toFixed(4)}:iw*${xFactor.toFixed(4)}:ih*${yFactor.toFixed(4)}`);
      }

      if (clip.flipH) filters.push('hflip');
      if (clip.flipV) filters.push('vflip');

      // Scale to fit canvas * clip.scale
      const scaledW = Math.max(2, Math.round(width * clip.scale));
      const scaledH = Math.max(2, Math.round(height * clip.scale));
      filters.push(`scale=${scaledW}:${scaledH}:force_original_aspect_ratio=decrease`);

      if (clip.rotation !== 0) {
        const rad = ((clip.rotation * Math.PI) / 180).toFixed(4);
        filters.push(`format=rgba,rotate=${rad}:c=none:ow=rotw(${rad}):oh=roth(${rad})`);
      } else {
        filters.push('format=rgba');
      }

      // Color adjustments (brightness/contrast/saturation)
      const bVal = ((clip.brightness - 100) / 100).toFixed(2);
      const cVal = (clip.contrast / 100).toFixed(2);
      const sVal = (clip.saturation / 100).toFixed(2);
      if (clip.brightness !== 100 || clip.contrast !== 100 || clip.saturation !== 100) {
        filters.push(`eq=brightness=${bVal}:contrast=${cVal}:saturation=${sVal}`);
      }

      if (clip.opacity < 100) {
        filters.push(`colorchannelmixer=aa=${(clip.opacity / 100).toFixed(2)}`);
      }

      const fadeInDur = Math.max(
        clip.fadeIn,
        clip.transitionIn === 'fade' || clip.transitionIn === 'dissolve' ? clip.transitionInDuration : 0
      );
      if (fadeInDur > 0.05) {
        filters.push(`fade=t=in:st=0:d=${fadeInDur.toFixed(2)}:alpha=1`);
      }

      const fadeOutDur = Math.max(
        clip.fadeOut,
        clip.transitionOut === 'fade' || clip.transitionOut === 'dissolve' ? clip.transitionOutDuration : 0
      );
      if (fadeOutDur > 0.05 && clip.duration > fadeOutDur) {
        const st = Math.max(0, clip.duration - fadeOutDur).toFixed(2);
        filters.push(`fade=t=out:st=${st}:d=${fadeOutDur.toFixed(2)}:alpha=1`);
      }

      filters.push(`setpts=PTS+${clip.startTime.toFixed(3)}/TB`);

      filterSteps.push(`[${inIdx}:v]${filters.join(',')}[${vLabel}]`);

      const outLabel = `vstep_${i}`;
      const ox = `(W-w)/2+${Math.round((clip.x / 100) * width)}`;
      const oy = `(H-h)/2+${Math.round((clip.y / 100) * height)}`;
      const endT = (clip.startTime + clip.duration).toFixed(3);
      filterSteps.push(
        `${currentVideoLabel}[${vLabel}]overlay=x=${ox}:y=${oy}:enable='between(t,${clip.startTime.toFixed(3)},${endT})':eof_action=pass[${outLabel}]`
      );
      currentVideoLabel = `[${outLabel}]`;
    }

    // Write text & subtitle PNG overlays
    for (let j = 0; j < visibleOverlayClips.length; j++) {
      const tClip = visibleOverlayClips[j];
      const pngBytes = await renderTextClipToPngUint8(tClip, width, height);
      const pngName = `txt_${j}.png`;
      await ffmpeg.writeFile(pngName, pngBytes);
      createdFiles.push(pngName);

      args.push('-i', pngName);
      const inIdx = nextInputIdx++;
      const outLabel = `vtxt_${j}`;
      const startT = tClip.startTime.toFixed(3);
      const endT = (tClip.startTime + tClip.duration).toFixed(3);
      filterSteps.push(
        `${currentVideoLabel}[${inIdx}:v]overlay=0:0:enable='between(t,${startT},${endT})'[${outLabel}]`
      );
      currentVideoLabel = `[${outLabel}]`;
    }

    let audioInputIdx = -1;
    if (masterAudioWav) {
      await ffmpeg.writeFile('master_audio.wav', masterAudioWav);
      createdFiles.push('master_audio.wav');
      args.push('-i', 'master_audio.wav');
      audioInputIdx = nextInputIdx++;
    }

    if (filterSteps.length > 0) {
      // Ensure yuv420p output format
      filterSteps.push(`${currentVideoLabel}format=yuv420p[vfinal]`);
      args.push('-filter_complex', filterSteps.join(';'));
      args.push('-map', '[vfinal]');
    } else {
      args.push('-map', '0:v', '-pix_fmt', 'yuv420p');
    }

    if (audioInputIdx !== -1) {
      args.push('-map', `${audioInputIdx}:a`, '-c:a', 'aac', '-b:a', '192k');
    } else {
      args.push('-an');
    }

    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      resolution === '720p' ? '23' : '20',
      '-r',
      String(fps),
      '-t',
      totalDuration.toFixed(3),
      '-movflags',
      '+faststart',
      'output.mp4'
    );
    createdFiles.push('output.mp4');

    const progressHandler = ({progress}: {progress: number}) => {
      const clamped = Math.max(0, Math.min(1, progress || 0));
      onProgress({
        phase: 'rendering',
        percent: Math.round(30 + clamped * 65),
        message: `Encoding MP4 (${Math.round(clamped * 100)}%)...`,
      });
    };

    ffmpeg.on('progress', progressHandler);
    onProgress({
      phase: 'rendering',
      percent: 30,
      message: `Encoding ${width}×${height} MP4 at ${fps} FPS...`,
    });

    const exitCode = await ffmpeg.exec(args);
    ffmpeg.off('progress', progressHandler);

    if (exitCode !== 0) {
      throw new Error(`FFmpeg encoding exited with code ${exitCode}. One of the source media codecs or dimensions may be incompatible.`);
    }

    onProgress({
      phase: 'finalizing',
      percent: 98,
      message: 'Finalizing MP4 download...',
    });

    const data = await ffmpeg.readFile('output.mp4');
    const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
    const safeBuffer = new Uint8Array(bytes).buffer;
    return new Blob([safeBuffer], {type: 'video/mp4'});
  } finally {
    for (const file of createdFiles) {
      await ffmpeg.deleteFile(file).catch(() => {});
    }
  }
}
