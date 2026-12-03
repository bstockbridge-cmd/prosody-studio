const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const targetStr = `  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isTeleprompterMode && !isPracticing) return; 
      
      if (isPracticing && activeTedTalk && !isTeleprompterMode) {`;

const replacementStr = `  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target && e.target.isContentEditable) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (!isTeleprompterMode && !isPracticing) return; 
      
      if (isPracticing && activeTedTalk && !isTeleprompterMode) {`;

code = code.replace(targetStr, replacementStr);

const targetStr2 = `      if (isTeleprompterMode) {
        if (e.code === 'Space') {`;
const replacementStr2 = `      if (isTeleprompterMode) {
        if (e.code === 'Space' && (!e.target || !e.target.isContentEditable)) {`;

code = code.replace(targetStr2, replacementStr2);

fs.writeFileSync('src/App.tsx', code);
