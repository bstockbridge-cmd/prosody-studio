const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const targetStr = `              {parsedChunks.map((chunk, chunkIndex) => {`;
const repStr = `              {(prompterChunks || parsedChunks).map((chunk, chunkIndex) => {`;

code = code.replace(targetStr, repStr);
fs.writeFileSync('src/App.tsx', code);
