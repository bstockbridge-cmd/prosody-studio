const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const target1 = `const analysisCache = new Map<string, string>();`;
const target2 = `const analysisCache = new Map<string, string>();
const ANALYSIS_CACHE_FILE = path.join(os.tmpdir(), 'analysis_cache.json');

if (fs.existsSync(ANALYSIS_CACHE_FILE)) {
  try {
    const data = JSON.parse(fs.readFileSync(ANALYSIS_CACHE_FILE, 'utf8'));
    for (const [k, v] of Object.entries(data.analysisCache || {})) {
      analysisCache.set(k, v as string);
    }
    for (const [k, v] of Object.entries(data.jobs || {})) {
      jobs.set(k, v as AnalysisJob);
    }
    console.log(\`[Info] Loaded \${analysisCache.size} analysis jobs from disk cache.\`);
  } catch(e) {}
}

function saveAnalysisCacheToDisk() {
  try {
    const obj = {
      analysisCache: Object.fromEntries(analysisCache.entries()),
      jobs: Object.fromEntries(jobs.entries())
    };
    fs.writeFileSync(ANALYSIS_CACHE_FILE, JSON.stringify(obj));
  } catch(e) {}
}`;

code = code.replace(target1, target2);

// Make sure we save the analysis cache whenever the job completes.
// It's in the background, we can just save it whenever we set progress or status to complete.
// A simple way is to use setInterval in server to save it periodically if jobs changed, but we can also just save on job completion.

fs.writeFileSync('server.ts', code);
