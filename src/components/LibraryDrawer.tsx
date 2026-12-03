import React, { useMemo, useState } from 'react';
import { Copy, Download, FilePlus2, Search, Trash2, Upload, X } from 'lucide-react';
import type { SavedScriptProject } from '../types/prosody';
import { computeScriptMetrics, countActiveMarks } from '../utils/prosodyEngine';

interface LibraryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  projects: SavedScriptProject[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onNewProject: () => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onExportProject: (id: string) => void;
  onImportBackup: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRenameProject: (id: string, title: string) => void;
}

const SOURCE_BADGE: Record<SavedScriptProject['sourceType'], { label: string; cls: string }> = {
  manual: {
    label: 'Script',
    cls: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300',
  },
  youtube: {
    label: 'YouTube',
    cls: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300',
  },
  ted: {
    label: 'TED Talk',
    cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  },
  drill: {
    label: 'Speech Drill',
    cls: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
  },
};

export const LibraryDrawer: React.FC<LibraryDrawerProps> = ({
  isOpen,
  onClose,
  projects,
  activeProjectId,
  onSelectProject,
  onNewProject,
  onDuplicateProject,
  onDeleteProject,
  onExportProject,
  onImportBackup,
  onRenameProject,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const sorted = [...projects].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!query.trim()) return sorted;
    const q = query.toLowerCase();
    return sorted.filter(
      (p) => p.title.toLowerCase().includes(q) || p.text.toLowerCase().includes(q)
    );
  }, [projects, query]);

  if (!isOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <aside className="relative z-10 w-full max-w-md bg-white dark:bg-[#141418] border-r border-gray-200 dark:border-white/10 shadow-2xl flex flex-col h-full">
        <div className="px-5 py-4 border-b border-gray-200 dark:border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white tracking-tight">
              Script Library
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {projects.length} saved {projects.length === 1 ? 'project' : 'projects'} in browser
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-gray-200 dark:border-white/10 space-y-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onNewProject();
                onClose();
              }}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#ffb800] hover:bg-[#e6a600] text-gray-950 shadow-sm transition-colors cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              New Blank Script
            </button>
            <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-white/10 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              Import JSON
              <input type="file" accept=".json" onChange={onImportBackup} className="hidden" />
            </label>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search scripts or phrases..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-gray-50 dark:bg-[#0b0b0e] border border-gray-200 dark:border-white/10 text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-xs text-gray-500 dark:text-gray-400">
              No matching scripts found.
            </div>
          ) : (
            filtered.map((proj) => {
              const isActive = proj.id === activeProjectId;
              const metrics = computeScriptMetrics(proj.text);
              const markCount = countActiveMarks(
                proj.wordIntonations,
                proj.wordPacings,
                proj.spaceIntonations
              );
              const badge = SOURCE_BADGE[proj.sourceType] || SOURCE_BADGE.manual;
              const timeStr = new Date(proj.updatedAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              });

              return (
                <div
                  key={proj.id}
                  onClick={() => {
                    onSelectProject(proj.id);
                    onClose();
                  }}
                  className={`group p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-400/70 dark:border-amber-500/50 shadow-sm'
                      : 'bg-gray-50/60 dark:bg-white/[0.03] border-gray-200 dark:border-white/10 hover:border-gray-300 dark:hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {isActive && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-[#ffb800]">
                            Active
                          </span>
                        )}
                        <span className="text-[10px] text-gray-400 ml-auto">{timeStr}</span>
                      </div>
                      <input
                        type="text"
                        value={proj.title}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => onRenameProject(proj.id, e.target.value)}
                        className="w-full text-sm font-bold text-gray-900 dark:text-gray-100 bg-transparent border-b border-transparent focus:border-amber-500 outline-none truncate"
                      />
                    </div>
                  </div>

                  <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mt-1.5 leading-relaxed">
                    {proj.text.trim() ? proj.text : 'Empty draft — click to open and paste or dictate text.'}
                  </p>

                  <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-gray-200/70 dark:border-white/5">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-gray-500 dark:text-gray-400">
                      <span>{metrics.wordCount}w</span>
                      <span>·</span>
                      <span>{markCount} marks</span>
                    </div>

                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(proj.id)}
                        title="Duplicate script"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-800 dark:hover:text-white hover:bg-gray-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportProject(proj.id)}
                        title="Export JSON backup"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-800 dark:hover:text-white hover:bg-gray-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(proj.id)}
                        title="Delete script"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
