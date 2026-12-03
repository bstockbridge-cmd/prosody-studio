const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const cacheDeclaration = `const jobs = new Map<string, AnalysisJob>();
const transcriptCache = new Map<string, { transcript: any, isPreformatted: boolean }>();`;

code = code.replace('const jobs = new Map<string, AnalysisJob>();', cacheDeclaration);

const transcriptApiStart = `  app.get("/api/transcript", async (req, res) => {
    const videoId = req.query.videoId as string;
    if (!videoId) {
      return res.status(400).json({ error: "Missing videoId or URL" });
    }
    
    if (transcriptCache.has(videoId)) {
      console.log(\`[Info] Serving transcript for \${videoId} from cache\`);
      return res.json(transcriptCache.get(videoId));
    }
`;

code = code.replace(`  app.get("/api/transcript", async (req, res) => {
    const videoId = req.query.videoId as string;
    if (!videoId) {
      return res.status(400).json({ error: "Missing videoId or URL" });
    }
`, transcriptApiStart);


// To save to cache:
// return res.json({ transcript, isPreformatted: true });
// -> const result = { transcript, isPreformatted: true }; transcriptCache.set(videoId, result); return res.json(result);

code = code.replace(
  'return res.json({ transcript, isPreformatted: true });',
  'const result = { transcript, isPreformatted: true }; transcriptCache.set(videoId, result); return res.json(result);'
);

code = code.replace(
  'res.json({ transcript, isPreformatted: false });',
  'const result = { transcript, isPreformatted: false }; transcriptCache.set(videoId, result); res.json(result);'
);

fs.writeFileSync('server.ts', code);
