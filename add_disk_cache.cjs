const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const target1 = `const transcriptCache = new Map<string, { transcript: any, isPreformatted: boolean }>();`;
const target2 = `const transcriptCache = new Map<string, { transcript: any, isPreformatted: boolean }>();
const CACHE_FILE = path.join(os.tmpdir(), 'transcript_cache.json');

// Load cache from disk if it exists
if (fs.existsSync(CACHE_FILE)) {
  try {
    const data = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    for (const [k, v] of Object.entries(data)) {
      transcriptCache.set(k, v as any);
    }
    console.log(\`[Info] Loaded \${transcriptCache.size} transcripts from disk cache.\`);
  } catch(e) {}
}

function saveCacheToDisk() {
  try {
    const obj = Object.fromEntries(transcriptCache.entries());
    fs.writeFileSync(CACHE_FILE, JSON.stringify(obj));
  } catch(e) {}
}`;

code = code.replace(target1, target2);

code = code.replace(
  'const result = { transcript, isPreformatted: true }; transcriptCache.set(videoId, result); return res.json(result);',
  'const result = { transcript, isPreformatted: true }; transcriptCache.set(videoId, result); saveCacheToDisk(); return res.json(result);'
);

code = code.replace(
  'const result = { transcript, isPreformatted: false }; transcriptCache.set(videoId, result); res.json(result);',
  'const result = { transcript, isPreformatted: false }; transcriptCache.set(videoId, result); saveCacheToDisk(); res.json(result);'
);

fs.writeFileSync('server.ts', code);
