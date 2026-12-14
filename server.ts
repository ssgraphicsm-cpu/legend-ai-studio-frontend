import 'dotenv/config';
import {execFile} from 'child_process';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import {fileURLToPath} from 'url';
import {promisify} from 'util';
import {GoogleGenAI, Type} from '@google/genai';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const FFMPEG_BIN = '/usr/bin/ffmpeg';
const FFPROBE_BIN = '/usr/bin/ffprobe';

const UPLOAD_ROOT = path.resolve('/tmp', 'legend_studio_uploads');
const OUTPUT_ROOT = path.resolve('/tmp', 'legend_studio_outputs');
fs.mkdirSync(UPLOAD_ROOT, {recursive: true});
fs.mkdirSync(OUTPUT_ROOT, {recursive: true});

const ALLOWED_MEDIA_EXTS = new Set([
  '.mp4',
  '.mov',
  '.webm',
  '.mkv',
  '.avi',
  '.mp3',
  '.wav',
  '.m4a',
  '.ogg',
  '.aac',
]);

function safeResolveWithin(baseDir: string, fileName: string): string {
  const resolved = path.resolve(baseDir, fileName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid file path outside workspace boundary.');
  }
  return resolved;
}

function removeFilesQuietly(paths: string[]) {
  for (const p of paths) {
    if (!p) continue;
    try {
      if (p.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(p)) {
        fs.unlinkSync(p);
      }
    } catch {
      // ignore cleanup error
    }
  }
}

// Sweep stale output/upload temp files older than 25 minutes
setInterval(() => {
  const cutoff = Date.now() - 25 * 60 * 1000;
  for (const dir of [UPLOAD_ROOT, OUTPUT_ROOT]) {
    try {
      for (const name of fs.readdirSync(dir)) {
        const full = safeResolveWithin(dir, name);
        const stat = fs.statSync(full);
        if (stat.mtimeMs < cutoff) {
          fs.unlinkSync(full);
        }
      }
    } catch {
      // ignore sweep error
    }
  }
}, 5 * 60 * 1000).unref();

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_ROOT),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_MEDIA_EXTS.has(ext) ? ext : '.mp4';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  }),
  limits: {
    fileSize: 120 * 1024 * 1024, // 120 MB max per media file
    files: 6,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mimeOk =
      file.mimetype.startsWith('video/') ||
      file.mimetype.startsWith('audio/') ||
      file.mimetype === 'application/octet-stream';
    if (ALLOWED_MEDIA_EXTS.has(ext) || mimeOk) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported media format. Upload MP4, MOV, WebM, MKV, MP3, or WAV.'));
    }
  },
});

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTtsGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Lightweight server-side abuse protection / hourly rate limiter per client IP
const rateBuckets = new Map<string, {count: number; resetAt: number}>();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_REQ_PER_HOUR = 80;

function checkRateLimit(req: express.Request): {allowed: boolean; remaining: number} {
  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, {count: 1, resetAt: now + WINDOW_MS});
    return {allowed: true, remaining: MAX_REQ_PER_HOUR - 1};
  }
  if (entry.count >= MAX_REQ_PER_HOUR) {
    return {allowed: false, remaining: 0};
  }
  entry.count += 1;
  return {allowed: true, remaining: MAX_REQ_PER_HOUR - entry.count};
}

function parseApiError(err: unknown): {status: number; message: string; requiresPaidKey: boolean} {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('billing') ||
    lower.includes('paid')
  ) {
    return {
      status: 429,
      message:
        'This AI capability exceeded free-tier quota or requires a billing-enabled Gemini API key in Settings > Secrets.',
      requiresPaidKey: true,
    };
  }
  if (lower.includes('permission_denied') || lower.includes('403') || lower.includes('api_key_invalid')) {
    return {
      status: 403,
      message: 'API key permission denied or invalid. Check GEMINI_API_KEY in Settings > Secrets.',
      requiresPaidKey: false,
    };
  }
  return {status: 500, message: raw || 'Upstream AI request failed.', requiresPaidKey: false};
}

