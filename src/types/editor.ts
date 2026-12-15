export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5' | '21:9';

export type ExportResolution = '720p' | '1080p' | '1440p' | '4k';
export type ExportFps = 24 | 30 | 60;

export type MediaType = 'video' | 'audio' | 'image';

export interface MediaItem {
  id: string;
  name: string;
  type: MediaType;
  mimeType: string;
  size: number;
  duration: number;
  width: number;
  height: number;
  thumbnailUrl: string;
  waveform?: number[];
  createdAt: number;
  isBuiltIn?: boolean;
}

export type TrackType = 'video' | 'overlay' | 'audio' | 'text' | 'subtitle';

export interface Track {
  id: string;
  name: string;
  type: TrackType;
  locked: boolean;
  muted: boolean;
  visible: boolean;
  height: number;
}

export type TransitionType =
  | 'none'
  | 'fade'
  | 'dissolve'
  | 'dip-black'
  | 'slide-left'
  | 'slide-right';

export type TextAnimation = 'none' | 'fade' | 'pop' | 'slide-up' | 'typewriter';
export type SubtitleStyle = 'clean' | 'cinema' | 'boxed' | 'contrast';
export type FilterPreset = 'none' | 'cinematic' | 'vivid' | 'noir' | 'warm' | 'cool';
export type PlaybackSpeed = 0.25 | 0.5 | 1 | 1.2 | 1.5 | 2 | 4;

export interface Clip {
  id: string;
  trackId: string;
  type: 'video' | 'image' | 'audio' | 'text' | 'subtitle';
  mediaId?: string;
  name: string;
  startTime: number;
  duration: number;
  sourceStart: number;
  sourceDuration: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  cropTop: number;
  cropRight: number;
  cropBottom: number;
  cropLeft: number;
  brightness: number;
  contrast: number;
  saturation: number;
  opacity: number;
  filterPreset: FilterPreset;
  speed: PlaybackSpeed;
  reversed: boolean;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  transitionIn: TransitionType;
  transitionInDuration: number;
  transitionOut: TransitionType;
  transitionOutDuration: number;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  textColor?: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  textAlign?: 'left' | 'center' | 'right';
  bold?: boolean;
  italic?: boolean;
  textAnimation?: TextAnimation;
  subtitleStyle?: SubtitleStyle;
}

export interface Project {
  id: string;
  name: string;
  projectType?: 'Manual Video' | 'AI Auto Edit' | 'Video Trim';
  aspectRatio: AspectRatio;
  fps: ExportFps;
  resolution: ExportResolution;
  tracks: Track[];
  clips: Clip[];
  media: MediaItem[];
  createdAt: number;
  updatedAt: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  projectType?: 'Manual Video' | 'AI Auto Edit' | 'Video Trim';
  aspectRatio: AspectRatio;
  clipCount: number;
  mediaCount: number;
  duration: number;
  createdAt: number;
  updatedAt: number;
  syncedToCloud?: boolean;
}

export interface EditorPreferences {
  autosaveEnabled: boolean;
  autosaveIntervalSec: number;
  snapToGrid: boolean;
  defaultTransitionDuration: number;
  previewQuality: 'auto' | '720p' | '480p';
  userName: string;
  userRole: string;
}

export type PlatformSection =
  | 'dashboard'
  | 'ai-chat'
  | 'ai-image-gen'
  | 'ai-image-understand'
  | 'ai-auto-edit'
  | 'editor'
  | 'ai-video-gen'
  | 'ai-tools'
  | 'projects'
  | 'media-library'
  | 'templates'
  | 'chat-history'
  | 'history'
  | 'status'
  | 'settings'
  | 'help';

export type EditorToolTab =
  | 'media'
  | 'templates'
  | 'effects'
  | 'transitions'
  | 'text'
  | 'stickers'
  | 'audio'
  | 'captions'
  | 'export';

export type AppSection = PlatformSection;

export type RightPanelMode = 'inspector' | 'ai-assistant';

export type ChatLanguage = 'auto' | 'en' | 'ur' | 'roman-ur';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  language?: ChatLanguage;
  timestamp: number;
  attachmentName?: string;
  attachmentType?: 'image' | 'video' | 'file';
  attachmentSize?: number;
  attachmentPreviewUrl?: string;
  videoResultUrl?: string;
  videoResultName?: string;
  error?: string;
  suggestedAction?: {
    label: string;
    type:
      | 'set-aspect-ratio'
      | 'split-at-playhead'
      | 'add-text'
      | 'add-subtitles'
      | 'set-speed'
      | 'apply-filter'
      | 'open-auto-editor'
      | 'attach-video-for-edit';
    payload: Record<string, unknown>;
  };
}

export interface ChatThread {
  id: string;
  title: string;
  language: ChatLanguage;
  model: string;
  messageCount: number;
  lastMessagePreview: string;
  starred?: boolean;
  messages: AiChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export type AiEditStyle =
  | 'Professional'
  | 'Cinematic'
  | 'Gaming'
  | 'Vlog'
  | 'YouTube'
  | 'TikTok'
  | 'Instagram Reels'
  | 'Documentary'
  | 'Social Media'
  | 'Custom';

export interface AiAutoEditPlan {
  summary: string;
  targetAspectRatio: AspectRatio;
  filterPreset: FilterPreset;
  speed: 0.25 | 0.5 | 1 | 1.2 | 1.5 | 2;
  trimStartSec: number;
  trimEndSec: number;
  removeSilence: boolean;
  enhanceAudio: boolean;
  titleOverlay: string;
  musicMood: string;
  recommendedTransition: 'none' | 'fade' | 'dissolve' | 'dip-black';
  subtitles: Array<{startTime: number; duration: number; text: string}>;
}

export interface AiAutoEditResult {
  downloadUrl: string;
  fileName: string;
  durationSec: number;
  width: number;
  height: number;
  scenes: number[];
  silences: Array<{start: number; end: number}>;
  transcript: string;
  plan: AiAutoEditPlan;
}

export interface SavedImageItem {
  id: string;
  title: string;
  prompt: string;
  kind: 'analysis' | 'generated' | 'enhanced';
  analysisText: string;
  imageDataUrl?: string;
  createdAt: number;
}

export interface ActivityItem {
  id: string;
  section: string;
  title: string;
  summary: string;
  createdAt: number;
}

export interface UserAccountProfile {
  uid: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  language: ChatLanguage;
  plan: 'free';
  dailyAiRequests: number;
  lastQuotaDate: string;
}
