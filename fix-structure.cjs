const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

// I need to add a closing brace `}` before `job.status = "ipa";` to close the `else {` block from line 132.
code = code.replace(
  '    job.status = "ipa";',
  '    }\n\n    job.status = "ipa";'
);

fs.writeFileSync('server.ts', code);
