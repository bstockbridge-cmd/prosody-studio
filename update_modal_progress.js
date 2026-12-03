import fs from 'fs';
let content = fs.readFileSync('src/App.tsx', 'utf8');

// Replace the current setModalConfig with updating the message as well
content = content.replace(
  /setModalConfig\(prev => \(\{ \.\.\.prev, confirmText: `Generating \(\$\{currentBlockIndex\}\/\$\{blocks\.length\}\)\.\.\.` \}\)\);/g,
  `setModalConfig(prev => ({ ...prev, confirmText: \`Generating (\${currentBlockIndex}/\${blocks.length})...\`, message: \`Saving a full video script with multiple pages to PDF can take a significant amount of time.\\n\\nProcessing paragraph \${currentBlockIndex} of \${blocks.length}... Please leave this tab open.\` }));`
);

fs.writeFileSync('src/App.tsx', content);
