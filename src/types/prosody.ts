import type React from 'react';

export type StageView = 'setup' | 'studio' | 'prompter';
export type ActiveTool = 'intonation' | 'connected' | 'persuasion';
export type AnalysisMode = 'fast' | 'deep';
export type VideoDockMode = 'docked' | 'floating' | 'minimized';
export type PipSize = 'sm' | 'md' | 'lg';
export type PrompterWidth = 'narrow' | 'standard' | 'wide';

export type AiTextProvider = 'auto' | 'groq' | 'gemini';
export type SttProvider = 'auto' | 'groq' | 'gemini';
export type VideoImportProvider = 'auto' | 'apify' | 'groq' | 'gemini';
export type AnyProviderOption = 'auto' | 'groq' | 'gemini' | 'apify';

export type PracticeScriptMode = 'casual' | 'business';
export type PracticeScriptFocus = 'balanced' | 'connected' | 'intonation' | 'stress';
export type PracticeScriptLength = 'short' | 'medium' | 'long';

export interface PracticeScriptRequestOptions {
  mode: PracticeScriptMode;
  focus: PracticeScriptFocus;
  length: PracticeScriptLength;
  topic?: string;
}

export interface GeneratedScriptBrief {
  title: string;
  scenario: string;
  coachingTip: string;
  mode: PracticeScriptMode;
  focus: PracticeScriptFocus;
  length: PracticeScriptLength;
  topic?: string;
  modelUsed?: string;
}

export interface ProviderHealth {
  groqConfigured: boolean;
  geminiConfigured: boolean;
  apifyConfigured: boolean;
}

export interface ProviderPreferences {
  video: VideoImportProvider;
  drill: AiTextProvider;
  polish: AiTextProvider;
  dictation: SttProvider;
  delivery: SttProvider;
}

export type PaintBrush =
  | { kind: 'cycle' }
  | { kind: 'eraser' }
  | { kind: 'wordIntonation'; value: 1 | 2 | 3 }
  | { kind: 'spaceIntonation'; value: 1 | 2 | 3 | 4 | 5 | 6 }
  | { kind: 'wordPacing'; value: 1 | 2 | 3 | 4 };

export interface WordObj {
  text: string;
  index: number;
  isLastInChunk?: boolean;
  phoneme?: string;
  start?: number;
  end?: number;
}

export interface ParsedChunk {
  type: 'text' | 'empty_line' | 'label';
  words?: WordObj[];
  text?: string;
  time?: number;
}

export interface TranscriptSegment {
  time: number;
  text: string;
}

export interface ActiveVideoData {
  id: string;
  videoId: string;
  transcript: TranscriptSegment[];
  title: string;
  speaker: string;
  audioUrl?: string;
  videoUrl?: string;
  originalChunks?: ParsedChunk[];
  originalText?: string;
  isFastMode?: boolean;
}

export interface CorrectionItem {
  original: string;
  replacement: string;
  reason?: string;
}

export interface MarkupSnapshot {
  wordIntonations: number[];
  wordPacings: number[];
  spaceIntonations: number[];
  spacePacings: number[];
  inputText?: string;
  parsedChunks?: ParsedChunk[];
  totalWords?: number;
  activeTedTalk?: ActiveVideoData | null;
}

export type ScriptSourceType = 'manual' | 'youtube' | 'ted' | 'drill';

export interface SavedScriptProject {
  id: string;
  title: string;
  sourceType: ScriptSourceType;
  text: string;
  wordIntonations: number[];
  wordPacings: number[];
  spaceIntonations: number[];
  spacePacings: number[];
  customVideoId: string;
  activeTedTalk: ActiveVideoData | null;
  chunkStart: number | null;
  totalVideoDuration: number;
  updatedAt: number;
}

export interface DiffToken {
  word: string;
  status: 'match' | 'missed' | 'extra';
  isFiller?: boolean;
}

export interface DetectedPause {
  afterWord: string;
  nextWord: string;
  durationSec: number;
  kind: 'short' | 'long';
}

export interface TakeAnalysisResult {
  transcript: string;
  accuracyPct: number;
  spokenWpm: number;
  durationSec: number;
  matchedCount: number;
  totalRefWords: number;
  missedCount: number;
  extraCount: number;
  fillerCounts: Record<string, number>;
  totalFillers: number;
  detectedPauses: DetectedPause[];
  diffTokens: DiffToken[];
  modelUsed?: string;
}

export interface PracticeTake {
  id: string;
  label: string;
  url: string;
  blob: Blob;
  durationSec: number;
  createdAt: number;
  analysis?: TakeAnalysisResult;
}

export interface ModalConfig {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: (() => void) | null;
  isAlert: boolean;
  confirmText: string;
  confirmStyle: 'destructive' | 'primary';
}

export interface ManualTranscriptConfig {
  isOpen: boolean;
  videoId: string;
  text: string;
}

export interface VideoPlayerHandle {
  getCurrentTime: () => number | Promise<number>;
  seekTo: (time: number, allowSeekAhead?: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  getPlayerState: () => number;
  setPlaybackRate?: (rate: number) => void;
}

export type WordStyleRenderer = (index: number) => React.CSSProperties;

export interface PracticeTelemetryBridge {
  subscribe: (cb: (level: number, elapsedSec: number) => void) => () => void;
}