interface ProbeSummary {
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

async function probeMedia(filePath: string): Promise<ProbeSummary> {
  const {stdout} = await execFileAsync(
    FFPROBE_BIN,
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    {timeout: 30000}
  );
  const parsed = JSON.parse(stdout || '{}');
  const streams: Array<Record<string, unknown>> = Array.isArray(parsed.streams) ? parsed.streams : [];
  const vStream = streams.find((s) => s.codec_type === 'video');
  const aStream = streams.find((s) => s.codec_type === 'audio');

  let fps = 30;
  if (vStream && typeof vStream.r_frame_rate === 'string' && vStream.r_frame_rate.includes('/')) {
    const [num, den] = vStream.r_frame_rate.split('/').map(Number);
    if (den > 0 && num > 0) fps = Math.round((num / den) * 100) / 100;
  }

  return {
    duration: Math.max(0.1, Number(parsed.format?.duration || vStream?.duration || 0)),
    width: Number(vStream?.width || 1280),
    height: Number(vStream?.height || 720),
    fps,
    hasVideo: Boolean(vStream),
    hasAudio: Boolean(aStream),
  };
}

async function detectScenes(filePath: string): Promise<number[]> {
  try {
    const {stderr} = await execFileAsync(
      FFMPEG_BIN,
      ['-i', filePath, '-vf', "fps=2,select='gt(scene,0.3)',showinfo", '-f', 'null', '-'],
      {timeout: 45000, maxBuffer: 8 * 1024 * 1024}
    ).catch((e: {stderr?: string}) => ({stderr: e.stderr || ''}));

    const times: number[] = [];
    const regex = /pts_time:([0-9.]+)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(stderr || '')) !== null) {
      const t = Number(match[1]);
      if (Number.isFinite(t) && (times.length === 0 || t - times[times.length - 1] >= 0.8)) {
        times.push(Math.round(t * 100) / 100);
      }
      if (times.length >= 16) break;
    }
    return times;
  } catch {
    return [];
  }
}

async function detectSilences(filePath: string): Promise<Array<{start: number; end: number}>> {
  try {
    const {stderr} = await execFileAsync(
      FFMPEG_BIN,
      ['-i', filePath, '-af', 'silencedetect=noise=-30dB:d=0.65', '-f', 'null', '-'],
      {timeout: 45000, maxBuffer: 8 * 1024 * 1024}
    ).catch((e: {stderr?: string}) => ({stderr: e.stderr || ''}));

    const intervals: Array<{start: number; end: number}> = [];
    let pendingStart: number | null = null;
    for (const line of (stderr || '').split('\n')) {
      const sMatch = line.match(/silence_start:\s*([0-9.]+)/);
      if (sMatch) pendingStart = Number(sMatch[1]);
      const eMatch = line.match(/silence_end:\s*([0-9.]+)/);
      if (eMatch && pendingStart !== null) {
        intervals.push({
          start: Math.round(pendingStart * 100) / 100,
          end: Math.round(Number(eMatch[1]) * 100) / 100,
        });
        pendingStart = null;
      }
    }
    return intervals;
  } catch {
    return [];
  }
}

async function extractTranscript(filePath: string, ai: GoogleGenAI | null): Promise<string> {
  if (!ai) return '';
  const tempMp3 = safeResolveWithin(UPLOAD_ROOT, `${crypto.randomUUID()}_stt.mp3`);
  try {
    await execFileAsync(
      FFMPEG_BIN,
      ['-y', '-i', filePath, '-t', '75', '-vn', '-ac', '1', '-ar', '16000', '-b:a', '48k', tempMp3],
      {timeout: 45000}
    );
    const bytes = fs.readFileSync(tempMp3);
    if (bytes.length < 500) return '';
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {inlineData: {mimeType: 'audio/mp3', data: bytes.toString('base64')}},
          {text: 'Transcribe the speech accurately. Include approximate timestamps [MM:SS] per sentence if possible.'},
        ],
      },
    });
    return (response.text || '').trim();
  } catch {
    return '';
  } finally {
    removeFilesQuietly([tempMp3]);
  }
}

function getTargetDimensions(aspectRatio: string): {width: number; height: number} {
  switch (aspectRatio) {
    case '9:16':
      return {width: 720, height: 1280};
    case '1:1':
      return {width: 720, height: 720};
    case '4:5':
      return {width: 720, height: 900};
    case '21:9':
      return {width: 1280, height: 548};
    default:
      return {width: 1280, height: 720};
  }
}

function getFfmpegColorFilter(preset: string): string {
  switch (preset) {
    case 'cinematic':
      return 'eq=contrast=1.12:saturation=0.88:brightness=-0.02';
    case 'vivid':
      return 'eq=contrast=1.08:saturation=1.28:brightness=0.02';
    case 'noir':
      return 'hue=s=0,eq=contrast=1.22';
    case 'warm':
      return 'colorbalance=rs=0.08:gs=0.02:bs=-0.08';
    case 'cool':
      return 'colorbalance=rs=-0.06:bs=0.09';
    default:
      return '';
  }
}

