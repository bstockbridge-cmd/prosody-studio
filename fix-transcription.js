const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');
code = code.replace(/let transcription;\n\s+try \{/, 'try {');
fs.writeFileSync('server.ts', code);
