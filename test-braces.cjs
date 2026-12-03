const fs = require('fs');
const code = fs.readFileSync('server.ts', 'utf8');
let depth = 0;
const lines = code.split('\n');
for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (let j = 0; j < line.length; j++) {
        if (line[j] === '{') depth++;
        if (line[j] === '}') depth--;
    }
    if (depth < 0) {
        console.log(`Unmatched } at line ${i+1}`);
        process.exit(1);
    }
}
console.log(`Final depth: ${depth}`);
