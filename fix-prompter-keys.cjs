const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const targetStr = `{chunk.words.map((wordObj) => (
                        <React.Fragment key={wordObj.index}>`;
const replacementStr = `{chunk.words.map((wordObj, wordIndex) => (
                        <React.Fragment key={\`\${chunkIndex}-\${wordIndex}\`}>`;

code = code.replace(targetStr, replacementStr);
fs.writeFileSync('src/App.tsx', code);
