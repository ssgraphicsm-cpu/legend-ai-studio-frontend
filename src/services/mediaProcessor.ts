import {MediaItem, MediaType} from '../types/editor';
import {saveMediaBlob} from './storage';

const MAX_WAVEFORM_DECODE_BYTES = 80 * 1024 * 1024; // 80 MB safety guard to avoid browser OOM

export function detectMediaType(file: File): MediaType | null {
  const mime = file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (
    mime.startsWith('video/') ||
    ['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi'].includes(ext)
  ) {
    return 'video';
  }
  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a'].includes(ext)
  ) {
    return 'audio';
  }
  if (
    mime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg'].includes(ext)
  ) {
    return 'image';
  }
  return null;
}

async function extractVideoMetadata(
  url: string
): Promise<{duration: number; width: number; height: number; thumbnailUrl: string}> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
    };

    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out reading video metadata. The format or codec may not be supported by this browser.'));
    }, 15000);

    video.onloadeddata = () => {
      const targetTime = video.duration > 0.5 ? Math.min(0.5, video.duration * 0.15) : 0;
      try {
        video.currentTime = targetTime;
      } catch {
        // Seek not supported yet, capture current frame
        captureFrame();
      }
    };

    const captureFrame = () => {
      window.clearTimeout(timeout);
      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;

      const canvas = document.createElement('canvas');
      const thumbW = 320;
      const thumbH = Math.max(120, Math.round((thumbW * vh) / vw));
      canvas.width = thumbW;
      canvas.height = thumbH;
      const ctx = canvas.getContext('2d');
      let thumbnailUrl = '';
      if (ctx) {
        ctx.fillStyle = '#141821';
        ctx.fillRect(0, 0, thumbW, thumbH);
        try {
          ctx.drawImage(video, 0, 0, thumbW, thumbH);
          thumbnailUrl = canvas.toDataURL('image/jpeg', 0.72);
        } catch {
          thumbnailUrl = '';
        }
      }
      cleanup();
      resolve({duration, width: vw, height: vh, thumbnailUrl});
    };

    video.onseeked = captureFrame;

    video.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      reject(new Error('Unsupported video codec or corrupted media file. Try MP4 (H.264) or WebM.'));
    };
  });
}

async function extractImageMetadata(
  url: string
): Promise<{width: number; height: number; thumbnailUrl: string}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 1280;
      const h = img.naturalHeight || 720;
      const canvas = document.createElement('canvas');
      const thumbW = 320;
      const thumbH = Math.max(120, Math.round((thumbW * h) / w));
      canvas.width = thumbW;
      canvas.height = thumbH;
      const ctx = canvas.getContext('2d');
      let thumbnailUrl = '';
      if (ctx) {
        ctx.drawImage(img, 0, 0, thumbW, thumbH);
        thumbnailUrl = canvas.toDataURL('image/jpeg', 0.8);
      }
      resolve({width: w, height: h, thumbnailUrl});
    };
    img.onerror = () => reject(new Error('Failed to load image file.'));
    img.src = url;
  });
}

async function extractAudioMetadataAndWaveform(
  file: Blob,
  url: string
): Promise<{duration: number; waveform: number[]}> {
  const duration = await new Promise<number>((resolve, reject) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.src = url;
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 5;
      resolve(dur);
    };
    audio.onerror = () => reject(new Error('Unsupported audio format.'));
  });

  if (file.size > MAX_WAVEFORM_DECODE_BYTES) {
    return {duration, waveform: []};
  }

  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return {duration, waveform: []};
    const ctx = new AudioCtx();
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);
    const samples = 96;
    const blockSize = Math.max(1, Math.floor(channelData.length / samples));
    const waveform: number[] = [];
    for (let i = 0; i < samples; i++) {
      let sum = 0;
      const start = i * blockSize;
      const step = Math.max(1, Math.floor(blockSize / 64));
      let count = 0;
      for (let j = 0; j < blockSize && start + j < channelData.length; j += step) {
        sum += Math.abs(channelData[start + j]);
        count++;
      }
      waveform.push(Math.min(1, count > 0 ? (sum / count) * 2.2 : 0.1));
    }
    await ctx.close().catch(() => {});
    return {duration: audioBuffer.duration || duration, waveform};
  } catch {
    return {duration, waveform: []};
  }
}

export async function extractVideoWaveformLightweight(file: Blob): Promise<number[]> {
  if (file.size > MAX_WAVEFORM_DECODE_BYTES) return [];
  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return [];
    const ctx = new AudioCtx();
    const buf = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(buf);
    const ch = decoded.getChannelData(0);
    const samples = 72;
    const block = Math.max(1, Math.floor(ch.length / samples));
    const peaks: number[] = [];
    for (let i = 0; i < samples; i++) {
      let max = 0;
      const start = i * block;
      const step = Math.max(1, Math.floor(block / 32));
      for (let j = 0; j < block && start + j < ch.length; j += step) {
        const v = Math.abs(ch[start + j]);
        if (v > max) max = v;
      }
      peaks.push(Math.min(1, max));
    }
    await ctx.close().catch(() => {});
    return peaks;
  } catch {
    return [];
  }
}

