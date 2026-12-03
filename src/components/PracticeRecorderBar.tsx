import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  Mic,
  Play,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PracticeTake,
  PracticeTelemetryBridge,
  ProviderHealth,
  SttProvider,
} from '../types/prosody';
import { formatSeconds } from '../utils/prosodyEngine';
import { ProviderSelector } from './ProviderSelector';

interface PracticeRecorderBarProps {
  isRecording: boolean;
  telemetryBridge: PracticeTelemetryBridge;
  takes: PracticeTake[];
  activeTakeId: string | null;
  onSelectTake: (id: string) => void;
  onToggleRecording: () => void;
  onDeleteTake: (id: string) => void;
  onAnalyzeTake: (id: string) => void;
  analyzingTakeId: string | null;
  hasReferenceVideo: boolean;
  onPlayReferenceSegment?: () => void;
  compact?: boolean;
  deliveryProvider: SttProvider;
  onChangeDeliveryProvider: (next: SttProvider) => void;
  providerHealth: ProviderHealth | null;
}

const TAKE_SPEEDS = [0.85, 1, 1.15];

export const PracticeRecorderBar: React.FC<PracticeRecorderBarProps> = ({
  isRecording,
  telemetryBridge,
  takes,
  activeTakeId,
  onSelectTake,
  onToggleRecording,
  onDeleteTake,
  onAnalyzeTake,
  analyzingTakeId,
  hasReferenceVideo,
  onPlayReferenceSegment,
  compact = false,
  deliveryProvider,
  onChangeDeliveryProvider,
  providerHealth,
}) => {
  const [isAnalysisExpanded, setIsAnalysisExpanded] = useState(true);
  const [takePlaybackRate, setTakePlaybackRate] = useState(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recTimerRef = useRef<HTMLSpanElement | null>(null);
  const meterBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isRecording) return;
    return telemetryBridge.subscribe((level, elapsedSec) => {
      if (recTimerRef.current) {
        recTimerRef.current.textContent = formatSeconds(elapsedSec);
      }
      if (meterBarRef.current) {
        meterBarRef.current.style.width = `${Math.max(8, level)}%`;
      }
    });
  }, [isRecording, telemetryBridge]);

  const activeTake = takes.find((t) => t.id === activeTakeId) || takes[takes.length - 1] || null;
  const analysis = activeTake?.analysis;

  const handleSpeedChange = (rate: number) => {
    setTakePlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  const handlePlayMyTake = () => {
    if (!audioRef.current) return;
    audioRef.current.playbackRate = takePlaybackRate;
    if (audioRef.current.paused) {
      audioRef.current.play().catch(() => {});
    } else {
      audioRef.current.pause();
    }
  };

  return (
    <div className="no-print space-y-2.5">
      <div
        className={`bg-white dark:bg-[#141418] border border-gray-200 dark:border-white/10 rounded-2xl shadow-sm transition-colors ${
          compact ? 'px-3 py-2' : 'px-4 py-3 xl:px-6 xl:py-4'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 xl:gap-4">
          {/* Left: Record Control + Live Meter + Take Pills */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleRecording}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all cursor-pointer ${
                isRecording
                  ? 'bg-red-500 hover:bg-red-600 text-white border-red-600 animate-pulse shadow-sm'
                  : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-800 dark:text-gray-100 border-gray-200 dark:border-white/10'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>
                    Stop Rec (<span ref={recTimerRef}>0:00</span>)
                  </span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-red-500" />
                  <span>Record Practice Take</span>
                </>
              )}
            </button>

            {isRecording && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50">
                <span className="text-[10px] font-bold uppercase text-red-600 dark:text-red-400">
                  Mic
                </span>
                <div className="w-14 h-2 bg-gray-200 dark:bg-white/10 rounded-full overflow-hidden">
                  <div
                    ref={meterBarRef}
                    className="h-full bg-emerald-500"
                    style={{ width: '8%' }}
                  />
                </div>
              </div>
            )}

            {takes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {takes.map((t) => {
                  const selected = activeTake?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTake(t.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#ffb800] text-gray-950 border-transparent shadow-xs'
                          : 'bg-gray-50 dark:bg-white/5 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      {t.label} ({formatSeconds(t.durationSec)})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Active Take Player, A/B Compare & Delivery Check */}
          {activeTake && !isRecording && (
            <div className="flex flex-wrap items-center gap-2">
              <audio
                ref={audioRef}
                key={activeTake.url}
                src={activeTake.url}
                controls
                onPlay={(e) => {
                  e.currentTarget.playbackRate = takePlaybackRate;
                }}
                className="h-8 w-44 sm:w-52 xl:w-64 dark:opacity-85"
              />

              <div className="hidden sm:flex items-center bg-gray-100 dark:bg-white/5 rounded-lg p-0.5 border border-gray-200 dark:border-white/10">
                {TAKE_SPEEDS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleSpeedChange(r)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer ${
                      takePlaybackRate === r
                        ? 'bg-white dark:bg-white/15 text-gray-900 dark:text-white shadow-xs'
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    {r}x
                  </button>
                ))}
              </div>

              {hasReferenceVideo && onPlayReferenceSegment && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
                      onPlayReferenceSegment();
                    }}
                    title="Play reference video speaker for A/B comparison"
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-500/15 hover:bg-blue-500/25 text-blue-700 dark:text-blue-300 border border-blue-500/30 flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    Ref
                  </button>
                  <button
                    type="button"
                    onClick={handlePlayMyTake}
                    title="Play / Pause my recorded take"
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-[#ffb800] border border-amber-500/30 flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    My Take
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <ProviderSelector<SttProvider>
                  options={['auto', 'groq', 'gemini']}
                  value={deliveryProvider}
                  onChange={onChangeDeliveryProvider}
                  health={providerHealth}
                  disabled={analyzingTakeId === activeTake.id}
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsAnalysisExpanded(true);
                    onAnalyzeTake(activeTake.id);
                  }}
                  disabled={analyzingTakeId === activeTake.id}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  {analyzingTakeId === activeTake.id
                    ? 'Analyzing...'
                    : analysis
                      ? 'Re-Check Delivery'
                      : 'Check Delivery'}
                </button>
              </div>

              <a
                href={activeTake.url}
                download={`${activeTake.label.replace(/\s+/g, '_')}.webm`}
                title="Download take recording (.webm)"
                className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-white/10"
              >
                <Download className="w-3.5 h-3.5" />
              </a>

              <button
                type="button"
                onClick={() => onDeleteTake(activeTake.id)}
                title="Delete this take"
                className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Post-Take Delivery Check Panel */}
      {analysis && !isRecording && (
        <div className="bg-white dark:bg-[#141418] border border-emerald-200 dark:border-emerald-500/30 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 xl:px-6 py-2.5 xl:py-3 bg-emerald-50/70 dark:bg-emerald-950/25 border-b border-emerald-200/70 dark:border-emerald-500/20 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Delivery Check · {activeTake.label}
              </span>
              {analysis.modelUsed && (
                <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-white/10 font-mono text-[10px] text-gray-600 dark:text-gray-300">
                  {analysis.modelUsed}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-md bg-white dark:bg-white/10 font-mono font-bold text-gray-900 dark:text-white">
                {analysis.accuracyPct}% Accuracy
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white dark:bg-white/10 font-mono font-bold text-blue-700 dark:text-blue-300">
                {analysis.spokenWpm} WPM
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white dark:bg-white/10 font-mono font-bold text-amber-700 dark:text-amber-300">
                {analysis.detectedPauses.length} Pauses
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white dark:bg-white/10 font-mono font-bold text-rose-700 dark:text-rose-300">
                {analysis.totalFillers} Fillers
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsAnalysisExpanded((v) => !v)}
              className="p-1 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white cursor-pointer"
            >
              {isAnalysisExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {isAnalysisExpanded && (
            <div className="p-4 space-y-3 text-xs">
              {/* Detected Pauses */}
              {analysis.detectedPauses.length > 0 && (
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                    Detected Pauses (Whisper Word Gaps &ge; 0.45s)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {analysis.detectedPauses.slice(0, 14).map((p, i) => (
                      <span
                        key={i}
                        className={`px-2 py-1 rounded-lg font-mono text-[11px] border ${
                          p.kind === 'long'
                            ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900 border-transparent font-bold'
                            : 'bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-gray-200 border-gray-200 dark:border-white/10'
                        }`}
                      >
                        {p.afterWord} [{p.kind === 'long' ? '...' : '|'} {p.durationSec}s] {p.nextWord}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Filler Summary */}
              {analysis.totalFillers > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 mr-1">
                    Fillers Detected:
                  </span>
                  {Object.entries(analysis.fillerCounts).map(([word, count]) => (
                    <span
                      key={word}
                      className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 font-mono text-[11px] font-bold"
                    >
                      &ldquo;{word}&rdquo; ×{count}
                    </span>
                  ))}
                </div>
              )}

              {/* Word-by-Word Alignment */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Script Delivery Diff ({analysis.matchedCount}/{analysis.totalRefWords} matched ·{' '}
                    {analysis.missedCount} missed · {analysis.extraCount} extra)
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAnalysisExpanded(false)}
                    className="text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 dark:bg-[#0b0b0e] border border-gray-200 dark:border-white/10 leading-relaxed max-h-44 overflow-y-auto flex flex-wrap gap-1.5">
                  {analysis.diffTokens.map((tok, i) => {
                    if (tok.status === 'match') {
                      return (
                        <span key={i} className="text-gray-800 dark:text-gray-200">
                          {tok.word}
                        </span>
                      );
                    }
                    if (tok.status === 'missed') {
                      return (
                        <span
                          key={i}
                          title="Skipped or misheard word"
                          className="px-1 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 line-through"
                        >
                          {tok.word}
                        </span>
                      );
                    }
                    return (
                      <span
                        key={i}
                        title={tok.isFiller ? 'Filler word' : 'Added spoken word'}
                        className={`px-1 rounded font-semibold ${
                          tok.isFiller
                            ? 'bg-rose-100 dark:bg-rose-500/25 text-rose-700 dark:text-rose-300'
                            : 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        +{tok.word}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
