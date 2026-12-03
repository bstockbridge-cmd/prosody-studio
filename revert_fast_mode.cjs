const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

code = code.replace(/{(!activeTedTalk \|\| !activeTedTalk\.isFastMode) && \(<button /g, '<button ');
code = code.replace(/\{isControlsVisible && isLegendVisible && \(!activeTedTalk \|\| !activeTedTalk\.isFastMode\) && \(/g, '{isControlsVisible && isLegendVisible && (');
code = code.replace(/const isActive = activeTedTalk && !activeTedTalk\.isFastMode && currentTranscriptIndex === activeTranscriptIndex;/g, 'const isActive = activeTedTalk && currentTranscriptIndex === activeTranscriptIndex;');
code = code.replace(/\{activeTedTalk && !activeTedTalk\.isFastMode && \(/g, '{activeTedTalk && (');
code = code.replace(/onClick=\{\(\) => \(!activeTedTalk \|\| !activeTedTalk\.isFastMode\) \? handleWordClick\(wordObj\.index, chunkIndex\) : undefined\}/g, 'onClick={() => handleWordClick(wordObj.index, chunkIndex)}');
code = code.replace(/const isWordActive = isActive && !activeTedTalk\.isFastMode && wordObj\.start !== undefined && wordObj\.end !== undefined/g, 'const isWordActive = isActive && wordObj.start !== undefined && wordObj.end !== undefined');

fs.writeFileSync('src/App.tsx', code);
console.log("Reverted fast mode restrictions");
