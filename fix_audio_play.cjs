const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

code = code.replace(/playVideo: \(\) => el\.play\(\),/g, 'playVideo: () => el.play().catch(e => console.log("audio play error", e)),');
code = code.replace(/playVideo: \(\) => \{\n                                    el\.play\(\);/g, 'playVideo: () => {\n                                    el.play().catch(e => console.log("audio play error", e));');

fs.writeFileSync('src/App.tsx', code);
console.log("Patched audio play");
