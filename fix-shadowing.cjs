const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

code = code.replace(/const totalDuration = await getAudioDuration\(finalMp3Path\);/, 'totalDuration = await getAudioDuration(finalMp3Path);');

fs.writeFileSync('server.ts', code);
