import React, { useState } from 'react';
import { ArrowLeft, Eye, Pause, Play, RotateCcw } from 'lucide-react';
import type {
  ParsedChunk,
  PracticeTake,
  PracticeTelemetryBridge,
  PrompterWidth,
  ProviderHealth,
  SttProvider,
} from '../types/prosody';
import { getWordStyle } from '../utils/prosodyEngine';
import { PracticeRecorderBar } from './PracticeRecorderBar';
import { SpaceMark } from './SpaceMark';

interface TeleprompterModalProps {
  isOpen: boolean;
  onExit: () => void;
  prompterVersion: number;
  chunksToRender: ParsedChunk[];
  totalWords: number;
  wordIntonations: number[];
  wordPacings: number[];
  spaceIntonations: number[];
  isDarkMode: boolean;
  isPlaying: boolean;
  onTogglePlaying: () => void;
  onResetScroll: () => void;
  scrollSpeed: number;
  onChangeScrollSpeed: (speed: number) => void;
  teleprompterRef: React.RefObject<HTMLDivElement | null>;
  timerDomRef: React.RefObject<HTMLSpanElement | null>;
  elapsedSeconds: number;
  formatTime: (s: number) => string;
  onPrompterBlur: (e: React.FocusEvent<HTMLDivElement>) => void;
  isRecording: boolean;
  telemetryBridge: PracticeTelemetryBridge;
  takes: PracticeTake[];
  activeTakeId: string | null;
  onSelectTake: (id: string) => void;
  onToggleRecording: () => void;
  onDeleteTake: (id: string) => void;
  onAnalyzeTake: (id: string) => void;
  analyzingTakeId: string | null;
  deliveryProvider: SttProvider;
  onChangeDeliveryProvider: (next: SttProvider) => void;
  providerHealth: ProviderHealth | null;
}

const WIDTH_CLASS: Record<PrompterWidth, string> = {
  narrow: 'max-w-2xl',
  standard: 'max-w-4xl xl:max-w-5xl',
  wide: 'max-w-6xl xl:max-w-7xl',
};

const FONT_SIZE_PRESETS = [
  { label: 'S', rem: 1.8 },
  { label: 'M', rem: 2.4 },
  { label: 'L', rem: 3.0 },
  { label: 'XL', rem: 3.6 },
];

interface TeleprompterScriptBodyProps {
  prompterVersion: number;
  columnWidth: PrompterWidth;
  fontRem: number;
  chunksToRender: ParsedChunk[];
  totalWords: number;
  wordIntonations: number[];
  wordPacings: number[];
  spaceIntonations: number[];
  isDarkMode: boolean;
  onPrompterBlur: (e: React.FocusEvent<HTMLDivElement>) => void;
}

const TeleprompterScriptBody: React.FC<TeleprompterScriptBodyProps> = React.memo(
  ({
    prompterVersion,
    columnWidth,
    fontRem,
    chunksToRender,
    totalWords,
    wordIntonations,
    wordPacings,
    spaceIntonations,
    isDarkMode,
    onPrompterBlur,
  }) => {
    return (
      <div
        key={prompterVersion}
        className={`${WIDTH_CLASS[columnWidth]} mx-auto font-serif text-gray-800 dark:text-gray-100 focus:outline-none`}
        style={{ fontSize: `${fontRem}rem`, lineHeight: '1.7', overflowWrap: 'break-word' }}
        contentEditable={true}
        suppressContentEditableWarning={true}
        onBlur={onPrompterBlur}
      >
        {chunksToRender.map((chunk, chunkIndex) => {
          if (chunk.type === 'label') {
            return (
              <div
                key={`label-${chunkIndex}`}
                className="font-sans font-black text-gray-400 dark:text-gray-600 mt-10 mb-4 block tracking-tight uppercase"
                style={{ fontSize: `${Math.max(1.2, fontRem * 0.72)}rem` }}
                data-ignore={true}
              >
                {chunk.text}
              </div>
            );
          }
          if (chunk.type === 'empty_line') {
            return <div key={`empty-${chunkIndex}`} className="h-10 block" />;
          }
          return (
            <div key={`text-${chunkIndex}`} className="mb-2 block">
              {(chunk.words || []).map((wordObj, wordIndex) => (
                <React.Fragment key={`${chunkIndex}-${wordIndex}`}>
                  <span
                    className="relative inline-block align-baseline"
                    style={getWordStyle(
                      wordIntonations[wordObj.index] || 0,
                      wordPacings[wordObj.index] || 0,
                      isDarkMode
                    )}
                    data-word-index={wordObj.index}
                  >
                    <span className="relative z-10">{wordObj.text}</span>
                    {wordIntonations[wordObj.index] === 2 && (
                      <span
                        className="text-[0.6em] ml-0.5 inline-block align-baseline relative z-10"
                        data-ignore={true}
                      >
                        ↗
                      </span>
                    )}
                    {wordIntonations[wordObj.index] === 3 && (
                      <span
                        className="text-[0.6em] ml-0.5 inline-block align-baseline relative z-10"
                        data-ignore={true}
                      >
                        ↘
                      </span>
                    )}
                  </span>
                  {wordObj.index < totalWords - 1 &&
                    !wordObj.isLastInChunk &&
                    ((spaceIntonations[wordObj.index] || 0) > 0 ? (
                      <span data-space-span={true} className="inline-block align-middle mx-1">
                        <SpaceMark
                          state={spaceIntonations[wordObj.index] || 0}
                          actualDarkMode={isDarkMode}
                        />
                      </span>
                    ) : (
                      ' '
                    ))}
                </React.Fragment>
              ))}
            </div>
          );
        })}
      </div>
    );
  }
);

