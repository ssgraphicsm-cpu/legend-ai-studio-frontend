import {Clip, FilterPreset} from '../types/editor';

export function buildFilterString(clip: Clip): string {
  let b = clip.brightness;
  let c = clip.contrast;
  let s = clip.saturation;
  let extra = '';

  const preset: FilterPreset = clip.filterPreset || 'none';
  if (preset === 'cinematic') {
    c = Math.round(c * 1.12);
    s = Math.round(s * 0.88);
    extra = ' sepia(0.08)';
  } else if (preset === 'vivid') {
    c = Math.round(c * 1.1);
    s = Math.round(s * 1.35);
  } else if (preset === 'noir') {
    s = 0;
    c = Math.round(c * 1.25);
  } else if (preset === 'warm') {
    extra = ' sepia(0.22)';
    b = Math.round(b * 1.03);
  } else if (preset === 'cool') {
    extra = ' hue-rotate(190deg) saturate(0.9) hue-rotate(-190deg)';
    s = Math.round(s * 0.92);
  }

  return `brightness(${b}%) contrast(${c}%) saturate(${s}%)${extra}`;
}

export function computeClipVisualOpacity(clip: Clip, localTime: number): number {
  let alpha = Math.max(0, Math.min(1, clip.opacity / 100));

  if (clip.fadeIn > 0 && localTime < clip.fadeIn) {
    alpha *= Math.max(0, Math.min(1, localTime / clip.fadeIn));
  }
  const timeFromEnd = clip.duration - localTime;
  if (clip.fadeOut > 0 && timeFromEnd < clip.fadeOut) {
    alpha *= Math.max(0, Math.min(1, timeFromEnd / clip.fadeOut));
  }

  if (
    (clip.transitionIn === 'fade' || clip.transitionIn === 'dissolve') &&
    clip.transitionInDuration > 0 &&
    localTime < clip.transitionInDuration
  ) {
    alpha *= Math.max(0, Math.min(1, localTime / clip.transitionInDuration));
  }
  if (
    (clip.transitionOut === 'fade' || clip.transitionOut === 'dissolve') &&
    clip.transitionOutDuration > 0 &&
    timeFromEnd < clip.transitionOutDuration
  ) {
    alpha *= Math.max(0, Math.min(1, timeFromEnd / clip.transitionOutDuration));
  }

  return alpha;
}

export function computeSlideOffset(clip: Clip, localTime: number, canvasWidth: number): number {
  let offsetX = 0;
  if (
    (clip.transitionIn === 'slide-left' || clip.transitionIn === 'slide-right') &&
    clip.transitionInDuration > 0 &&
    localTime < clip.transitionInDuration
  ) {
    const progress = 1 - Math.max(0, Math.min(1, localTime / clip.transitionInDuration));
    const eased = progress * progress;
    offsetX += (clip.transitionIn === 'slide-left' ? 1 : -1) * canvasWidth * eased;
  }
  const timeFromEnd = clip.duration - localTime;
  if (
    (clip.transitionOut === 'slide-left' || clip.transitionOut === 'slide-right') &&
    clip.transitionOutDuration > 0 &&
    timeFromEnd < clip.transitionOutDuration
  ) {
    const progress = 1 - Math.max(0, Math.min(1, timeFromEnd / clip.transitionOutDuration));
    const eased = progress * progress;
    offsetX += (clip.transitionOut === 'slide-left' ? -1 : 1) * canvasWidth * eased;
  }
  return offsetX;
}

