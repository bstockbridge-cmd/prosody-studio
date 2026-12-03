import fs from 'fs';
let content = fs.readFileSync('server.ts', 'utf8');

content = content.replace(/model: "openai\/gpt-oss-120b",\n\s*temperature: 0.1\n\s*}\);/g, 'model: "openai/gpt-oss-120b",\n         temperature: 0.1,\n         max_tokens: 8192\n      });');

fs.writeFileSync('server.ts', content);
