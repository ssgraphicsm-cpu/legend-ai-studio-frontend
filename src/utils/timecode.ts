import {AspectRatio, Clip, ExportResolution} from '../types/editor';

export function formatTimecode(seconds: number, showFrames = false, fps = 30): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe % 1) * fps);

  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');

  if (hrs > 0) {
    const hh = String(hrs).padStart(2, '0');
    return showFrames
      ? `${hh}:${mm}:${ss}:${String(frames).padStart(2, '0')}`
      : `${hh}:${mm}:${ss}`;
  }
  return showFrames
    ? `${mm}:${ss}:${String(frames).padStart(2, '0')}`
    : `${mm}:${ss}.${String(Math.floor((safe % 1) * 10)).padStart(1, '0')}`;
}

export function formatDurationCompact(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function getAspectDimensions(
  aspectRatio: AspectRatio,
  resolution: ExportResolution = '1080p'
): {width: number; height: number} {
  const shortEdgeMap: Record<ExportResolution, number> = {
    '720p': 720,
    '1080p': 1080,
    '1440p': 1440,
    '4k': 2160,
  };
  const base = shortEdgeMap[resolution];

  const ratioMap: Record<AspectRatio, [number, number]> = {
    '16:9': [16, 9],
    '9:16': [9, 16],
    '1:1': [1, 1],
    '4:5': [4, 5],
    '21:9': [21, 9],
  };

  const [rw, rh] = ratioMap[aspectRatio];
  let width: number;
  let height: number;

  if (rw >= rh) {
    height = base;
    width = Math.round((base * rw) / rh);
  } else {
    width = base;
    height = Math.round((base * rh) / rw);
  }

  // Ensure even dimensions for H.264/MP4 encoding
  width = width % 2 === 0 ? width : width + 1;
  height = height % 2 === 0 ? height : height + 1;
  return {width, height};
}

export function parseSrtTimestamp(ts: string): number {
  const match = ts.trim().match(/(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/);
  if (!match) return 0;
  const [, h, m, s, ms] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000;
}

export function formatSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function parseSrtContent(srtText: string): Array<{startTime: number; duration: number; text: string}> {
  const blocks = srtText.replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
  const entries: Array<{startTime: number; duration: number; text: string}> = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const timingLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingLineIdx === -1) continue;
    const [startRaw, endRaw] = lines[timingLineIdx].split('-->');
    const startTime = parseSrtTimestamp(startRaw);
    const endTime = parseSrtTimestamp(endRaw);
    const text = lines.slice(timingLineIdx + 1).join('\n');
    if (text && endTime > startTime) {
      entries.push({
        startTime,
        duration: Math.max(0.4, endTime - startTime),
        text,
      });
    }
  }
  return entries;
}

export function generateSrtFromClips(clips: Clip[]): string {
  const subClips = clips
    .filter((c) => c.type === 'subtitle' || c.type === 'text')
    .sort((a, b) => a.startTime - b.startTime);

  return subClips
    .map((clip, idx) => {
      const start = formatSrtTimestamp(clip.startTime);
      const end = formatSrtTimestamp(clip.startTime + clip.duration);
      return `${idx + 1}\n${start} --> ${end}\n${clip.text || clip.name}\n`;
    })
    .join('\n');
}