export async function processImportedFile(file: File): Promise<{
  item: MediaItem;
  blob: File;
}> {
  const type = detectMediaType(file);
  if (!type) {
    throw new Error(`Unsupported file type "${file.name}". Please import MP4, MOV, WebM, MKV, MP3, WAV, PNG, or JPG.`);
  }

  const id = `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const tempUrl = URL.createObjectURL(file);

  try {
    let duration = 5;
    let width = 1280;
    let height = 720;
    let thumbnailUrl = '';
    let waveform: number[] | undefined;

    if (type === 'video') {
      const meta = await extractVideoMetadata(tempUrl);
      duration = meta.duration;
      width = meta.width;
      height = meta.height;
      thumbnailUrl = meta.thumbnailUrl;
      waveform = await extractVideoWaveformLightweight(file);
    } else if (type === 'image') {
      const meta = await extractImageMetadata(tempUrl);
      duration = 5;
      width = meta.width;
      height = meta.height;
      thumbnailUrl = meta.thumbnailUrl;
    } else {
      const meta = await extractAudioMetadataAndWaveform(file, tempUrl);
      duration = meta.duration;
      width = 0;
      height = 0;
      waveform = meta.waveform;
    }

    await saveMediaBlob(id, file);

    const item: MediaItem = {
      id,
      name: file.name,
      type,
      mimeType: file.type || (type === 'video' ? 'video/mp4' : type === 'audio' ? 'audio/mpeg' : 'image/png'),
      size: file.size,
      duration,
      width,
      height,
      thumbnailUrl,
      waveform,
      createdAt: Date.now(),
    };

    return {item, blob: file};
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

export type BuiltInSfxPreset = 'whoosh' | 'click' | 'chime' | 'sub-impact' | 'ambient-pad';

function encodeWavFromFloat32(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([view], {type: 'audio/wav'});
}

export async function generateRoyaltyFreeSfxFile(preset: BuiltInSfxPreset): Promise<{
  item: MediaItem;
  blob: File;
}> {
  const sampleRate = 44100;
  const durationMap: Record<BuiltInSfxPreset, number> = {
    whoosh: 1.2,
    click: 0.25,
    chime: 1.8,
    'sub-impact': 1.5,
    'ambient-pad': 6.0,
  };
  const labelMap: Record<BuiltInSfxPreset, string> = {
    whoosh: 'SFX_Transition_Whoosh.wav',
    click: 'SFX_UI_Snap_Click.wav',
    chime: 'SFX_Studio_Chime.wav',
    'sub-impact': 'SFX_Cinema_Sub_Drop.wav',
    'ambient-pad': 'Music_RoyaltyFree_Pulse_Pad.wav',
  };

  const duration = durationMap[preset];
  const length = Math.floor(sampleRate * duration);
  const samples = new Float32Array(length);

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const norm = t / duration;
    if (preset === 'whoosh') {
      const env = Math.sin(Math.PI * norm);
      const noise = (Math.random() * 2 - 1) * 0.45;
      const sweep = Math.sin(2 * Math.PI * (140 + 420 * Math.sin(Math.PI * norm)) * t) * 0.25;
      samples[i] = (noise + sweep) * env * 0.65;
    } else if (preset === 'click') {
      const env = Math.exp(-t * 48);
      samples[i] = Math.sin(2 * Math.PI * 1450 * t) * env * 0.7;
    } else if (preset === 'chime') {
      const env = Math.exp(-t * 2.4);
      const f1 = Math.sin(2 * Math.PI * 523.25 * t);
      const f2 = Math.sin(2 * Math.PI * 659.25 * t) * 0.6;
      const f3 = Math.sin(2 * Math.PI * 783.99 * t) * 0.4;
      samples[i] = (f1 + f2 + f3) * 0.3 * env;
    } else if (preset === 'sub-impact') {
      const env = Math.exp(-t * 3.1);
      const freq = 110 * Math.exp(-t * 2.2) + 36;
      samples[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.85;
    } else {
      const fadeIn = Math.min(1, t / 0.8);
      const fadeOut = Math.min(1, (duration - t) / 1.0);
      const env = fadeIn * fadeOut;
      const root = Math.sin(2 * Math.PI * 130.81 * t);
      const fifth = Math.sin(2 * Math.PI * 196.0 * t) * 0.6;
      const ninth = Math.sin(2 * Math.PI * 293.66 * t) * 0.35;
      samples[i] = (root + fifth + ninth) * 0.24 * env;
    }
  }

  const wavBlob = encodeWavFromFloat32(samples, sampleRate);
  const file = new File([wavBlob], labelMap[preset], {type: 'audio/wav'});
  const {item, blob} = await processImportedFile(file);
  item.isBuiltIn = true;
  return {item, blob};
}
