import React from 'react';
import type { ManualTranscriptConfig, ModalConfig } from '../types/prosody';

interface ModalsProps {
  modalConfig: ModalConfig;
  closeModal: () => void;
  manualTranscriptConfig: ManualTranscriptConfig;
  setManualTranscriptConfig: React.Dispatch<React.SetStateAction<ManualTranscriptConfig>>;
  onManualTranscriptSubmit: () => void;
  isAnalyzing: boolean;
  analysisProgress: string;
}

export const Modals: React.FC<ModalsProps> = ({
  modalConfig,
  closeModal,
  manualTranscriptConfig,
  setManualTranscriptConfig,
  onManualTranscriptSubmit,
  isAnalyzing,
  analysisProgress,
}) => {
  return (
    <>
      {modalConfig.isOpen && (
        <div className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
          <div className="bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] rounded-2xl p-7 max-w-sm w-full shadow-2xl">
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-2.5 tracking-tight">
              {modalConfig.title}
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-7 leading-relaxed text-sm whitespace-pre-line">
              {modalConfig.message}
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={modalConfig.onConfirm || closeModal}
                disabled={!modalConfig.onConfirm}
                className={`w-full py-2.5 rounded-xl font-bold tracking-wide text-xs uppercase transition-all shadow-sm cursor-pointer disabled:opacity-60 ${
                  modalConfig.confirmStyle === 'destructive'
                    ? 'bg-red-500 hover:bg-red-600 text-white'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                {modalConfig.confirmText}
              </button>
              {!modalConfig.isAlert && (
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-full py-2.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#27272a] rounded-xl font-bold tracking-wide text-xs uppercase transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {manualTranscriptConfig.isOpen && (
        <div className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
          <div className="bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] rounded-2xl p-7 max-w-2xl w-full shadow-2xl max-h-[90vh] flex flex-col">
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-1.5 tracking-tight">
              Manual Transcript Entry
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-4 text-xs sm:text-sm leading-relaxed">
              Paste a transcript below (YouTube &ldquo;Show transcript&rdquo; timestamps like{' '}
              <code className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10 font-mono text-xs">
                0:00
              </code>{' '}
              are automatically parsed for video sync).
            </p>
            <textarea
              className="flex-grow w-full bg-gray-50 dark:bg-[#0e0e10] text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-[#3f3f46] rounded-xl p-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#ffb800] resize-none mb-5 min-h-[280px]"
              placeholder={'0:00\nHello everyone, welcome back...\n0:04\nToday we will be discussing...'}
              value={manualTranscriptConfig.text}
              onChange={(e) =>
                setManualTranscriptConfig((prev) => ({ ...prev, text: e.target.value }))
              }
            />
            <div className="flex gap-3 justify-end mt-auto shrink-0">
              <button
                type="button"
                onClick={() =>
                  setManualTranscriptConfig((prev) => ({ ...prev, isOpen: false }))
                }
                className="px-5 py-2.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#27272a] rounded-xl font-bold tracking-wide text-xs uppercase transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onManualTranscriptSubmit}
                className="px-7 py-2.5 bg-[#ffb800] hover:bg-[#e6a600] text-gray-950 rounded-xl font-bold tracking-wide text-xs uppercase transition-colors shadow-sm cursor-pointer"
              >
                Parse &amp; Start
              </button>
            </div>
          </div>
        </div>
      )}

      {isAnalyzing && (
        <div className="no-print fixed inset-0 z-[110] flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] rounded-2xl p-8 max-w-md w-full shadow-2xl text-center">
            <div className="flex justify-center mb-5">
              <div className="relative flex items-center justify-center w-14 h-14">
                <span className="absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-20 animate-ping" />
                <div className="w-11 h-11 rounded-full border-4 border-blue-500/30 border-t-blue-600 animate-spin" />
              </div>
            </div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-2">
              Analyzing Audio &amp; Transcript
            </h2>
            <p className="text-sm font-semibold text-blue-600 dark:text-blue-400 mb-4 animate-pulse min-h-[1.5rem]">
              {analysisProgress || 'Initiating pipeline...'}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed bg-gray-50 dark:bg-[#1f1f23] p-3 rounded-xl border border-gray-100 dark:border-[#2a2a2e]">
              Fetching video stream / captions for Elite Speech Studio. Deep AI audio processing may
              take <strong>1 to 2 minutes</strong>—please keep this tab open.
            </p>
          </div>
        </div>
      )}
    </>
  );
};
