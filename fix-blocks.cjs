const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

// 1. Remove the extra `}` before `// Enhance words with IPA`
code = code.replace(
  /      \} catch \(err\) \{\n         console\.log\(`\[Info\] Llama IPA generation bypassed or had issue\. Falling back to local phonetic mapping\. \(Message: \$\{\(err as any\)\.message \|\| err\}\)`\);\n      \}\n      \}\n    \/\/ Enhance words with IPA/,
  '      } catch (err) {\n         console.log(`[Info] Llama IPA generation bypassed or had issue. Falling back to local phonetic mapping. (Message: ${(err as any).message || err})`);\n      }\n    // Enhance words with IPA'
);

// 2. Remove the extra `}` before `job.status = "ipa";` which I just added in the previous script!
code = code.replace(
  /    \}\n\n    job\.status = "ipa";/,
  '    job.status = "ipa";'
);

// 3. Make sure the `else {` correctly closes AFTER the `isChunked` section (which is part of the Groq fallback logic).
// Wait, `isChunked` logic is only needed for the fallback logic where we extracted `chunkMp3Path`!
code = code.replace(
  /    \/\/ Shift timestamps if chunked\n    if \(isChunked\) \{\n      const start = startTime as number;\n      if \(transcription\.words\) \{\n        transcription\.words = transcription\.words\.map\(\(w: any\) => \(\{\n          \.\.\.w,\n          start: w\.start \+ start,\n          end: w\.end \+ start\n        \}\)\);\n      \}\n      if \(transcription\.segments\) \{\n        transcription\.segments = transcription\.segments\.map\(\(s: any\) => \(\{\n          \.\.\.s,\n          start: s\.start \+ start,\n          end: s\.end \+ start\n        \}\)\);\n      \}\n    \}\n    \}/,
  '    // Shift timestamps if chunked\n    if (isChunked) {\n      const start = startTime as number;\n      if (transcription.words) {\n        transcription.words = transcription.words.map((w: any) => ({\n          ...w,\n          start: w.start + start,\n          end: w.end + start\n        }));\n      }\n      if (transcription.segments) {\n        transcription.segments = transcription.segments.map((s: any) => ({\n          ...s,\n          start: s.start + start,\n          end: s.end + start\n        }));\n      }\n    }\n    }' // Wait, this `}` is the end of the `else` block!
);

fs.writeFileSync('server.ts', code);
