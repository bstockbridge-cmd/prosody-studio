const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

code = code.replace(/key=\{activeTedTalk\.id \+ \(isPracticing \? '1' : '0'\)\}/g, 'key={activeTedTalk.id}');
code = code.replace(/key=\{activeTedTalk\.videoId \+ \(isPracticing \? '1' : '0'\)\}/g, 'key={activeTedTalk.videoId}');

fs.writeFileSync('src/App.tsx', code);
console.log("Reverted keys");
