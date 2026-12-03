const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

// 1. Add state
const statePattern = /const \[videoCurrentTime, setVideoCurrentTime\] = useState\(0\);\n  const \[syncOffset, setSyncOffset\] = useState\(0\);\n  const \[tedSeekTime, setTedSeekTime\] = useState\(0\);/;
code = code.replace(statePattern, 'const [videoCurrentTime, setVideoCurrentTime] = useState(0);\n  const [syncOffset, setSyncOffset] = useState(0);\n  const [tedSeekTime, setTedSeekTime] = useState(0);\n  const [manualSyncOffset, setManualSyncOffset] = useState(0.5);');

// 2. Add slider UI
const uiStart = '<span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">\n                        <span>Syncing Analyzed Audio</span>\n                        <span className="text-blue-400 font-mono text-[9px]">({videoCurrentTime.toFixed(1)}s)</span>\n                      </span>\n                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />';
const uiRep = `<span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                        <span>Analyzed Audio</span>
                        <span className="text-blue-400 font-mono text-[9px]">({videoCurrentTime.toFixed(1)}s)</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] text-gray-500 font-bold uppercase tracking-wider">Sync:</span>
                        <input 
                           type="range" 
                           min="-2" 
                           max="2" 
                           step="0.1" 
                           value={manualSyncOffset} 
                           onChange={(e) => setManualSyncOffset(parseFloat(e.target.value))}
                           className="w-16 h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                        />
                        <span className="text-[9px] text-gray-400 font-mono w-6 text-right">{(manualSyncOffset > 0 ? '+' : '')}{manualSyncOffset.toFixed(1)}s</span>
                      </div>`;
code = code.replace(uiStart, uiRep);

// 3. Update the checks
// We have `videoCurrentTime - syncOffset` in 3 places.
// We'll replace it with `videoCurrentTime - syncOffset + manualSyncOffset`.
code = code.replace(/videoCurrentTime - syncOffset >= activeTedTalk\.transcript\[i\]\.time/g, '(videoCurrentTime - syncOffset + manualSyncOffset) >= activeTedTalk.transcript[i].time');
code = code.replace(/videoCurrentTime - syncOffset >= wordObj\.start/g, '(videoCurrentTime - syncOffset + manualSyncOffset) >= wordObj.start');
code = code.replace(/videoCurrentTime - syncOffset <= wordObj\.end/g, '(videoCurrentTime - syncOffset + manualSyncOffset) <= wordObj.end');

fs.writeFileSync('src/App.tsx', code);
