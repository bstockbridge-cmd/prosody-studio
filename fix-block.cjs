const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

code = code.replace(
  '      }\n      }\n    // Enhance words with IPA',
  '      }\n    // Enhance words with IPA'
);

code = code.replace(
  '    job.status = "ipa";',
  '    }\n\n    job.status = "ipa";'
);

fs.writeFileSync('server.ts', code);
