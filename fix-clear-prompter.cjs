const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

code = code.replace(/setParsedChunks\(chunks\);/g, 'setParsedChunks(chunks);\nsetPrompterChunks(null);');
code = code.replace(/setParsedChunks\(chunksToUse\);/g, 'setParsedChunks(chunksToUse);\nsetPrompterChunks(null);');
code = code.replace(/setParsedChunks\(\[\]\);/g, 'setParsedChunks([]);\nsetPrompterChunks(null);');

fs.writeFileSync('src/App.tsx', code);
