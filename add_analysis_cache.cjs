const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const cacheDeclaration = `const jobs = new Map<string, AnalysisJob>();
const analysisCache = new Map<string, string>();
const transcriptCache = new Map<string, { transcript: any, isPreformatted: boolean }>();`;

code = code.replace(/const jobs = new Map<string, AnalysisJob>\(\);\nconst transcriptCache = new Map<string, \{ transcript: any, isPreformatted: boolean \}>\(\);/, cacheDeclaration);

const jobCreationStr = `    const jobId = crypto.randomUUID();
    jobs.set(jobId, { status: "pending", progress: "Queueing audio analysis...", createdAt: Date.now() });

    const parsedStart = typeof startTime === "number" ? startTime : undefined;
    const parsedDuration = typeof duration === "number" ? duration : undefined;

    // Run in the background
    runAudioAnalysis(jobId, url, parsedStart, parsedDuration).catch((err) => {
      console.log(\`[Info] Unhandled background state on job \${jobId}:\`, err.message || err);
    });

    res.json({ jobId });`;

const newJobCreationStr = `    const parsedStart = typeof startTime === "number" ? startTime : undefined;
    const parsedDuration = typeof duration === "number" ? duration : undefined;
    
    const cacheKey = \`\${url}_\${parsedStart}_\${parsedDuration}\`;
    if (analysisCache.has(cacheKey)) {
      const existingJobId = analysisCache.get(cacheKey)!;
      const existingJob = jobs.get(existingJobId);
      // Only serve from cache if it's not failed
      if (existingJob && existingJob.status !== 'failed') {
        console.log(\`[Info] Serving analyze-audio job \${existingJobId} from cache for \${cacheKey}\`);
        return res.json({ jobId: existingJobId });
      }
    }

    const jobId = crypto.randomUUID();
    jobs.set(jobId, { status: "pending", progress: "Queueing audio analysis...", createdAt: Date.now() });
    analysisCache.set(cacheKey, jobId);

    // Run in the background
    runAudioAnalysis(jobId, url, parsedStart, parsedDuration).catch((err) => {
      console.log(\`[Info] Unhandled background state on job \${jobId}:\`, err.message || err);
      // On failure, maybe delete from cache so it can be retried?
      // Wait, we handle failure check above
    });

    res.json({ jobId });`;

code = code.replace(jobCreationStr, newJobCreationStr);

fs.writeFileSync('server.ts', code);