export function drawVisualSourceOnCanvas(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcWidth: number,
  srcHeight: number,
  clip: Clip,
  canvasWidth: number,
  canvasHeight: number,
  localTime: number
): void {
  if (!srcWidth || !srcHeight) return;

  const cropL = Math.max(0, Math.min(0.45, clip.cropLeft / 100));
  const cropR = Math.max(0, Math.min(0.45, clip.cropRight / 100));
  const cropT = Math.max(0, Math.min(0.45, clip.cropTop / 100));
  const cropB = Math.max(0, Math.min(0.45, clip.cropBottom / 100));

  const sx = srcWidth * cropL;
  const sy = srcHeight * cropT;
  const sw = Math.max(1, srcWidth * (1 - cropL - cropR));
  const sh = Math.max(1, srcHeight * (1 - cropT - cropB));

  // Fit source inside canvas preserving aspect ratio, then apply clip.scale
  const fitScale = Math.min(canvasWidth / sw, canvasHeight / sh);
  const dw = sw * fitScale * clip.scale;
  const dh = sh * fitScale * clip.scale;

  const slideOffsetX = computeSlideOffset(clip, localTime, canvasWidth);
  const cx = canvasWidth / 2 + (clip.x / 100) * canvasWidth + slideOffsetX;
  const cy = canvasHeight / 2 + (clip.y / 100) * canvasHeight;

  const alpha = computeClipVisualOpacity(clip, localTime);
  if (alpha <= 0.005) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.filter = buildFilterString(clip);
  ctx.translate(cx, cy);
  ctx.rotate((clip.rotation * Math.PI) / 180);
  ctx.scale(clip.flipH ? -1 : 1, clip.flipV ? -1 : 1);
  ctx.drawImage(source, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();

  // Dip to black overlay if transitionIn / transitionOut is dip-black
  let dipOpacity = 0;
  if (clip.transitionIn === 'dip-black' && clip.transitionInDuration > 0 && localTime < clip.transitionInDuration) {
    dipOpacity = Math.max(dipOpacity, 1 - localTime / clip.transitionInDuration);
  }
  const timeFromEnd = clip.duration - localTime;
  if (clip.transitionOut === 'dip-black' && clip.transitionOutDuration > 0 && timeFromEnd < clip.transitionOutDuration) {
    dipOpacity = Math.max(dipOpacity, 1 - timeFromEnd / clip.transitionOutDuration);
  }
  if (dipOpacity > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, dipOpacity)})`;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    ctx.restore();
  }
}

export function drawTextOrSubtitleClip(
  ctx: CanvasRenderingContext2D,
  clip: Clip,
  canvasWidth: number,
  canvasHeight: number,
  localTime: number
): void {
  const rawText = clip.text || '';
  if (!rawText.trim()) return;

  let displayText = rawText;
  let animAlpha = 1;
  let animScale = 1;
  let animOffsetY = 0;

  const anim = clip.textAnimation || 'none';
  const animWindow = Math.min(0.45, clip.duration * 0.4);
  if (anim === 'fade' && animWindow > 0 && localTime < animWindow) {
    animAlpha = Math.max(0, Math.min(1, localTime / animWindow));
  } else if (anim === 'pop' && animWindow > 0 && localTime < animWindow) {
    const t = Math.max(0, Math.min(1, localTime / animWindow));
    animAlpha = t;
    animScale = 0.72 + 0.28 * Math.sin((t * Math.PI) / 2);
  } else if (anim === 'slide-up' && animWindow > 0 && localTime < animWindow) {
    const t = Math.max(0, Math.min(1, localTime / animWindow));
    animAlpha = t;
    animOffsetY = (1 - t) * (canvasHeight * 0.05);
  } else if (anim === 'typewriter') {
    const revealDuration = Math.min(clip.duration * 0.7, Math.max(0.6, rawText.length * 0.045));
    const chars = Math.max(1, Math.floor((Math.min(localTime, revealDuration) / revealDuration) * rawText.length));
    displayText = rawText.slice(0, chars);
  }

  const baseAlpha = computeClipVisualOpacity(clip, localTime) * animAlpha;
  if (baseAlpha <= 0.01) return;

  const scaleFactor = canvasHeight / 1080;
  const fontSize = Math.max(14, Math.round((clip.fontSize || (clip.type === 'subtitle' ? 42 : 64)) * scaleFactor));
  const fontFamily = clip.fontFamily || 'Plus Jakarta Sans';
  const weight = clip.bold ? '700' : '500';
  const style = clip.italic ? 'italic' : 'normal';
  const align = clip.textAlign || 'center';

  ctx.save();
  ctx.globalAlpha = baseAlpha;
  ctx.font = `${style} ${weight} ${fontSize}px "${fontFamily}", system-ui, sans-serif`;
  ctx.textBaseline = 'middle';

  const lines = displayText.split('\n');
  const lineHeight = fontSize * 1.28;
  const maxWidth = canvasWidth * 0.85;

  const measuredWidths = lines.map((line) => Math.min(maxWidth, ctx.measureText(line).width));
  const boxWidth = Math.max(...measuredWidths, fontSize * 2) + fontSize * 0.9;
  const boxHeight = lines.length * lineHeight + fontSize * 0.5;

  const defaultY = clip.type === 'subtitle' ? 34 : 0;
  const xPos = canvasWidth / 2 + ((clip.x ?? 0) / 100) * canvasWidth;
  const yPos = canvasHeight / 2 + ((clip.y ?? defaultY) / 100) * canvasHeight + animOffsetY;

  ctx.translate(xPos, yPos);
  ctx.rotate(((clip.rotation || 0) * Math.PI) / 180);
  ctx.scale((clip.scale || 1) * animScale, (clip.scale || 1) * animScale);

  const bgOpacity = clip.backgroundOpacity ?? (clip.type === 'subtitle' ? 0.72 : 0);
  const bgColor = clip.backgroundColor || '#0B0D12';

  if (bgOpacity > 0.01 || clip.subtitleStyle === 'boxed' || clip.subtitleStyle === 'contrast') {
    const effectiveOpacity = clip.subtitleStyle === 'contrast' ? 0.92 : clip.subtitleStyle === 'boxed' ? 0.78 : bgOpacity;
    ctx.save();
    ctx.globalAlpha = baseAlpha * effectiveOpacity;
    ctx.fillStyle = clip.subtitleStyle === 'contrast' ? '#000000' : bgColor;
    const radius = Math.max(6, fontSize * 0.22);
    const bx = -boxWidth / 2;
    const by = -boxHeight / 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxWidth, boxHeight, radius);
    ctx.fill();
    ctx.restore();
  }

  ctx.textAlign = align;
  const textDrawX = align === 'left' ? -boxWidth / 2 + fontSize * 0.45 : align === 'right' ? boxWidth / 2 - fontSize * 0.45 : 0;

  lines.forEach((line, idx) => {
    const ly = (idx - (lines.length - 1) / 2) * lineHeight;
    if (clip.subtitleStyle === 'cinema' || clip.subtitleStyle === 'clean' || bgOpacity < 0.15) {
      ctx.lineWidth = Math.max(2, fontSize * 0.08);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.strokeText(line, textDrawX, ly, maxWidth);
    }
    ctx.fillStyle = clip.textColor || '#FFFFFF';
    ctx.fillText(line, textDrawX, ly, maxWidth);
  });

  ctx.restore();
}

export async function renderTextClipToPngUint8(
  clip: Clip,
  width: number,
  height: number
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Render mid-clip static state (after intro animation) for crisp overlay burn-in
    const steadyTime = Math.min(clip.duration / 2, Math.max(0.5, clip.fadeIn + 0.5));
    drawTextOrSubtitleClip(ctx, clip, width, height, steadyTime);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return new Uint8Array();
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}
