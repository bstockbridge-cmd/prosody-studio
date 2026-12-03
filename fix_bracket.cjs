const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');
code = code.replace(
  '           throw new Error("Subtitle file not found after yt-dlp execution.");\n        }\n      }',
  '           throw new Error("Subtitle file not found after yt-dlp execution.");\n        }\n        }\n      }'
);
fs.writeFileSync('server.ts', code);