async function createAppServer() {
  const app = express();
  app.use(express.json({limit: '15mb'}));

  app.get('/api/ai/provider-status', (_req, res) => {
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    const videoGenConfigured = Boolean(
      process.env.VIDEO_GEN_API_KEY || process.env.ENABLE_VEO_VIDEO_GEN === 'true'
    );
    const adsenseClientId = process.env.VITE_ADSENSE_CLIENT_ID || process.env.ADSENSE_CLIENT_ID || '';
    res.json({
      legendBackendUrl: 'https://legend-ai-studio.onrender.com',
      geminiConfigured,
      imageUnderstandingConfigured: geminiConfigured,
      imageGenerationRequiresPaidKey: true,
      videoGenerationConfigured: videoGenConfigured,
      autoVideoEditConfigured: true,
      sceneDetectionConfigured: true,
      audioEnhanceConfigured: true,
      speechToTextConfigured: geminiConfigured,
      backgroundRemovalConfigured: false,
      adsenseConfigured: Boolean(adsenseClientId),
      adsenseClientId,
      supportedProviders: {
        chatAndTextAi: 'https://legend-ai-studio.onrender.com',
        videoTrim: 'https://legend-ai-studio.onrender.com/video/trim',
        ffmpegServer: FFMPEG_BIN,
        localMp4Export: 'ffmpeg.wasm (client-side)',
      },
    });
  });

  // Real Multimodal Image Understanding & Q&A via gemini-4-hydrogen
  app.post('/api/ai/image-understand', async (req, res) => {
    const rl = checkRateLimit(req);
    if (!rl.allowed) {
      res.status(429).json({error: 'Hourly AI request limit reached for abuse protection. Please wait before trying again.'});
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Server GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Settings > Secrets to enable image understanding.',
      });
      return;
    }

    const {imageBase64, mimeType, prompt, language} = req.body || {};
    if (typeof imageBase64 !== 'string' || !imageBase64.trim() || typeof mimeType !== 'string') {
      res.status(400).json({error: 'A valid base64 image and mimeType are required.'});
      return;
    }
    if (!mimeType.startsWith('image/')) {
      res.status(400).json({error: 'Only image MIME types are supported.'});
      return;
    }

    const langInstruction =
      language === 'ur'
        ? 'Respond naturally in Urdu script (اردو).'
        : language === 'roman-ur'
          ? 'Respond naturally in Roman Urdu.'
          : language === 'en'
            ? 'Respond in clear English.'
            : 'Match the language of the user prompt (English, Urdu, or Roman Urdu).';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {inlineData: {mimeType, data: imageBase64}},
            {
              text:
                typeof prompt === 'string' && prompt.trim()
                  ? prompt.trim()
                  : 'Provide a detailed visual description, key subjects, composition, colors, and actionable insights about this image.',
            },
          ],
        },
        config: {
          systemInstruction: `You are LEGEND AI Vision Assistant. Analyze the uploaded image accurately without inventing details not visible. ${langInstruction}`,
        },
      });
      res.json({text: response.text || '', model: 'gemini-4-hydrogen'});
    } catch (err) {
      const parsed = parseApiError(err);
      res.status(parsed.status).json({error: parsed.message, requiresPaidKey: parsed.requiresPaidKey});
    }
  });

  // Image Prompt Enhancement via gemini-4-hydrogen
  app.post('/api/ai/enhance-prompt', async (req, res) => {
    const rl = checkRateLimit(req);
    if (!rl.allowed) {
      res.status(429).json({error: 'Hourly AI request limit reached.'});
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({error: 'GEMINI_API_KEY is not configured on the server.'});
      return;
    }
    const {prompt} = req.body || {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({error: 'Prompt text is required.'});
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Rewrite and enhance this visual prompt for high-craft image/video production with lighting, lens, composition, and texture details. Return only the enhanced prompt text:\n\n${prompt.trim()}`,
      });
      res.json({enhancedPrompt: (response.text || '').trim()});
    } catch (err) {
      const parsed = parseApiError(err);
      res.status(parsed.status).json({error: parsed.message});
    }
  });

  // Real AI Image Generation & Variations via gemini-3.1-flash-lite-image
  app.post('/api/ai/image-generate', async (req, res) => {
    const rl = checkRateLimit(req);
    if (!rl.allowed) {
      res.status(429).json({error: 'Hourly AI request limit reached.'});
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Image generation requires a billing-enabled Gemini API key.',
        requiresPaidKey: true,
      });
      return;
    }

    const {prompt, aspectRatio, referenceImageBase64, referenceMimeType} = req.body || {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({error: 'Prompt is required.'});
      return;
    }

    const parts: Array<{text: string} | {inlineData: {data: string; mimeType: string}}> = [];
    if (
      typeof referenceImageBase64 === 'string' &&
      referenceImageBase64.trim() &&
      typeof referenceMimeType === 'string' &&
      referenceMimeType.startsWith('image/')
    ) {
      parts.push({
        inlineData: {data: referenceImageBase64, mimeType: referenceMimeType},
      });
    }
    parts.push({text: prompt.trim()});

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: {parts},
        config: {
          imageConfig: {
            aspectRatio: typeof aspectRatio === 'string' ? aspectRatio : '1:1',
          },
        },
      });

      const outParts = response.candidates?.[0]?.content?.parts ?? [];
      for (const part of outParts) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          res.json({
            imageDataUrl: `data:${mime};base64,${part.inlineData.data}`,
            mimeType: mime,
            model: 'gemini-3.1-flash-lite-image',
          });
          return;
        }
      }
      res.status(502).json({error: 'The image model returned no image output.'});
    } catch (err) {
      const parsed = parseApiError(err);
      res.status(parsed.status).json({error: parsed.message, requiresPaidKey: parsed.requiresPaidKey});
    }
  });

  // Real AI Voiceover / TTS via gemini-3.8-flash-lite-tts (v1beta)
  app.post('/api/ai/tts', async (req, res) => {
    const rl = checkRateLimit(req);
    if (!rl.allowed) {
      res.status(429).json({error: 'Hourly AI request limit reached.'});
      return;
    }
    const ttsAi = getTtsGeminiClient();
    if (!ttsAi) {
      res.status(503).json({error: 'GEMINI_API_KEY is not configured on the server.'});
      return;
    }

    const {text, voiceName, style} = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({error: 'Voiceover script text is required.'});
      return;
    }

    const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
    const safeVoice = allowedVoices.includes(voiceName) ? voiceName : 'Kore';

    try {
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.trim().slice(0, 2000),
                ...(typeof style === 'string' && style.trim()
                  ? {speechMetadata: {style: style.trim().slice(0, 120)}}
                  : {}),
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {voiceName: safeVoice},
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({error: 'TTS model returned no audio data.'});
        return;
      }
      res.json({
        audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
        voiceName: safeVoice,
        model: 'gemini-3.8-flash-lite-tts',
      });
    } catch (err) {
      const parsed = parseApiError(err);
      res.status(parsed.status).json({error: parsed.message, requiresPaidKey: parsed.requiresPaidKey});
    }
  });

  // Real Backend AI Auto Video Editor: Analyze + AI Plan + Execute FFmpeg Processing
  app.post('/api/video/auto-edit', upload.array('videos', 6), async (req, res) => {
    const rl = checkRateLimit(req);
    if (!rl.allowed) {
      res.status(429).json({error: 'Hourly processing limit reached. Please try again later.'});
      return;
    }

    const files = (req.files as Express.Multer.File[]) || [];
    const tempPaths = files.map((f) => f.path);
    const workFilesToClean: string[] = [...tempPaths];

    try {
      if (files.length === 0) {
        res.status(400).json({error: 'Please upload at least one video file to start AI editing.'});
        return;
      }

      const instruction = String(req.body?.instruction || 'Make this video clean and professional.').trim().slice(0, 1000);
      const style = String(req.body?.style || 'Professional').trim().slice(0, 60);
      const language = String(req.body?.language || 'auto').trim().slice(0, 20);

      // 1. Probe all uploaded clips
      const probes = await Promise.all(files.map((f) => probeMedia(f.path)));
      const totalDuration = probes.reduce((sum, p) => sum + p.duration, 0);

      // 2. If multiple videos, concatenate into one intermediate file first, else use primary file
      let workingVideoPath = files[0].path;
      let workingProbe = probes[0];

      if (files.length > 1) {
        const concatPath = safeResolveWithin(UPLOAD_ROOT, `${crypto.randomUUID()}_concat.mp4`);
        workFilesToClean.push(concatPath);
        const inputArgs: string[] = ['-y'];
        const filterInputs: string[] = [];
        const baseW = probes[0].width || 1280;
        const baseH = probes[0].height || 720;

        files.forEach((f, idx) => {
          inputArgs.push('-i', f.path);
          const p = probes[idx];
          filterInputs.push(
            `[${idx}:v]scale=${baseW}:${baseH}:force_original_aspect_ratio=decrease,pad=${baseW}:${baseH}:(ow-iw)/2:(oh-ih)/2:color=#0B0D12,setsar=1[v${idx}]`
          );
          if (p.hasAudio) {
            filterInputs.push(`[${idx}:a]aformat=sample_rates=44100:channel_layouts=stereo[a${idx}]`);
          } else {
            filterInputs.push(
              `anullsrc=channel_layout=stereo:sample_rate=44100,atrim=0:${p.duration.toFixed(2)}[a${idx}]`
            );
          }
        });
        const concatRefs = files.map((_, idx) => `[v${idx}][a${idx}]`).join('');
        filterInputs.push(`${concatRefs}concat=n=${files.length}:v=1:a=1[vout][aout]`);

        await execFileAsync(
          FFMPEG_BIN,
          [
            ...inputArgs,
            '-filter_complex',
            filterInputs.join(';'),
            '-map',
            '[vout]',
            '-map',
            '[aout]',
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-c:a',
            'aac',
            concatPath,
          ],
          {timeout: 180000}
        );
        workingVideoPath = concatPath;
        workingProbe = await probeMedia(workingVideoPath);
      }

      // 3. Real FFmpeg Scene & Silence Detection + Real STT Transcript
      const ai = getGeminiClient();
      const [scenes, silences, transcript] = await Promise.all([
        detectScenes(workingVideoPath),
        detectSilences(workingVideoPath),
        workingProbe.hasAudio ? extractTranscript(workingVideoPath, ai) : Promise.resolve(''),
      ]);

      // 4. Ask Real AI (Gemini 4 Hydrogen or Render fallback) to translate command + style + probe into structured Edit Plan
      const planningPrompt = `You are LEGEND AI Video Editor Engine. Translate the user's editing request and real video telemetry into a structured JSON edit plan.
Video Duration: ${workingProbe.duration.toFixed(2)}s
Original Resolution: ${workingProbe.width}x${workingProbe.height}
Detected Scene Timestamps (s): ${scenes.length > 0 ? scenes.join(', ') : 'none'}
Detected Silent Intervals (s): ${silences.length > 0 ? JSON.stringify(silences) : 'none'}
Audio Transcript: ${transcript || 'No spoken dialogue detected'}
Selected Style: ${style}
Preferred Language: ${language}
User Editing Instruction: "${instruction}"

Rules:
- Respect exact numeric instructions: e.g. "Remove the first 5 seconds" => trimStartSec = 5. "Make this video 30 seconds long" => trimEndSec = min(trimStartSec + 30, duration).
- For TikTok / Instagram Reels style or "Create a TikTok video": targetAspectRatio = "9:16".
- For Cinematic style or "Make it cinematic": filterPreset = "cinematic", recommendedTransition = "dip-black".
- For "Remove silent sections": removeSilence = true.
- If user asks for Urdu or Roman Urdu subtitles, write subtitles in Urdu script or Roman Urdu accordingly; otherwise match transcript or instruction.
- Keep trimStartSec >= 0 and trimEndSec <= ${workingProbe.duration.toFixed(2)} and trimEndSec > trimStartSec + 0.3.`;

      let plan: {
        summary: string;
        targetAspectRatio: '16:9' | '9:16' | '1:1' | '4:5' | '21:9';
        filterPreset: 'none' | 'cinematic' | 'vivid' | 'noir' | 'warm' | 'cool';
        speed: 0.25 | 0.5 | 1 | 1.5 | 2;
        trimStartSec: number;
        trimEndSec: number;
        removeSilence: boolean;
        enhanceAudio: boolean;
        titleOverlay: string;
        musicMood: string;
        recommendedTransition: 'none' | 'fade' | 'dissolve' | 'dip-black';
        subtitles: Array<{startTime: number; duration: number; text: string}>;
      } | null = null;

      if (ai) {
        const aiRes = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: planningPrompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: {type: Type.STRING},
                targetAspectRatio: {type: Type.STRING},
                filterPreset: {type: Type.STRING},
                speed: {type: Type.NUMBER},
                trimStartSec: {type: Type.NUMBER},
                trimEndSec: {type: Type.NUMBER},
                removeSilence: {type: Type.BOOLEAN},
                enhanceAudio: {type: Type.BOOLEAN},
                titleOverlay: {type: Type.STRING},
                musicMood: {type: Type.STRING},
                recommendedTransition: {type: Type.STRING},
                subtitles: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      startTime: {type: Type.NUMBER},
                      duration: {type: Type.NUMBER},
                      text: {type: Type.STRING},
                    },
                  },
                },
              },
            },
          },
        });
        plan = JSON.parse((aiRes.text || '{}').trim());
      } else {
        // Real Legend AI FastAPI backend fallback if GEMINI_API_KEY is missing
        const r = await fetch('https://legend-ai-studio.onrender.com/chat', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            message: `${planningPrompt}\n\nRespond ONLY with valid raw JSON matching those exact keys.`,
            model: 'qwen/qwen3.8-27b',
          }),
        });
        const j = (await r.json().catch(() => ({}))) as {reply?: string; error?: string};
        if (!r.ok || j.error || !j.reply) {
          throw new Error(j.error || 'AI planning backend unavailable.');
        }
        const jsonMatch = j.reply.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('AI planner returned invalid format.');
        plan = JSON.parse(jsonMatch[0]);
      }

      if (!plan) {
        throw new Error('Could not generate AI video editing plan.');
      }

      // Sanitize and clamp AI plan values safely
      const allowedRatios = new Set(['16:9', '9:16', '1:1', '4:5', '21:9']);
      const allowedFilters = new Set(['none', 'cinematic', 'vivid', 'noir', 'warm', 'cool']);
      const allowedTransitions = new Set(['none', 'fade', 'dissolve', 'dip-black']);
      const allowedSpeeds = [0.25, 0.5, 1, 1.5, 2] as const;

      const safeAspect = allowedRatios.has(plan.targetAspectRatio)
        ? plan.targetAspectRatio
        : style === 'TikTok' || style === 'Instagram Reels'
          ? '9:16'
          : '16:9';
      const safeFilter = allowedFilters.has(plan.filterPreset) ? plan.filterPreset : 'none';
      const safeTrans = allowedTransitions.has(plan.recommendedTransition)
        ? plan.recommendedTransition
        : 'fade';
      const safeSpeed =
        allowedSpeeds.find((s) => Math.abs(s - Number(plan.speed || 1)) < 0.15) || 1;

      const rawStart = Math.max(0, Number(plan.trimStartSec || 0));
      const trimStartSec = rawStart >= workingProbe.duration - 0.4 ? 0 : rawStart;
      let trimEndSec = Number(plan.trimEndSec || workingProbe.duration);
      if (!Number.isFinite(trimEndSec) || trimEndSec <= trimStartSec + 0.3) {
        trimEndSec = workingProbe.duration;
      }
      trimEndSec = Math.min(workingProbe.duration, trimEndSec);

      const safePlan = {
        summary: String(plan.summary || `Edited in ${style} style.`).slice(0, 600),
        targetAspectRatio: safeAspect,
        filterPreset: safeFilter,
        speed: safeSpeed,
        trimStartSec: Math.round(trimStartSec * 100) / 100,
        trimEndSec: Math.round(trimEndSec * 100) / 100,
        removeSilence: Boolean(plan.removeSilence),
        enhanceAudio: Boolean(plan.enhanceAudio),
        titleOverlay: String(plan.titleOverlay || '').slice(0, 80),
        musicMood: String(plan.musicMood || 'Modern Studio Beat').slice(0, 80),
        recommendedTransition: safeTrans,
        subtitles: Array.isArray(plan.subtitles)
          ? plan.subtitles
              .filter((s) => s && typeof s.text === 'string' && s.text.trim())
              .slice(0, 20)
              .map((s) => ({
                startTime: Math.max(0, Number(s.startTime || 0)),
                duration: Math.max(0.8, Math.min(10, Number(s.duration || 2.5))),
                text: String(s.text).trim().slice(0, 120),
              }))
          : [],
      };

      // 5. Build real FFmpeg filtergraph & render final MP4
      const {width: outW, height: outH} = getTargetDimensions(safePlan.targetAspectRatio);
      const token = crypto.randomUUID();
      const outputMp4 = safeResolveWithin(OUTPUT_ROOT, `${token}.mp4`);

      // Compute keep-segments if removeSilence is active
      let keepSegments: Array<{start: number; end: number}> = [
        {start: safePlan.trimStartSec, end: safePlan.trimEndSec},
      ];
      if (safePlan.removeSilence && silences.length > 0) {
        const computed: Array<{start: number; end: number}> = [];
        let cursor = safePlan.trimStartSec;
        for (const sil of silences) {
          if (sil.end <= safePlan.trimStartSec || sil.start >= safePlan.trimEndSec) continue;
          const segEnd = Math.min(sil.start, safePlan.trimEndSec);
          if (segEnd - cursor >= 0.35) {
            computed.push({start: cursor, end: segEnd});
          }
          cursor = Math.max(cursor, sil.end);
        }
        if (safePlan.trimEndSec - cursor >= 0.35) {
          computed.push({start: cursor, end: safePlan.trimEndSec});
        }
        if (computed.length > 0) keepSegments = computed;
      }

      const colorExpr = getFfmpegColorFilter(safePlan.filterPreset);
      const vFilters: string[] = [
        `scale=${outW}:${outH}:force_original_aspect_ratio=decrease`,
        `pad=${outW}:${outH}:(ow-iw)/2:(oh-ih)/2:color=#0B0D12`,
        'setsar=1',
      ];
      if (colorExpr) vFilters.push(colorExpr);
      if (safePlan.speed !== 1) vFilters.push(`setpts=PTS/${safePlan.speed}`);
      if (safePlan.recommendedTransition === 'fade' || safePlan.recommendedTransition === 'dip-black') {
        vFilters.push('fade=t=in:st=0:d=0.4');
      }

      const aFilters: string[] = [];
      if (safePlan.enhanceAudio) aFilters.push('highpass=f=80', 'loudnorm');
      if (safePlan.speed !== 1) {
        if (safePlan.speed === 0.25) aFilters.push('atempo=0.5,atempo=0.5');
        else aFilters.push(`atempo=${safePlan.speed}`);
      }

      if (keepSegments.length === 1) {
        const seg = keepSegments[0];
        const args = [
          '-y',
          '-ss',
          seg.start.toFixed(2),
          '-to',
          seg.end.toFixed(2),
          '-i',
          workingVideoPath,
          '-vf',
          vFilters.join(','),
        ];
        if (workingProbe.hasAudio && aFilters.length > 0) {
          args.push('-af', aFilters.join(','));
        }
        args.push(
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '23',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-movflags',
          '+faststart',
          outputMp4
        );
        await execFileAsync(FFMPEG_BIN, args, {timeout: 180000});
      } else {
        // Multi-segment non-silent concat via filter_complex
        const fcParts: string[] = [];
        keepSegments.forEach((seg, idx) => {
          fcParts.push(
            `[0:v]trim=start=${seg.start.toFixed(2)}:end=${seg.end.toFixed(2)},setpts=PTS-STARTPTS[sv${idx}]`
          );
          if (workingProbe.hasAudio) {
            fcParts.push(
              `[0:a]atrim=start=${seg.start.toFixed(2)}:end=${seg.end.toFixed(2)},asetpts=PTS-STARTPTS[sa${idx}]`
            );
          } else {
            fcParts.push(
              `anullsrc=channel_layout=stereo:sample_rate=44100,atrim=0:${(seg.end - seg.start).toFixed(2)}[sa${idx}]`
            );
          }
        });
        const refs = keepSegments.map((_, idx) => `[sv${idx}][sa${idx}]`).join('');
        fcParts.push(`${refs}concat=n=${keepSegments.length}:v=1:a=1[cv][ca]`);
        fcParts.push(`[cv]${vFilters.join(',')}[vfinal]`);
        if (aFilters.length > 0) {
          fcParts.push(`[ca]${aFilters.join(',')}[afinal]`);
        } else {
          fcParts.push('[ca]acopy[afinal]');
        }

        await execFileAsync(
          FFMPEG_BIN,
          [
            '-y',
            '-i',
            workingVideoPath,
            '-filter_complex',
            fcParts.join(';'),
            '-map',
            '[vfinal]',
            '-map',
            '[afinal]',
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '23',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-movflags',
            '+faststart',
            outputMp4,
          ],
          {timeout: 180000}
        );
      }

      const finalProbe = await probeMedia(outputMp4);

      res.json({
        downloadUrl: `/api/video/download/${token}`,
        fileName: `LegendAI_${style.replace(/\s+/g, '_')}_${Date.now()}.mp4`,
        durationSec: Math.round(finalProbe.duration * 100) / 100,
        width: finalProbe.width,
        height: finalProbe.height,
        scenes,
        silences,
        transcript,
        plan: safePlan,
        totalInputDuration: Math.round(totalDuration * 100) / 100,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backend video processing failed.';
      res.status(500).json({error: msg});
    } finally {
      removeFilesQuietly(workFilesToClean);
    }
  });

  // Real FFmpeg Video Scene Detection + Keyframe Stills
  app.post('/api/video/scene-detect', upload.single('video'), async (req, res) => {
    const rl = checkRateLimit(req);
    if (!rl.allowed) {
      res.status(429).json({error: 'Hourly limit reached.'});
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({error: 'Please upload a video file.'});
      return;
    }

    const toClean = [file.path];
    try {
      const probe = await probeMedia(file.path);
      const sceneTimes = await detectScenes(file.path);
      const sampleTimes =
        sceneTimes.length > 0
          ? sceneTimes.slice(0, 6)
          : [0.1, probe.duration * 0.25, probe.duration * 0.5, probe.duration * 0.75]
              .map((t) => Math.max(0, Math.min(probe.duration - 0.1, Math.round(t * 100) / 100)));

      const scenesWithThumbs: Array<{timestamp: number; thumbnailDataUrl: string}> = [];
      for (const ts of sampleTimes) {
        const frameOut = safeResolveWithin(UPLOAD_ROOT, `${crypto.randomUUID()}.jpg`);
        toClean.push(frameOut);
        await execFileAsync(
          FFMPEG_BIN,
          ['-y', '-ss', ts.toFixed(2), '-i', file.path, '-frames:v', '1', '-vf', 'scale=480:-1', '-q:v', '4', frameOut],
          {timeout: 20000}
        ).catch(() => {});
        if (fs.existsSync(frameOut)) {
          const b64 = fs.readFileSync(frameOut).toString('base64');
          scenesWithThumbs.push({timestamp: ts, thumbnailDataUrl: `data:image/jpeg;base64,${b64}`});
        }
      }

      res.json({
        duration: probe.duration,
        width: probe.width,
        height: probe.height,
        fps: probe.fps,
        scenes: scenesWithThumbs,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Scene detection failed.'});
    } finally {
      removeFilesQuietly(toClean);
    }
  });

  // Real Speech-to-Text via FFmpeg audio extraction + gemini-3.5-transcribe
  app.post('/api/video/transcribe', upload.single('media'), async (req, res) => {
    const rl = checkRateLimit(req);
    if (!rl.allowed) {
      res.status(429).json({error: 'Hourly limit reached.'});
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({error: 'GEMINI_API_KEY is not configured on the server.'});
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({error: 'Please upload a video or audio file.'});
      return;
    }

    const tempMp3 = safeResolveWithin(UPLOAD_ROOT, `${crypto.randomUUID()}_stt.mp3`);
    try {
      await execFileAsync(
        FFMPEG_BIN,
        ['-y', '-i', file.path, '-t', '120', '-vn', '-ac', '1', '-ar', '16000', '-b:a', '48k', tempMp3],
        {timeout: 60000}
      );
      const audioBytes = fs.readFileSync(tempMp3);
      if (audioBytes.length < 400) {
        res.status(400).json({error: 'No audible audio stream found in the uploaded file.'});
        return;
      }

      const language = String(req.body?.language || 'auto');
      const langNote =
        language === 'ur'
          ? 'Transcribe or translate subtitles into Urdu script (اردو).'
          : language === 'roman-ur'
            ? 'Provide speech transcription/subtitles in natural Roman Urdu.'
            : 'Transcribe in the spoken language accurately.';

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {inlineData: {mimeType: 'audio/mp3', data: audioBytes.toString('base64')}},
            {text: `${langNote} Break output into clean short subtitle lines, one cue per line.`},
          ],
        },
      });
      const transcript = (response.text || '').trim();
      const lines = transcript
        .split('\n')
        .map((l) => l.replace(/^\[[0-9:]+\]\s*/, '').trim())
        .filter((l) => l.length > 0);
      const segments = lines.slice(0, 30).map((text, idx) => ({
        startTime: Math.round(idx * 2.8 * 10) / 10,
        duration: 2.6,
        text,
      }));
      res.json({transcript, segments, model: 'gemini-3.5-transcribe'});
    } catch (err) {
      const parsed = parseApiError(err);
      res.status(parsed.status).json({error: parsed.message});
    } finally {
      removeFilesQuietly([file.path, tempMp3]);
    }
  });

  // Real FFmpeg Audio Noise Removal & Loudness Enhancement
  app.post('/api/video/audio-enhance', upload.single('media'), async (req, res) => {
    const rl = checkRateLimit(req);
    if (!rl.allowed) {
      res.status(429).json({error: 'Hourly limit reached.'});
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({error: 'Please upload an audio or video file.'});
      return;
    }

    try {
      const probe = await probeMedia(file.path);
      if (!probe.hasAudio) {
        res.status(400).json({error: 'This file does not contain an audio track to enhance.'});
        return;
      }
      const token = crypto.randomUUID();
      const isVideo = probe.hasVideo;
      const outExt = isVideo ? '.mp4' : '.wav';
      const outPath = safeResolveWithin(OUTPUT_ROOT, `${token}${outExt}`);

      const args = isVideo
        ? [
            '-y',
            '-i',
            file.path,
            '-c:v',
            'copy',
            '-af',
            'highpass=f=80,afftdn=nf=-25,loudnorm',
            '-c:a',
            'aac',
            '-movflags',
            '+faststart',
            outPath,
          ]
        : [
            '-y',
            '-i',
            file.path,
            '-vn',
            '-af',
            'highpass=f=80,afftdn=nf=-25,loudnorm',
            outPath,
          ];

      await execFileAsync(FFMPEG_BIN, args, {timeout: 120000});

      res.json({
        downloadUrl: `/api/video/download/${token}${isVideo ? '' : '?ext=wav'}`,
        fileName: `Enhanced_${Date.now()}${outExt}`,
        isVideo,
      });
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Audio enhancement failed.'});
    } finally {
      removeFilesQuietly([file.path]);
    }
  });

  // Secure download route for rendered server MP4 / WAV files
  app.get('/api/video/download/:token', (req, res) => {
    const token = String(req.params.token || '');
    if (!/^[a-f0-9-]{36}$/.test(token)) {
      res.status(400).json({error: 'Invalid download token.'});
      return;
    }
    const ext = req.query.ext === 'wav' ? '.wav' : '.mp4';
    try {
      const target = safeResolveWithin(OUTPUT_ROOT, `${token}${ext}`);
      if (!fs.existsSync(target)) {
        res.status(404).json({error: 'Processed file expired or not found.'});
        return;
      }
      res.setHeader('Content-Type', ext === '.wav' ? 'audio/wav' : 'video/mp4');
      res.setHeader('Content-Disposition', `attachment; filename="legend_studio_${token.slice(0, 8)}${ext}"`);
      res.sendFile(target);
    } catch {
      res.status(400).json({error: 'Invalid path.'});
    }
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LEGEND AI STUDIO server listening on http://0.0.0.0:${PORT}`);
  });
}

createAppServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
