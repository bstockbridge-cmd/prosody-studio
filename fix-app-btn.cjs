const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const targetStr = `              <div className="flex items-center gap-3 bg-gray-50 dark:bg-[#0e0e10] px-4 py-2 rounded-xl border border-gray-200 dark:border-[#27272a]">\n                <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Speed</span>`;
const btnStr = `              <button 
                onClick={handleFormatPrompter}
                disabled={isFormattingPrompter}
                className="px-4 py-2.5 bg-indigo-50 dark:bg-indigo-900/20 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900/50 rounded-xl font-bold transition-all text-sm flex items-center gap-2 disabled:opacity-50"
              >
                {isFormattingPrompter ? 'Formatting...' : '✨ AI Format'}
              </button>
              <div className="flex items-center gap-3 bg-gray-50 dark:bg-[#0e0e10] px-4 py-2 rounded-xl border border-gray-200 dark:border-[#27272a]">
                <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Speed</span>`;

code = code.replace(targetStr, btnStr);
fs.writeFileSync('src/App.tsx', code);
