import React from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  Coffee,
  FileText,
  Link2,
  Mic,
  RefreshCw,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ActiveVideoData,
  AiTextProvider,
  AnalysisMode,
  CorrectionItem,
  ProviderHealth,
  ProviderPreferences,
  SttProvider,
  VideoImportProvider,
} from '../types/prosody';
import { computeScriptMetrics, ENABLE_DEEP_AI } from '../utils/prosodyEngine';
import { ProviderSelector } from './ProviderSelector';

interface SetupViewProps {
  inputText: string;
  onChangeInputText: (next: string) => void;
  previousInputText: string | null;
  onUndoInputAiEdit: () => void;
  customVideoId: string;
  onChangeCustomVideoId: (val: string) => void;
  onLoadVideo: () => void;
  onOpenManualTranscript: () => void;
  activeTedTalk: ActiveVideoData | null;
  onDetachVideo: () => void;
  analysisMode: AnalysisMode;
  onChangeAnalysisMode: (mode: AnalysisMode) => void;
  isAnalyzing: boolean;
  audioDevices: MediaDeviceInfo[];
  selectedAudioDevice: string;
  onSelectAudioDevice: (id: string) => void;
  onLoadAudioDevices: () => void;
  onRefreshMicDevices: () => void;
  isDictating: boolean;
  isTranscribingAudio: boolean;
  interimTranscript: string;
  audioVolumeLevel: number;
  onToggleDictation: () => void;
  isCheckingScript: boolean;
  onCheckScript: () => void;
  isFormattingScript: boolean;
  onFormatScript: () => void;
  isGeneratingScript: boolean;
  onGenerateConnectedSpeech: (mode: 'casual' | 'business') => void;
  generatedScenarioToast: { scenario: string; isProfessional: boolean } | null;
  onDismissScenarioToast: () => void;
  pendingCorrections: CorrectionItem[];
  showCorrectionsBanner: boolean;
  onCloseCorrectionsBanner: () => void;
  onAcceptCorrection: (corr: CorrectionItem, index: number) => void;
  onIgnoreCorrection: (index: number) => void;
  onAcceptAllCorrections: () => void;
  onDismissAllCorrections: () => void;
  onClearWorkspace: () => void;
  onStartStudio: () => void;
  providerHealth: ProviderHealth | null;
  providerPrefs: ProviderPreferences;
  onChangeProviderPref: <K extends keyof ProviderPreferences>(
    key: K,
    value: ProviderPreferences[K]
  ) => void;
  polishModelUsed: string | null;
  onSplitIntoShortChunks: () => void;
}

