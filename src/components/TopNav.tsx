import React from 'react';
import {
  BookOpen,
  Download,
  FileText,
  FolderOpen,
  MonitorPlay,
  Moon,
  PenLine,
  Plus,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import type { StageView } from '../types/prosody';

interface TopNavProps {
  stage: StageView;
  onNavigateStage: (stage: StageView) => void;
  hasScript: boolean;
  activeTitle: string;
  onRenameTitle: (title: string) => void;
  libraryCount: number;
  onOpenLibrary: () => void;
  onNewScript: () => void;
  wordCount: number;
  formattedDuration: string;
  saveToast: boolean;
  isDarkMode: boolean;
  onToggleTheme: () => void;
  onExportBackup: () => void;
  onImportBackup: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPrintPdf: () => void;
  isGeneratingPDF: boolean;
  pdfProgress: { current: number; total: number };
  headerRef?: React.RefObject<HTMLElement | null>;
}

export const TopNav: React.FC<TopNavProps> = ({
  stage,
  onNavigateStage,
  hasScript,
  activeTitle,
  onRenameTitle,
  libraryCount,
  onOpenLibrary,
  onNewScript,
  wordCount,
  formattedDuration,
  saveToast,
  isDarkMode,
  onToggleTheme,
  onExportBackup,
  onImportBackup,
  onPrintPdf,
  isGeneratingPDF,
  pdfProgress,
  headerRef,
}) => {
  return (
    <header
      ref={headerRef}
      className="no-print sticky top-0 z-40 w-full border-b border-gray-200/80 dark:border-white/10 bg-white/85 dark:bg-[#121216]/90 backdrop-blur-xl transition-colors duration-300"
    >
      <div className="max-w-[1760px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-2.5 xl:py-3.5 flex flex-wrap items-center justify-between gap-3 xl:gap-6">
        {/* Brand & Library */}
        <div className="flex items-center gap-2.5 sm:gap-3 xl:gap-4 min-w-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="https://storage.googleapis.com/ai-studio-bucket-162400446775-asia-southeast1/site_logo.svg"
              alt="Elite Speech Studio Logo"
              className="w-7 h-7 object-contain"
              referrerPolicy="no-referrer"
            />
            <div className="hidden sm:block leading-none">
              <div className="text-xs font-extrabold tracking-widest uppercase text-gray-900 dark:text-gray-100">
                Elite Speech
              </div>
              <div className="text-[10px] font-bold tracking-widest uppercase text-amber-600 dark:text-[#ffb800] mt-0.5">
                Prosody Studio
              </div>
            </div>
          </div>

          <div className="hidden md:block h-5 w-px bg-gray-200 dark:bg-white/10 mx-0.5" />

          <button
            type="button"
            onClick={onOpenLibrary}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 border border-gray-200/80 dark:border-white/10 transition-colors shrink-0 cursor-pointer"
            title="Open Script Library"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-600 dark:text-[#ffb800]" />
            <span className="hidden sm:inline">Scripts</span>
            <span className="px-1.5 py-0.2 rounded-md text-[10px] font-bold bg-white dark:bg-white/10 text-gray-700 dark:text-gray-200">
              {libraryCount}
            </span>
          </button>

          <input
            type="text"
            value={activeTitle}
            onChange={(e) => onRenameTitle(e.target.value)}
            placeholder="Untitled Script"
            title="Click to rename active script"
            className="hidden xl:block w-60 2xl:w-72 px-3 py-1.5 text-xs font-semibold rounded-lg bg-transparent hover:bg-gray-100 dark:hover:bg-white/5 focus:bg-white dark:focus:bg-[#1a1a20] border border-transparent focus:border-amber-500/60 text-gray-800 dark:text-gray-100 outline-none truncate transition-colors"
          />

          <button
            type="button"
            onClick={onNewScript}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
            title="Start a new blank script in Library"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>

        {/* 3-Stage Unified Navigation */}
        <nav
          aria-label="Workflow stages"
          className="flex items-center bg-gray-100 dark:bg-[#0b0b0e] p-1 rounded-xl border border-gray-200/80 dark:border-white/10 shadow-inner order-3 lg:order-2 w-full lg:w-auto justify-center"
        >
          <button
            type="button"
            onClick={() => onNavigateStage('setup')}
            className={`flex-1 lg:flex-none flex items-center justify-center gap-1.5 px-3 sm:px-4 xl:px-5 py-1.5 xl:py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              stage === 'setup'
                ? 'bg-white dark:bg-[#1e1e24] text-gray-900 dark:text-white shadow-sm border border-gray-200/80 dark:border-white/10'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>1. Setup</span>
          </button>

          <button
            type="button"
            onClick={() => hasScript && onNavigateStage('studio')}
            disabled={!hasScript}
            className={`flex-1 lg:flex-none flex items-center justify-center gap-1.5 px-3 sm:px-4 xl:px-5 py-1.5 xl:py-2 rounded-lg text-xs font-bold transition-all ${
              !hasScript
                ? 'opacity-40 cursor-not-allowed text-gray-400 dark:text-gray-600'
                : stage === 'studio'
                  ? 'bg-[#ffb800] text-gray-950 shadow-sm cursor-pointer'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 cursor-pointer'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>2. Studio</span>
          </button>

          <button
            type="button"
            onClick={() => hasScript && onNavigateStage('prompter')}
            disabled={!hasScript}
            className={`flex-1 lg:flex-none flex items-center justify-center gap-1.5 px-3 sm:px-4 xl:px-5 py-1.5 xl:py-2 rounded-lg text-xs font-bold transition-all ${
              !hasScript
                ? 'opacity-40 cursor-not-allowed text-gray-400 dark:text-gray-600'
                : stage === 'prompter'
                  ? 'bg-[#ffb800] text-gray-950 shadow-sm cursor-pointer'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 cursor-pointer'
            }`}
          >
            <MonitorPlay className="w-3.5 h-3.5" />
            <span>3. Prompter</span>
          </button>
        </nav>

        {/* Right Utility Cluster */}
        <div className="flex items-center gap-1.5 sm:gap-2 xl:gap-3 order-2 lg:order-3">
          {saveToast && (
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
              Saved
            </span>
          )}

          {hasScript && (
            <div
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200/80 dark:border-white/10 text-[11px] font-mono text-gray-600 dark:text-gray-300"
              title="Word count & estimated speaking duration at 140 WPM"
            >
              <BookOpen className="w-3 h-3 text-gray-400" />
              <span>{wordCount}w</span>
              <span className="text-gray-400">·</span>
              <span>~{formattedDuration}</span>
            </div>
          )}

          <label
            title="Import Backup JSON"
            className="p-2 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 border border-transparent hover:border-gray-200 dark:hover:border-white/10 cursor-pointer flex items-center gap-1.5 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Import</span>
            <input type="file" accept=".json" onChange={onImportBackup} className="hidden" />
          </label>

          {hasScript && (
            <button
              type="button"
              onClick={onExportBackup}
              title="Export Backup JSON"
              className="p-2 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 border border-transparent hover:border-gray-200 dark:hover:border-white/10 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Export</span>
            </button>
          )}

          {stage === 'studio' && hasScript && (
            <button
              type="button"
              onClick={onPrintPdf}
              disabled={isGeneratingPDF}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-900 hover:bg-black dark:bg-gray-100 dark:hover:bg-white text-white dark:text-gray-900 disabled:opacity-50 flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>
                {isGeneratingPDF
                  ? pdfProgress.total > 0
                    ? `PDF (${pdfProgress.current}/${pdfProgress.total})`
                    : 'PDF...'
                  : 'Save PDF'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border border-gray-200/80 dark:border-white/10 transition-colors cursor-pointer"
          >
            {isDarkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
          </button>
        </div>
      </div>
    </header>
  );
};
