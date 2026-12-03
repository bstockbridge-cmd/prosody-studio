import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eraser,
  Link2,
  MousePointerClick,
  Redo2,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { ActiveTool, PaintBrush } from '../types/prosody';

interface StudioToolbarProps {
  activeTool: ActiveTool;
  onChangeTool: (tool: ActiveTool) => void;
  paintBrush: PaintBrush;
  onChangePaintBrush: (brush: PaintBrush) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onApplyStressMarks: () => void;
  onApplyIntonationMarks: () => void;
  onApplyConnectedSpeechMarks: () => void;
  onClearActiveModeMarks: () => void;
  onClearAllMarks: () => void;
  onStartOver: () => void;
  isLegendVisible: boolean;
  onToggleLegend: () => void;
  isControlsVisible: boolean;
  onToggleControls: () => void;
  canvasFontScale: number;
  onChangeCanvasFontScale: (next: number) => void;
  onSplitIntoShortChunks: () => void;
  isDarkMode: boolean;
  toolbarRef?: React.RefObject<HTMLDivElement | null>;
  topOffsetPx?: number;
}

export const StudioToolbar: React.FC<StudioToolbarProps> = ({
  activeTool,
  onChangeTool,
  paintBrush,
  onChangePaintBrush,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onApplyStressMarks,
  onApplyIntonationMarks,
  onApplyConnectedSpeechMarks,
  onClearActiveModeMarks,
  onClearAllMarks,
  onStartOver,
  isLegendVisible,
  onToggleLegend,
  isControlsVisible,
  onToggleControls,
  canvasFontScale,
  onChangeCanvasFontScale,
  onSplitIntoShortChunks,
  isDarkMode,
  toolbarRef,
  topOffsetPx,
}) => {
  const [activeInfo, setActiveInfo] = useState<ActiveTool | null>(null);
  const [showClearMenu, setShowClearMenu] = useState(false);

  const isBrushActive = (candidate: PaintBrush): boolean => {
    if (candidate.kind !== paintBrush.kind) return false;
    if (candidate.kind === 'cycle' || candidate.kind === 'eraser') return true;
    return 'value' in candidate && 'value' in paintBrush && candidate.value === paintBrush.value;
  };

  const renderPaletteButtons = () => {
    if (activeTool === 'intonation') {
      const items: Array<{ label: string; brush: PaintBrush; pillCls: string }> = [
        {
          label: 'Stress',
          brush: { kind: 'wordIntonation', value: 1 },
          pillCls: 'bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/40',
        },
        {
          label: 'Rising ↗',
          brush: { kind: 'wordIntonation', value: 2 },
          pillCls: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
        },
        {
          label: 'Falling ↘',
          brush: { kind: 'wordIntonation', value: 3 },
          pillCls: 'bg-red-500/20 text-red-700 dark:text-red-300 border-red-500/40',
        },
        {
          label: '| Pause',
          brush: { kind: 'spaceIntonation', value: 1 },
          pillCls: 'bg-gray-200 dark:bg-white/10 text-gray-800 dark:text-gray-200 border-gray-300 dark:border-white/20',
        },
        {
          label: '|| Double',
          brush: { kind: 'spaceIntonation', value: 2 },
          pillCls: 'bg-gray-200 dark:bg-white/10 text-gray-800 dark:text-gray-200 border-gray-300 dark:border-white/20',
        },
      ];
      return items;
    }

    if (activeTool === 'connected') {
      return [
        {
          label: 'c→v Link',
          brush: { kind: 'spaceIntonation', value: 4 } as PaintBrush,
          pillCls: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40',
        },
        {
          label: '/w/ Link',
          brush: { kind: 'spaceIntonation', value: 5 } as PaintBrush,
          pillCls: 'bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/40',
        },
        {
          label: '/j/ Link',
          brush: { kind: 'spaceIntonation', value: 6 } as PaintBrush,
          pillCls: 'bg-purple-500/20 text-purple-700 dark:text-purple-300 border-purple-500/40',
        },
      ];
    }

    return [
      {
        label: 'Slow',
        brush: { kind: 'wordPacing', value: 1 } as PaintBrush,
        pillCls: 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-500/40 font-extrabold',
      },
      {
        label: 'Fast',
        brush: { kind: 'wordPacing', value: 2 } as PaintBrush,
        pillCls: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40 italic',
      },
      {
        label: 'LOUD',
        brush: { kind: 'wordPacing', value: 3 } as PaintBrush,
        pillCls: 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40 font-black',
      },
      {
        label: 'Soft',
        brush: { kind: 'wordPacing', value: 4 } as PaintBrush,
        pillCls: 'bg-gray-500/20 text-gray-600 dark:text-gray-300 border-gray-400/40',
      },
      {
        label: '[...] Long Pause',
        brush: { kind: 'spaceIntonation', value: 3 } as PaintBrush,
        pillCls: 'bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 border-gray-800 dark:border-gray-200 font-bold',
      },
    ];
  };

  return (
    <div
      ref={toolbarRef}
      style={typeof topOffsetPx === 'number' ? { top: `${topOffsetPx}px` } : undefined}
      className="no-print sticky top-[57px] xl:top-[69px] z-30 bg-white/90 dark:bg-[#141418]/95 backdrop-blur-xl border-b border-gray-200 dark:border-white/10 shadow-xs transition-colors duration-300"
    >
      <div className="max-w-[1760px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-2.5 xl:py-3.5 space-y-2.5 xl:space-y-3">
        {/* Primary Studio Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 xl:gap-4">
          {/* Mode Tabs */}
          <div className="flex items-center bg-gray-100 dark:bg-[#0b0b0e] p-1 rounded-xl border border-gray-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => onChangeTool('intonation')}
              className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTool === 'intonation'
                  ? 'bg-[#ffb800] text-gray-950 shadow-xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              Intonation
            </button>
            <button
              type="button"
              onClick={() => onChangeTool('connected')}
              className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTool === 'connected'
                  ? 'bg-[#ffb800] text-gray-950 shadow-xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              Connected Speech
            </button>
            <button
              type="button"
              onClick={() => onChangeTool('persuasion')}
              className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTool === 'persuasion'
                  ? 'bg-[#ffb800] text-gray-950 shadow-xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              Persuasion
            </button>
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Undo / Redo */}
            <div className="flex items-center bg-gray-100 dark:bg-white/5 rounded-xl border border-gray-200 dark:border-white/10 p-0.5">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="Undo last mark change (Ctrl+Z)"
                className="p-1.5 rounded-lg text-gray-700 dark:text-gray-200 hover:bg-white dark:hover:bg-white/10 disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                title="Redo mark change (Ctrl+Shift+Z)"
                className="p-1.5 rounded-lg text-gray-700 dark:text-gray-200 hover:bg-white dark:hover:bg-white/10 disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Font size scale */}
            <div className="hidden sm:flex items-center bg-gray-100 dark:bg-white/5 rounded-xl border border-gray-200 dark:border-white/10 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => onChangeCanvasFontScale(Math.max(0.85, Number((canvasFontScale - 0.1).toFixed(2))))}
                title="Decrease script font size"
                className="px-2 py-1 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => onChangeCanvasFontScale(Math.min(1.4, Number((canvasFontScale + 0.1).toFixed(2))))}
                title="Increase script font size"
                className="px-2 py-1 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
              >
                A+
              </button>
            </div>

            {isControlsVisible && (
              <>
                <button
                  type="button"
                  onClick={onSplitIntoShortChunks}
                  title="Split long paragraphs into shorter bite-sized chunks for easier replay & looping"
                  className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-white/10 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5 text-amber-600 dark:text-[#ffb800]" />
                  <span className="hidden md:inline">Split Chunks</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleLegend}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1 cursor-pointer ${
                    isLegendVisible
                      ? 'bg-gray-900 text-white dark:bg-white/15 dark:text-white border-transparent'
                      : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Guide</span>
                </button>

                {/* Clear Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowClearMenu((v) => !v)}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-white/10 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Clear</span>
                    <ChevronDown className="w-3 h-3" />
                  </button>

                  {showClearMenu && (
                    <div
                      onMouseLeave={() => setShowClearMenu(false)}
                      className="absolute right-0 mt-1.5 w-52 bg-white dark:bg-[#1b1b22] border border-gray-200 dark:border-white/10 rounded-xl shadow-xl py-1.5 z-50 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClearActiveModeMarks();
                          setShowClearMenu(false);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-gray-100 dark:hover:bg-white/10 text-gray-800 dark:text-gray-200 font-medium cursor-pointer"
                      >
                        Clear{' '}
                        {activeTool === 'intonation'
                          ? 'Intonation'
                          : activeTool === 'connected'
                            ? 'Connected Speech'
                            : 'Persuasion'}{' '}
                        marks
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClearAllMarks();
                          setShowClearMenu(false);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-gray-100 dark:hover:bg-white/10 text-amber-700 dark:text-amber-400 font-semibold cursor-pointer"
                      >
                        Clear All Marks (keep text)
                      </button>
                      <div className="my-1 border-t border-gray-100 dark:border-white/10" />
                      <button
                        type="button"
                        onClick={() => {
                          onStartOver();
                          setShowClearMenu(false);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-red-50 dark:hover:bg-red-500/10 text-red-600 dark:text-red-400 font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Reset Script Completely
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={onToggleControls}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-white/10 flex items-center gap-1 cursor-pointer"
              title={isControlsVisible ? 'Collapse studio palette' : 'Expand studio palette'}
            >
              {isControlsVisible ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Focus</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Tools</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Direct Paint Palette + Contextual Auto-Reveal */}
        {isControlsVisible && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-gray-100 dark:border-white/5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mr-1 hidden sm:inline">
                Brush:
              </span>

              <button
                type="button"
                onClick={() => onChangePaintBrush({ kind: 'cycle' })}
                title="Default click-to-cycle behavior"
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                  isBrushActive({ kind: 'cycle' })
                    ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 border-transparent shadow-xs'
                    : 'bg-gray-50 dark:bg-white/5 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/10'
                }`}
              >
                <MousePointerClick className="w-3 h-3" />
                Cycle
              </button>

              {renderPaletteButtons().map((item, idx) => {
                const active = isBrushActive(item.brush);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onChangePaintBrush(item.brush)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] border transition-all cursor-pointer ${
                      active
                        ? `${item.pillCls} ring-2 ring-amber-400/70 shadow-xs font-bold`
                        : `${item.pillCls} opacity-75 hover:opacity-100`
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => onChangePaintBrush({ kind: 'eraser' })}
                title="Click any word or space to erase its marks (Tip: Right-click or Alt+click anytime!)"
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                  isBrushActive({ kind: 'eraser' })
                    ? 'bg-red-600 text-white border-red-600 shadow-xs'
                    : 'bg-gray-50 dark:bg-white/5 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:text-red-500'
                }`}
              >
                <Eraser className="w-3 h-3" />
                Erase
              </button>

              <span className="hidden xl:inline text-[10px] text-gray-400 ml-1">
                Tip: Right-click or Alt+click to clear a mark
              </span>
            </div>

            {/* Contextual Auto-Reveal */}
            <div className="flex items-center gap-1.5">
              {activeTool === 'intonation' && (
                <>
                  <button
                    type="button"
                    onClick={onApplyStressMarks}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-xs flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                  >
                    <Sparkles className="w-3 h-3" />
                    Reveal Stress
                  </button>
                  <button
                    type="button"
                    onClick={onApplyIntonationMarks}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-xs flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                  >
                    <Sparkles className="w-3 h-3" />
                    Reveal Intonation
                  </button>
                </>
              )}
              {activeTool === 'connected' && (
                <button
                  type="button"
                  onClick={onApplyConnectedSpeechMarks}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-xs flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                >
                  <Link2 className="w-3 h-3" />
                  Reveal Liaison Markers
                </button>
              )}
            </div>
          </div>
        )}

        {/* Collapsible 3-Card Legend Guide */}
        {isControlsVisible && isLegendVisible && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 xl:gap-5 pt-2 pb-1">
            {/* Intonation Guide */}
            <div
              onClick={() => onChangeTool('intonation')}
              className={`cursor-pointer p-3.5 xl:p-4 rounded-xl border transition-all relative ${
                activeTool === 'intonation'
                  ? 'bg-blue-50/80 dark:bg-blue-950/25 border-blue-300 dark:border-blue-700/50 ring-1 ring-blue-500/40'
                  : 'bg-gray-50/70 dark:bg-white/[0.02] border-gray-200 dark:border-white/10 opacity-65 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-gray-900 dark:text-gray-100 text-[11px] tracking-wider uppercase">
                  Intonation Guide
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveInfo(activeInfo === 'intonation' ? null : 'intonation');
                  }}
                  className="w-4 h-4 rounded-full border border-gray-300 dark:border-gray-600 text-[10px] font-bold italic flex items-center justify-center text-gray-500 dark:text-gray-300 hover:text-blue-500 cursor-pointer"
                >
                  i
                </button>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] font-medium">
                <span className="flex items-center text-gray-700 dark:text-gray-300">
                  <span className={`w-3 h-3 rounded mr-1 ${isDarkMode ? 'bg-blue-500/35 border border-blue-500/60' : 'bg-[#bfdbfe]'}`} />
                  Stress
                </span>
                <span className="flex items-center text-gray-700 dark:text-gray-300">
                  <span className={`w-3 h-3 rounded mr-1 ${isDarkMode ? 'bg-green-500/35 border border-green-500/60' : 'bg-[#bbf7d0]'}`} />
                  Rising ↗
                </span>
                <span className="flex items-center text-gray-700 dark:text-gray-300">
                  <span className={`w-3 h-3 rounded mr-1 ${isDarkMode ? 'bg-red-500/35 border border-red-500/60' : 'bg-[#fecaca]'}`} />
                  Falling ↘
                </span>
                <span className="text-gray-600 dark:text-gray-300">
                  <kbd className="px-1 bg-gray-200 dark:bg-white/10 rounded font-bold text-[10px]">|</kbd> Pause
                </span>
                <span className="text-gray-600 dark:text-gray-300">
                  <kbd className="px-1 bg-gray-200 dark:bg-white/10 rounded font-bold text-[10px]">||</kbd> Double
                </span>
              </div>
              {activeInfo === 'intonation' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-2 top-9 w-64 z-50 p-3 bg-gray-900 text-white rounded-xl shadow-xl border border-gray-700 text-xs space-y-1"
                >
                  <div className="flex justify-between items-center border-b border-gray-700 pb-1 font-bold text-blue-400">
                    <span>Intonation Info</span>
                    <button type="button" onClick={() => setActiveInfo(null)} className="cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p><strong className="text-blue-300">Stress:</strong> Emphasize key content words.</p>
                  <p><strong className="text-green-300">Rising:</strong> Yes/no questions or continuing clauses.</p>
                  <p><strong className="text-red-300">Falling:</strong> Statements and completed thoughts.</p>
                </div>
              )}
            </div>

            {/* Connected Speech Guide */}
            <div
              onClick={() => onChangeTool('connected')}
              className={`cursor-pointer p-3.5 rounded-xl border transition-all relative ${
                activeTool === 'connected'
                  ? 'bg-purple-50/80 dark:bg-purple-950/25 border-purple-300 dark:border-purple-700/50 ring-1 ring-purple-500/40'
                  : 'bg-gray-50/70 dark:bg-white/[0.02] border-gray-200 dark:border-white/10 opacity-65 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-gray-900 dark:text-gray-100 text-[11px] tracking-wider uppercase">
                  Connected Speech Guide
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveInfo(activeInfo === 'connected' ? null : 'connected');
                  }}
                  className="w-4 h-4 rounded-full border border-gray-300 dark:border-gray-600 text-[10px] font-bold italic flex items-center justify-center text-gray-500 dark:text-gray-300 hover:text-purple-500 cursor-pointer"
                >
                  i
                </button>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] font-medium">
                <span className="text-amber-600 dark:text-amber-400 font-bold">⌣ c→v Link</span>
                <span className="text-sky-600 dark:text-sky-400 font-bold">⌣ /w/ Link</span>
                <span className="text-purple-600 dark:text-purple-400 font-bold">⌣ /j/ Link</span>
              </div>
              {activeInfo === 'connected' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-2 top-9 w-72 z-50 p-3 bg-gray-900 text-white rounded-xl shadow-xl border border-gray-700 text-xs space-y-1"
                >
                  <div className="flex justify-between items-center border-b border-gray-700 pb-1 font-bold text-purple-400">
                    <span>Connected Speech Rules</span>
                    <button type="button" onClick={() => setActiveInfo(null)} className="cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p><strong className="text-amber-300">C→V:</strong> Final consonant flows into initial vowel.</p>
                  <p><strong className="text-sky-300">/w/:</strong> Rounded vowels (/uː/, /oʊ/, /aʊ/) link into vowels.</p>
                  <p><strong className="text-purple-300">/j/:</strong> Front vowels (/iː/, /aɪ/, /eɪ/) link into vowels.</p>
                </div>
              )}
            </div>

            {/* Persuasion Guide */}
            <div
              onClick={() => onChangeTool('persuasion')}
              className={`cursor-pointer p-3.5 rounded-xl border transition-all relative ${
                activeTool === 'persuasion'
                  ? 'bg-indigo-50/80 dark:bg-indigo-950/25 border-indigo-300 dark:border-indigo-700/50 ring-1 ring-indigo-500/40'
                  : 'bg-gray-50/70 dark:bg-white/[0.02] border-gray-200 dark:border-white/10 opacity-65 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-gray-900 dark:text-gray-100 text-[11px] tracking-wider uppercase">
                  Persuasion Guide
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveInfo(activeInfo === 'persuasion' ? null : 'persuasion');
                  }}
                  className="w-4 h-4 rounded-full border border-gray-300 dark:border-gray-600 text-[10px] font-bold italic flex items-center justify-center text-gray-500 dark:text-gray-300 hover:text-indigo-500 cursor-pointer"
                >
                  i
                </button>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] font-medium">
                <span className="text-indigo-600 dark:text-indigo-400 font-bold tracking-wide">Slow</span>
                <span className="text-amber-600 dark:text-amber-400 italic">Fast</span>
                <span className="text-rose-600 dark:text-rose-400 font-black uppercase">Loud</span>
                <span className="text-gray-400">Soft</span>
                <span className="text-gray-700 dark:text-gray-300">
                  <kbd className="px-1 bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 rounded font-bold text-[10px]">
                    [...]
                  </kbd>{' '}
                  Long Pause
                </span>
              </div>
              {activeInfo === 'persuasion' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-2 top-9 w-64 z-50 p-3 bg-gray-900 text-white rounded-xl shadow-xl border border-gray-700 text-xs space-y-1"
                >
                  <div className="flex justify-between items-center border-b border-gray-700 pb-1 font-bold text-indigo-400">
                    <span>Persuasion Info</span>
                    <button type="button" onClick={() => setActiveInfo(null)} className="cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p><strong className="text-indigo-300">Dynamics:</strong> Contrast Slow/Fast &amp; Loud/Soft to command attention.</p>
                  <p><strong className="text-amber-300">[...] Long Pause:</strong> Dramatic beat before a core takeaway.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