export const SetupView: React.FC<SetupViewProps> = ({
  inputText,
  onChangeInputText,
  previousInputText,
  onUndoInputAiEdit,
  customVideoId,
  onChangeCustomVideoId,
  onLoadVideo,
  onOpenManualTranscript,
  activeTedTalk,
  onDetachVideo,
  analysisMode,
  onChangeAnalysisMode,
  isAnalyzing,
  audioDevices,
  selectedAudioDevice,
  onSelectAudioDevice,
  onLoadAudioDevices,
  onRefreshMicDevices,
  isDictating,
  isTranscribingAudio,
  interimTranscript,
  audioVolumeLevel,
  onToggleDictation,
  isCheckingScript,
  onCheckScript,
  isFormattingScript,
  onFormatScript,
  isGeneratingScript,
  onGenerateConnectedSpeech,
  generatedScenarioToast,
  onDismissScenarioToast,
  pendingCorrections,
  showCorrectionsBanner,
  onCloseCorrectionsBanner,
  onAcceptCorrection,
  onIgnoreCorrection,
  onAcceptAllCorrections,
  onDismissAllCorrections,
  onClearWorkspace,
  onStartStudio,
  providerHealth,
  providerPrefs,
  onChangeProviderPref,
  polishModelUsed,
  onSplitIntoShortChunks,
}) => {
  const metrics = computeScriptMetrics(inputText);

  const videoProviderHint: Record<VideoImportProvider, string> = {
    auto: 'Fast captions → Apify → yt-dlp fallback (TED uses Apify)',
    apify: 'Apify cloud actors for YouTube & TED Talks',
    groq: 'Groq Whisper audio sync + phonetic alignment',
    gemini: 'Gemini 3.x Flash-Lite / 3.8 YouTube multimodal transcription',
  };

  return (
    <div className="no-print max-w-6xl xl:max-w-[1760px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-5 sm:py-7 xl:py-9">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 xl:gap-8 2xl:gap-10 xl:items-start">
      {/* Source Intake Cards (Top strip on mobile/tablet, Sticky left rail on desktop) */}
      <div className="xl:col-span-4 xl:sticky xl:top-24 grid grid-cols-1 lg:grid-cols-12 xl:grid-cols-1 gap-3.5 xl:gap-5">
        {/* Card 1: YouTube / TED Import */}
        <div className="lg:col-span-5 xl:col-span-1 bg-white dark:bg-[#141418] border border-gray-200 dark:border-white/10 rounded-2xl p-4 xl:p-5 shadow-sm flex flex-col justify-between gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Video className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-gray-100">
                  Import YouTube or TED Talk
                </h2>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {videoProviderHint[providerPrefs.video]}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <ProviderSelector<VideoImportProvider>
                options={['auto', 'apify', 'groq', 'gemini']}
                value={providerPrefs.video}
                onChange={(val) => onChangeProviderPref('video', val)}
                health={providerHealth}
                disabled={isAnalyzing}
              />

              {ENABLE_DEEP_AI && (
                <div className="flex items-center bg-gray-100 dark:bg-[#0b0b0e] p-0.5 rounded-lg border border-gray-200 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => onChangeAnalysisMode('fast')}
                    disabled={isAnalyzing}
                    className={`text-[10px] px-2 py-1 rounded-md font-bold transition-all cursor-pointer ${
                      analysisMode === 'fast'
                        ? 'bg-white dark:bg-[#27272a] text-gray-900 dark:text-white shadow-xs'
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    Fast
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeAnalysisMode('deep')}
                    disabled={isAnalyzing}
                    className={`text-[10px] px-2 py-1 rounded-md font-bold transition-all cursor-pointer ${
                      analysisMode === 'deep'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    Deep AI
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={customVideoId}
              onChange={(e) => onChangeCustomVideoId(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customVideoId.trim() && !isAnalyzing) {
                  onLoadVideo();
                }
              }}
              placeholder="Paste YouTube URL, ID, or TED Talk URL..."
              disabled={isAnalyzing}
              className="flex-1 min-w-0 text-xs text-gray-900 dark:text-gray-100 bg-gray-50 dark:bg-[#0b0b0e] px-3 py-2 rounded-xl border border-gray-200 dark:border-white/10 outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50"
            />
            <button
              type="button"
              onClick={onLoadVideo}
              disabled={!customVideoId.trim() || isAnalyzing}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 disabled:bg-gray-200 dark:disabled:bg-white/5 text-white disabled:text-gray-400 transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              {isAnalyzing ? 'Loading...' : 'Load Video'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={onOpenManualTranscript}
              className="text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            >
              <FileText className="w-3 h-3" />
              Paste timestamped transcript manually
            </button>

            {activeTedTalk && (
              <div className="flex items-center gap-1.5 bg-amber-500/15 text-amber-700 dark:text-[#ffb800] px-2 py-0.5 rounded-md font-semibold border border-amber-500/30">
                <span className="truncate max-w-[120px]">{activeTedTalk.title || 'Linked Video'}</span>
                <button
                  type="button"
                  onClick={onDetachVideo}
                  title="Detach linked video"
                  className="hover:text-red-500 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Connected Speech Scenario Generator */}
        <div className="lg:col-span-4 xl:col-span-1 bg-white dark:bg-[#141418] border border-gray-200 dark:border-white/10 rounded-2xl p-4 xl:p-5 shadow-sm flex flex-col justify-between gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Link2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-gray-100">
                  Generate Practice Script
                </h2>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Rich in CV, /w/, and /j/ drills
                </p>
              </div>
            </div>

            <ProviderSelector<AiTextProvider>
              options={['auto', 'groq', 'gemini']}
              value={providerPrefs.drill}
              onChange={(val) => onChangeProviderPref('drill', val)}
              health={providerHealth}
              disabled={isGeneratingScript}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onGenerateConnectedSpeech('casual')}
              disabled={isGeneratingScript || isDictating || isTranscribingAudio}
              className="px-3 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-[0.98]"
            >
              <Coffee className="w-3.5 h-3.5" />
              {isGeneratingScript ? 'Generating...' : 'Casual Drill'}
            </button>
            <button
              type="button"
              onClick={() => onGenerateConnectedSpeech('business')}
              disabled={isGeneratingScript || isDictating || isTranscribingAudio}
              className="px-3 py-2.5 rounded-xl text-xs font-bold bg-purple-50 hover:bg-purple-100 dark:bg-purple-500/15 dark:hover:bg-purple-500/25 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-500/30 disabled:opacity-50 flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98]"
            >
              <Briefcase className="w-3.5 h-3.5" />
              {isGeneratingScript ? 'Generating...' : 'Business Drill'}
            </button>
          </div>

          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            Opens straight into Connected Speech mode with fresh client scenarios.
          </p>
        </div>

        {/* Card 3: Voice Dictation */}
        <div className="lg:col-span-3 xl:col-span-1 bg-white dark:bg-[#141418] border border-gray-200 dark:border-white/10 rounded-2xl p-4 xl:p-5 shadow-sm flex flex-col justify-between gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-gray-100">
                  Dictate Script
                </h2>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Live + AI STT fallback
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <ProviderSelector<SttProvider>
                options={['auto', 'groq', 'gemini']}
                value={providerPrefs.dictation}
                onChange={(val) => onChangeProviderPref('dictation', val)}
                health={providerHealth}
                disabled={isDictating || isTranscribingAudio}
              />
              <button
                type="button"
                onClick={onRefreshMicDevices}
                title="Refresh microphone list"
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-800 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <select
            value={selectedAudioDevice}
            onChange={(e) => onSelectAudioDevice(e.target.value)}
            onFocus={onLoadAudioDevices}
            className="w-full text-xs text-gray-700 dark:text-gray-200 bg-gray-50 dark:bg-[#0b0b0e] px-2.5 py-2 rounded-xl border border-gray-200 dark:border-white/10 font-medium outline-none cursor-pointer truncate"
          >
            <option value="">Default Microphone</option>
            {audioDevices.map((device, idx) => (
              <option key={device.deviceId || idx} value={device.deviceId}>
                {device.label || `Microphone ${idx + 1}`}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleDictation}
            disabled={isTranscribingAudio}
            className={`w-full px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border cursor-pointer ${
              isTranscribingAudio
                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-300 dark:border-blue-800'
                : isDictating
                  ? 'bg-red-500 hover:bg-red-600 text-white border-red-600 animate-pulse'
                  : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-800 dark:text-gray-100 border-gray-200 dark:border-white/10'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isDictating ? 'bg-white animate-ping' : isTranscribingAudio ? 'bg-blue-500 animate-spin' : 'bg-red-500'
              }`}
            />
            {isTranscribingAudio
              ? 'Transcribing...'
              : isDictating
                ? 'Listening — Stop Dictation'
                : 'Start Dictating'}
          </button>
        </div>
      </div>

      {/* Main Script Editor Card */}
      <div className="xl:col-span-8 bg-white dark:bg-[#141418] border border-gray-200 dark:border-white/10 rounded-2xl shadow-xl overflow-hidden flex flex-col min-h-[520px] xl:min-h-[calc(100vh-10.5rem)]">
        {/* AI Polish & Status Sub-bar */}
        <div className="px-4 sm:px-6 xl:px-8 py-3 xl:py-4 bg-gray-50/80 dark:bg-[#1a1a20] border-b border-gray-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5 xl:gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <ProviderSelector<AiTextProvider>
              options={['auto', 'groq', 'gemini']}
              value={providerPrefs.polish}
              onChange={(val) => onChangeProviderPref('polish', val)}
              health={providerHealth}
              disabled={isFormattingScript || isCheckingScript}
            />

            <button
              type="button"
              onClick={onFormatScript}
              disabled={isFormattingScript || !inputText.trim() || isDictating}
              title="Add natural punctuation and paragraph breaks without changing any words"
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-[#ffb800] border border-amber-500/30 disabled:opacity-40 flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Wand2 className="w-3.5 h-3.5" />
              {isFormattingScript ? 'Formatting...' : 'AI Format Punctuation'}
            </button>

            <button
              type="button"
              onClick={onCheckScript}
              disabled={isCheckingScript || !inputText.trim() || isDictating}
              title="Check for homophones, dictation errors, and missing punctuation"
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-200 dark:disabled:bg-white/5 text-white disabled:text-gray-400 flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer disabled:cursor-not-allowed"
            >
              <Check className="w-3.5 h-3.5" />
              {isCheckingScript ? 'Checking Logic...' : 'AI Logic Check'}
            </button>

            <button
              type="button"
              onClick={onSplitIntoShortChunks}
              disabled={!inputText.trim() || isDictating}
              title="Break long paragraphs into shorter bite-sized chunks for easier replay and looping"
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-200/70 hover:bg-gray-300/80 dark:bg-white/10 dark:hover:bg-white/15 text-gray-800 dark:text-gray-200 disabled:opacity-40 flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Scissors className="w-3.5 h-3.5 text-amber-600 dark:text-[#ffb800]" />
              <span>Split Short Chunks</span>
            </button>

            {polishModelUsed && (
              <span className="px-2 py-0.5 rounded-md bg-gray-200/70 dark:bg-white/10 text-[10px] font-mono text-gray-600 dark:text-gray-300">
                {polishModelUsed}
              </span>
            )}

            {previousInputText !== null && (
              <button
                type="button"
                onClick={onUndoInputAiEdit}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-gray-200/80 hover:bg-gray-300 dark:bg-white/10 dark:hover:bg-white/15 text-gray-800 dark:text-gray-200 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo AI Edit
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 font-mono">
            <span>{metrics.wordCount} words</span>
            <span>·</span>
            <span>~{metrics.formattedDuration} @ 140 wpm</span>
            <span className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">{metrics.paragraphCount} paragraphs</span>
          </div>
        </div>

        {/* Contextual Banners inside Editor */}
        <div className="px-4 sm:px-6 pt-4 space-y-3">
          {generatedScenarioToast && (
            <div className="p-3 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 rounded-xl flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-purple-900 dark:text-purple-200 font-medium">
                <Sparkles className="w-4 h-4 text-purple-500 shrink-0" />
                <span>
                  <strong>
                    Connected Speech Scenario ({generatedScenarioToast.isProfessional ? 'Professional' : 'Casual'}):
                  </strong>{' '}
                  &ldquo;{generatedScenarioToast.scenario}&rdquo;
                </span>
              </div>
              <button
                type="button"
                onClick={onDismissScenarioToast}
                className="text-purple-400 hover:text-purple-700 dark:hover:text-purple-200 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isDictating && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping shrink-0" />
                <span className="text-xs font-semibold text-red-700 dark:text-red-300 truncate">
                  {interimTranscript || 'Listening... speak clearly into your microphone'}
                </span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="w-16 h-2 bg-gray-200 dark:bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-75"
                    style={{ width: `${Math.max(8, audioVolumeLevel)}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={onToggleDictation}
                  className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg text-[11px] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {showCorrectionsBanner && (
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/50 rounded-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-bold text-xs sm:text-sm">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  {pendingCorrections.length > 0
                    ? `AI Logic Check: ${pendingCorrections.length} suggested correction${
                        pendingCorrections.length > 1 ? 's' : ''
                      }`
                    : 'Script Checked — No dictation errors or typos detected.'}
                </div>
                <div className="flex items-center gap-2">
                  {pendingCorrections.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={onAcceptAllCorrections}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs cursor-pointer"
                      >
                        Accept All ({pendingCorrections.length})
                      </button>
                      <button
                        type="button"
                        onClick={onDismissAllCorrections}
                        className="px-2.5 py-1 bg-gray-200 dark:bg-white/10 hover:bg-gray-300 dark:hover:bg-white/15 text-gray-700 dark:text-gray-200 font-bold rounded-lg text-xs cursor-pointer"
                      >
                        Ignore All
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={onCloseCorrectionsBanner}
                    className="text-gray-400 hover:text-gray-700 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {pendingCorrections.length > 0 && (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {pendingCorrections.map((corr, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 bg-white dark:bg-[#141418] border border-emerald-100 dark:border-emerald-900/40 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                        <span className="line-through text-red-600 dark:text-red-400 font-mono bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 rounded font-semibold">
                          &ldquo;{corr.original}&rdquo;
                        </span>
                        <span className="text-gray-400">→</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold font-mono bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                          &ldquo;{corr.replacement}&rdquo;
                        </span>
                        {corr.reason && (
                          <span className="text-gray-500 dark:text-gray-400 text-[11px] italic">
                            ({corr.reason})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onAcceptCorrection(corr, idx)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-md text-[11px] cursor-pointer"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => onIgnoreCorrection(idx)}
                          className="px-2.5 py-1 bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/15 text-gray-600 dark:text-gray-300 font-medium rounded-md text-[11px] cursor-pointer"
                        >
                          Ignore
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Authoring Textarea */}
        <textarea
          className="flex-1 w-full px-4 sm:px-6 xl:px-10 py-4 xl:py-7 bg-transparent text-gray-900 dark:text-gray-100 font-serif text-lg md:text-xl xl:text-[1.3rem] leading-relaxed xl:leading-[1.85] resize-none outline-none placeholder-gray-400 dark:placeholder-gray-600 min-h-[340px]"
          placeholder="Paste a speech, import a YouTube or TED Talk above, generate a connected speech drill, or dictate directly into your microphone..."
          value={inputText}
          onChange={(e) => onChangeInputText(e.target.value)}
        />

        {/* Footer CTA */}
        <div className="px-4 sm:px-6 xl:px-8 py-3.5 xl:py-4 bg-gray-50 dark:bg-[#1a1a20] border-t border-gray-200 dark:border-white/10 flex items-center justify-between gap-3">
          <div>
            {inputText.trim() ? (
              <button
                type="button"
                onClick={onClearWorkspace}
                className="text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 font-bold text-xs uppercase tracking-wider px-3 py-2 rounded-xl hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Script
              </button>
            ) : (
              <span className="text-xs text-gray-400">
                Tip: Paragraph breaks are preserved in Studio &amp; PDF exports.
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onStartStudio}
            disabled={!inputText.trim()}
            className="bg-[#ffb800] hover:bg-[#e6a600] disabled:bg-gray-200 dark:disabled:bg-white/5 text-gray-950 disabled:text-gray-400 dark:disabled:text-gray-600 text-xs font-extrabold uppercase tracking-widest py-2.5 px-6 rounded-xl transition-all shadow-md shadow-[#ffb800]/20 disabled:shadow-none flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Open in Prosody Studio</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};
