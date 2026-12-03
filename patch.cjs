const fs = require('fs');

let code = fs.readFileSync('server.ts', 'utf8');

const injection = `
    let fastTranscription = null;
    let fastTotalDuration = 0;
    
    if (isYoutube) {
      try {
        job.progress = "Checking for existing Youtube transcript...";
        jobs.set(jobId, { ...job });
        const ytData = await YoutubeTranscript.fetchTranscript(url);
        console.log(\`[Info] Fast transcript extracted via YoutubeTranscript for \${url}\`);
        const segments = [];
        const words = [];
        for (const item of ytData) {
           const start = item.offset / 1000;
           const end = (item.offset + item.duration) / 1000;
           segments.push({ text: item.text, start, end });
           const tokens = item.text.split(/\\s+/).filter(w => w.trim().length > 0);
           const wordDur = (end - start) / Math.max(1, tokens.length);
           tokens.forEach((tok, i) => {
              words.push({ word: tok, start: start + i * wordDur, end: start + (i+1)*wordDur });
           });
        }
        
        let filteredSegments = segments;
        let filteredWords = words;
        
        if (typeof startTime === "number" && typeof duration === "number") {
           const endLimit = startTime + duration;
           filteredSegments = segments.filter(s => s.start >= startTime && s.start < endLimit);
           filteredWords = words.filter(w => w.start >= startTime && w.start < endLimit);
        }
        
        fastTranscription = { segments: filteredSegments, words: filteredWords };
        if (segments.length > 0) {
            fastTotalDuration = segments[segments.length - 1].end;
        }
      } catch (err) {
        console.log(\`[Info] YoutubeTranscript failed, falling back to download:\`, err.message || err);
      }
    }

    let transcription = null;
    let totalDuration = 0;

    if (fastTranscription) {
        transcription = fastTranscription;
        totalDuration = fastTotalDuration;
    } else {
`;

code = code.replace(
  'let downloadedSuccess = fs.existsSync(finalMp3Path);\n    const isYoutube = url.includes("youtube.com") || url.includes("youtu.be");\n\n    if (!downloadedSuccess) {',
  'let downloadedSuccess = fs.existsSync(finalMp3Path);\n    const isYoutube = url.includes("youtube.com") || url.includes("youtu.be");\n' + injection + '\n    if (!downloadedSuccess) {'
);

const closeInjection = `
    }
    // Enhance words with IPA
`;
code = code.replace(
  '    // Enhance words with IPA',
  closeInjection
);

fs.writeFileSync('server.ts', code);