export const TeleprompterModal: React.FC<TeleprompterModalProps> = ({
  isOpen,
  onExit,
  prompterVersion,
  chunksToRender,
  totalWords,
  wordIntonations,
  wordPacings,
  spaceIntonations,
  isDarkMode,
  isPlaying,
  onTogglePlaying,
  onResetScroll,
  scrollSpeed,
  onChangeScrollSpeed,
  teleprompterRef,
  timerDomRef,
  elapsedSeconds,
  formatTime,
  onPrompterBlur,
  isRecording,
  telemetryBridge,
  takes,
  activeTakeId,
  onSelectTake,
  onToggleRecording,
  onDeleteTake,
  onAnalyzeTake,
  analyzingTakeId,
  deliveryProvider,
  onChangeDeliveryProvider,
  providerHealth,
}) => {
  const [fontRem, setFontRem] = useState<number>(2.5);
  const [columnWidth, setColumnWidth] = useState<PrompterWidth>('standard');
  const [eyeLineGuide, setEyeLineGuide] = useState<boolean>(false);

  if (!isOpen) return null;

  const estimatedWpm = Math.round(95 + scrollSpeed * 115);

  return (
    <div className="no-print fixed inset-0 z-50 bg-white dark:bg-[#0b0b0e] flex flex-col font-sans transition-colors duration-300">
      {/* Top Pro Teleprompter Bar */}
      <div className="bg-white/95 dark:bg-[#141418]/95 backdrop-blur-md border-b border-gray-200 dark:border-white/10 text-gray-900 dark:text-gray-100 px-3 sm:px-5 xl:px-8 py-3 xl:py-3.5 flex flex-col gap-2.5 shadow-sm z-20 sticky top-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Exit & Shortcuts */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="px-3.5 py-2 bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-800 dark:text-gray-200 rounded-xl font-bold transition-colors flex items-center gap-1.5 text-xs border border-gray-200 dark:border-white/10 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Studio
            </button>
            <h2 className="text-sm font-extrabold tracking-wider uppercase hidden sm:block">
              Teleprompter
            </h2>

            <span className="text-gray-400 text-[11px] hidden xl:flex items-center gap-1.5 pl-3 border-l border-gray-200 dark:border-white/10">
              <kbd className="bg-gray-100 dark:bg-white/10 px-1.5 py-0.5 rounded border border-gray-200 dark:border-white/10 font-mono text-[10px]">
                Space
              </kbd>{' '}
              Play/Pause
              <span className="opacity-40">·</span>
              <kbd className="bg-gray-100 dark:bg-white/10 px-1.5 py-0.5 rounded border border-gray-200 dark:border-white/10 font-mono text-[10px]">
                ↑
              </kbd>
              <kbd className="bg-gray-100 dark:bg-white/10 px-1.5 py-0.5 rounded border border-gray-200 dark:border-white/10 font-mono text-[10px]">
                ↓
              </kbd>{' '}
              Speed
              <span className="opacity-40">·</span>
              <kbd className="bg-gray-100 dark:bg-white/10 px-1.5 py-0.5 rounded border border-gray-200 dark:border-white/10 font-mono text-[10px]">
                Esc
              </kbd>{' '}
              Exit
            </span>
          </div>

          {/* Center: Font, Width, Eye-Line */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-gray-100 dark:bg-[#0b0b0e] rounded-xl p-0.5 border border-gray-200 dark:border-white/10">
              {FONT_SIZE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setFontRem(p.rem)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    Math.abs(fontRem - p.rem) < 0.25
                      ? 'bg-white dark:bg-white/15 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="hidden md:flex items-center bg-gray-100 dark:bg-[#0b0b0e] rounded-xl p-0.5 border border-gray-200 dark:border-white/10">
              {(['narrow', 'standard', 'wide'] as PrompterWidth[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setColumnWidth(w)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                    columnWidth === w
                      ? 'bg-white dark:bg-white/15 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setEyeLineGuide((v) => !v)}
              title="Toggle Eye-Line Focus Guide band for camera eye contact"
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                eyeLineGuide
                  ? 'bg-[#ffb800] text-gray-950 border-transparent'
                  : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Eye-Line</span>
            </button>
          </div>

          {/* Right: Timer, Speed, Start/Reset */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 bg-gray-50 dark:bg-[#0b0b0e] px-3 py-1.5 rounded-xl border border-gray-200 dark:border-white/10">
              <span
                className={`w-2 h-2 rounded-full ${
                  isRecording
                    ? 'bg-red-500 animate-pulse'
                    : isPlaying
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-gray-300 dark:bg-gray-600'
                }`}
              />
              <span
                ref={timerDomRef}
                className="font-mono text-sm font-bold text-gray-800 dark:text-gray-100 tracking-wider"
              >
                {formatTime(elapsedSeconds)}
              </span>
            </div>

            <div className="flex items-center gap-2 bg-gray-50 dark:bg-[#0b0b0e] px-3 py-1.5 rounded-xl border border-gray-200 dark:border-white/10">
              <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Speed
              </span>
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.01"
                value={scrollSpeed}
                onChange={(e) => onChangeScrollSpeed(parseFloat(e.target.value))}
                className="w-20 sm:w-28 accent-amber-500 h-1.5 bg-gray-300 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
              />
              <span className="text-[10px] font-mono font-bold text-amber-600 dark:text-[#ffb800] w-14 text-right">
                ~{estimatedWpm} wpm
              </span>
            </div>

            <button
              type="button"
              onClick={onTogglePlaying}
              className={`px-4 py-2 rounded-xl font-bold transition-all shadow-xs text-xs flex items-center gap-1.5 cursor-pointer ${
                isPlaying
                  ? 'bg-amber-500/20 text-amber-700 dark:text-[#ffb800] border border-amber-500/40'
                  : 'bg-[#ffb800] hover:bg-[#e6a600] text-gray-950 border border-transparent'
              }`}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause' : 'Start'}
            </button>

            <button
              type="button"
              onClick={onResetScroll}
              className="px-3 py-2 bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-700 dark:text-gray-300 rounded-xl font-semibold text-xs flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Integrated Multi-Take Practice Recorder inside Teleprompter */}
        <PracticeRecorderBar
          compact
          isRecording={isRecording}
          telemetryBridge={telemetryBridge}
          takes={takes}
          activeTakeId={activeTakeId}
          onSelectTake={onSelectTake}
          onToggleRecording={onToggleRecording}
          onDeleteTake={onDeleteTake}
          onAnalyzeTake={onAnalyzeTake}
          analyzingTakeId={analyzingTakeId}
          hasReferenceVideo={false}
          deliveryProvider={deliveryProvider}
          onChangeDeliveryProvider={onChangeDeliveryProvider}
          providerHealth={providerHealth}
        />
      </div>

      {/* Scrollable Teleprompter Body */}
      <div className="relative flex-grow min-h-0 flex flex-col">
        {eyeLineGuide && (
          <div className="pointer-events-none fixed inset-x-0 top-[24%] bottom-[52%] z-10 border-y-2 border-amber-400/50 bg-amber-400/[0.04]" />
        )}

        <div
          ref={teleprompterRef}
          className="flex-grow overflow-y-auto p-6 md:p-14 pb-[70vh] bg-white dark:bg-[#0b0b0e] overflow-x-hidden min-h-0 transition-colors duration-300"
        >
          <TeleprompterScriptBody
            prompterVersion={prompterVersion}
            columnWidth={columnWidth}
            fontRem={fontRem}
            chunksToRender={chunksToRender}
            totalWords={totalWords}
            wordIntonations={wordIntonations}
            wordPacings={wordPacings}
            spaceIntonations={spaceIntonations}
            isDarkMode={isDarkMode}
            onPrompterBlur={onPrompterBlur}
          />
        </div>
      </div>
    </div>
  );
};
