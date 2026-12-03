import fs from 'fs';
let content = fs.readFileSync('server.ts', 'utf8');

// The one I already updated to 2048
content = content.replace(/max_tokens: 2048/g, 'max_tokens: 8192');

// Add max_tokens to others
content = content.replace(/model: "openai\/gpt-oss-120b",\s+temperature: 0.1,/g, 'model: "openai/gpt-oss-120b",\n             temperature: 0.1,\n             max_tokens: 8192,');

content = content.replace(/model: "openai\/gpt-oss-120b",\s+temperature: 0.0,/g, 'model: "openai/gpt-oss-120b",\n        temperature: 0.0,\n        max_tokens: 8192,');

fs.writeFileSync('server.ts', content);
