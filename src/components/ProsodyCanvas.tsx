import React from 'react';
import { Play, Repeat } from 'lucide-react';
import type { ActiveVideoData, ParsedChunk } from '../types/prosody';
import { getWordStyle } from '../utils/prosodyEngine';
import { SpaceMark } from './SpaceMark';

interface ProsodyCanvasProps {
  parsedChunks: ParsedChunk[];
  totalWords: number;
  wordIntonations: number[];
  wordPacings: number[];
  spaceIntonations: number[];
  activeTedTalk: ActiveVideoData | null;
  videoCurrentTime: number;
  syncOffset: number;
  manualSyncOffset: number;
  loopSegmentIndex: number | null;
  isDarkMode: boolean;
  isGeneratingPDF: boolean;
  canvasFontScale: number;
  onWordClick: (wordIndex: number, chunkIndex: number, e: React.MouseEvent) => void;
  onSpaceClick: (wordIndex: number, e: React.MouseEvent) => void;
  onClearWordOrSpace: (wordIndex: number, target: 'word' | 'space', e: React.MouseEvent) => void;
  onSeekVideo: (chunkIndex: number) => void;
  onToggleLoopParagraph: (transcriptIndex: number) => void;
}

export const ProsodyCanvas: React.FC<ProsodyCanvasProps> = React.memo(({
  parsedChunks,
  totalWords,
  wordIntonations,
  wordPacings,
  spaceIntonations,
  activeTedTalk,
  videoCurrentTime,
  syncOffset,
  manualSyncOffset,
  loopSegmentIndex,
  isDarkMode,
  isGeneratingPDF,
  canvasFontScale,
  onWordClick,
  onSpaceClick,
  onClearWordOrSpace,
  onSeekVideo,
  onToggleLoopParagraph,
}) => {
  const actualDarkMode = isDarkMode && !isGeneratingPDF;

  const getActiveChunkIndex = () => {
    if (!activeTedTalk || videoCurrentTime === 0) return -1;
    let activeIdx = -1;
    for (let i = 0; i < activeTedTalk.transcript.length; i++) {
      if (videoCurrentTime - syncOffset + manualSyncOffset >= activeTedTalk.transcript[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }
    return activeIdx;
  };

  const activeTranscriptIndex = getActiveChunkIndex();
  let textChunkCounter = 0;

  return (
    <div className="print-canvas bg-white dark:bg-[#141418] p-6 sm:p-10 md:p-14 xl:p-16 2xl:p-20 rounded-3xl shadow-sm border border-gray-200 dark:border-white/10 min-h-[580px] overflow-hidden transition-colors duration-300">
      <div
        id="pdf-content"
        className={`text-gray-800 dark:text-gray-200 font-serif bg-white dark:bg-[#141418] mx-auto transition-colors duration-300 leading-[2.4] ${
          isGeneratingPDF
            ? 'max-w-4xl px-2'
            : `max-w-4xl xl:max-w-5xl ${activeTedTalk ? 'pl-10 sm:pl-12 pr-2' : 'px-2'}`
        }`}
        style={{
          overflowWrap: 'break-word',
          fontSize: isGeneratingPDF ? '1.35rem' : `${(1.32 * canvasFontScale).toFixed(2)}rem`,
        }}
      >
        {parsedChunks.map((chunk, chunkIndex) => {
          if (chunk.type === 'label') {
            return (
              <div
                key={`label-${chunkIndex}`}
                className="print-block font-sans font-black text-gray-900 dark:text-gray-100 mt-6 mb-2 block text-xl tracking-tight uppercase transition-colors"
              >
                {chunk.text}
              </div>
            );
          }

          if (chunk.type === 'empty_line') {
            return <div key={`empty-${chunkIndex}`} data-empty-line="true" className="h-7 print-block block" />;
          }

          const currentTranscriptIndex = textChunkCounter;
          textChunkCounter++;
          const isActive = Boolean(activeTedTalk && currentTranscriptIndex === activeTranscriptIndex);
          const isLooped = Boolean(activeTedTalk && loopSegmentIndex === currentTranscriptIndex);

          return (
            <div
              key={`text-${chunkIndex}`}
              className={`print-block group block relative leading-[2.4] px-4 -mx-4 transition-all duration-300 ${
                isLooped
                  ? 'ring-2 ring-amber-500 rounded-xl py-1 -my-0.5 bg-amber-500/10'
                  : isActive
                    ? 'ring-2 ring-[#ffb800] rounded-xl py-1 -my-0.5 bg-[#ffb800]/5'
                    : 'py-0.5'
              }`}
            >
              {activeTedTalk && (
                <div className="no-print absolute -left-10 top-2 flex flex-col items-center gap-1 opacity-65 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => onSeekVideo(chunkIndex)}
                    className="p-1.5 rounded-full text-[#ffb800] hover:bg-[#ffb800]/15 transition-colors cursor-pointer"
                    title="Play video from this paragraph"
                  >
                    <Play className="w-4 h-4 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLoopParagraph(currentTranscriptIndex)}
                    className={`p-1 rounded-full transition-colors cursor-pointer ${
                      isLooped
                        ? 'bg-amber-500 text-gray-950'
                        : 'text-gray-400 hover:text-amber-500 hover:bg-amber-500/10'
                    }`}
                    title={isLooped ? 'Stop looping this paragraph' : 'Loop this paragraph'}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {(chunk.words || []).map((wordObj) => {
                const isWordActive =
                  isActive && wordObj.start !== undefined && wordObj.end !== undefined
                    ? videoCurrentTime - syncOffset + manualSyncOffset >= wordObj.start &&
                      videoCurrentTime - syncOffset + manualSyncOffset <= wordObj.end
                    : false;

                const spaceState = spaceIntonations[wordObj.index] || 0;
                const intState = wordIntonations[wordObj.index] || 0;
                const pacState = wordPacings[wordObj.index] || 0;

                return (
                  <React.Fragment key={wordObj.index}>
                    <span
                      onClick={(e) => {
                        if (e.altKey) {
                          onClearWordOrSpace(wordObj.index, 'word', e);
                        } else {
                          onWordClick(wordObj.index, chunkIndex, e);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onClearWordOrSpace(wordObj.index, 'word', e);
                      }}
                      className={`cursor-pointer inline-block text-center align-baseline mx-0 transition-colors ${
                        isWordActive ? 'text-[#ffb800] font-bold' : ''
                      }`}
                    >
                      {wordObj.phoneme && (
                        <span
                          className={`block text-[11px] font-mono tracking-tighter leading-none mb-0.5 opacity-80 pointer-events-none select-none whitespace-nowrap ${
                            isWordActive ? 'text-[#ffb800] font-normal' : 'text-gray-500 dark:text-gray-400 font-normal'
                          }`}
                        >
                          {wordObj.phoneme}
                        </span>
                      )}
                      <span
                        className="relative rounded inline-block"
                        style={getWordStyle(intState, pacState, actualDarkMode)}
                      >
                        <span className="relative z-10">{wordObj.text}</span>
                        {intState === 2 && (
                          <span
                            className={`text-[0.6em] ml-0.5 inline-block align-baseline font-normal relative z-10 ${
                              isWordActive ? 'text-[#ffb800]' : 'text-current'
                            }`}
                          >
                            ↗
                          </span>
                        )}
                        {intState === 3 && (
                          <span
                            className={`text-[0.6em] ml-0.5 inline-block align-baseline font-normal relative z-10 ${
                              isWordActive ? 'text-[#ffb800]' : 'text-current'
                            }`}
                          >
                            ↘
                          </span>
                        )}
                      </span>
                    </span>

                    {wordObj.index < totalWords - 1 && !wordObj.isLastInChunk && (
                      spaceState === 0 ? (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            if (e.altKey) {
                              onClearWordOrSpace(wordObj.index, 'space', e);
                            } else {
                              onSpaceClick(wordObj.index, e);
                            }
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onClearWordOrSpace(wordObj.index, 'space', e);
                          }}
                          className="cursor-pointer inline hover:bg-amber-200/50 dark:hover:bg-amber-500/25 rounded transition-colors"
                        >
                          {' '}
                        </span>
                      ) : spaceState <= 3 ? (
                        <>
                          {' '}
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              if (e.altKey) {
                                onClearWordOrSpace(wordObj.index, 'space', e);
                              } else {
                                onSpaceClick(wordObj.index, e);
                              }
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              onClearWordOrSpace(wordObj.index, 'space', e);
                            }}
                            className="cursor-pointer inline-flex items-center justify-center align-baseline relative"
                          >
                            <SpaceMark state={spaceState} actualDarkMode={actualDarkMode} />
                          </span>{' '}
                        </>
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            if (e.altKey) {
                              onClearWordOrSpace(wordObj.index, 'space', e);
                            } else {
                              onSpaceClick(wordObj.index, e);
                            }
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onClearWordOrSpace(wordObj.index, 'space', e);
                          }}
                          className="cursor-pointer inline-flex items-center justify-center align-baseline relative"
                        >
                          <SpaceMark state={spaceState} actualDarkMode={actualDarkMode} />
                        </span>
                      )
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
});
