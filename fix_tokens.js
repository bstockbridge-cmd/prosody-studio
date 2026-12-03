import fs from 'fs';
let content = fs.readFileSync('server.ts', 'utf8');

content = content.replace(/max_tokens: 8192/g, 'max_tokens: 4096');

fs.writeFileSync('server.ts', content);
