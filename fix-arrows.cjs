const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const targetStr = `      if (isTeleprompterMode) {
        if (e.code === 'Space' && (!e.target || !e.target.isContentEditable)) {
          e.preventDefault(); 
          setIsPlaying(prev => !prev);
        } else if (e.code === 'ArrowUp') {
          e.preventDefault(); 
          setScrollSpeed(prev => Math.min(1.0, parseFloat((prev + 0.05).toFixed(2))));
        } else if (e.code === 'ArrowDown') {
          e.preventDefault(); 
          setScrollSpeed(prev => Math.max(0.1, parseFloat((prev - 0.05).toFixed(2))));
        }
      }`;

const replacementStr = `      if (isTeleprompterMode) {
        if (!e.target || !e.target.isContentEditable) {
          if (e.code === 'Space') {
            e.preventDefault(); 
            setIsPlaying(prev => !prev);
          } else if (e.code === 'ArrowUp') {
            e.preventDefault(); 
            setScrollSpeed(prev => Math.min(1.0, parseFloat((prev + 0.05).toFixed(2))));
          } else if (e.code === 'ArrowDown') {
            e.preventDefault(); 
            setScrollSpeed(prev => Math.max(0.1, parseFloat((prev - 0.05).toFixed(2))));
          }
        }
      }`;

code = code.replace(targetStr, replacementStr);
fs.writeFileSync('src/App.tsx', code);
