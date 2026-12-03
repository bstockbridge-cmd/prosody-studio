import fs from 'fs';
let content = fs.readFileSync('server.ts', 'utf8');
content = content.replace(/max_tokens: 250/g, 'max_tokens: 2048');
fs.writeFileSync('server.ts', content);
