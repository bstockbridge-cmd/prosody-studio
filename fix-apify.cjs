const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

// replace the apify fallback block
const startStr = '        job.progress = "Using Apify cloud transcriber to bypass IP block (takes 1-2 mins)...";\n        jobs.set(jobId, { ...job });\n\n        console.log(`[Info] Using Apify LurkAPI YouTube Downloader fallback for ${url}`);';
const endStr = '          } catch (epicErr: any) {\n            console.log("[Info] Epicscrapers fallback had issues:", epicErr.message || epicErr);\n            throw new Error(`Failed to download audio. Both local download and Apify fallbacks failed. Last error: ${epicErr.message}`);\n          }\n        }';

const targetContent = code.substring(code.indexOf(startStr), code.indexOf(endStr) + endStr.length);

const replacement = `
        job.progress = "Using Apify cloud transcriber to bypass IP block (can take up to 4 mins)...";
        jobs.set(jobId, { ...job });

        console.log(\`[Info] Using Apify Epicscrapers YouTube Downloader fallback for \${url}\`);
        try {
          const client = new ApifyClient({
            token: process.env.APIFY_API_TOKEN,
          });
          const run = await client.actor("epicscrapers/youtube-audio-downloader").call({
            videoUrls: [url]
          });
          const { items } = await client.dataset(run.defaultDatasetId).listItems();
          if (items && items.length > 0) {
            const item = items[0];
            const rawAudioUrl = item.audioFileUrl || item.audio_url || item.audioUrl || item.fileUrl || item.downloadUrl;
            if (rawAudioUrl) {
              let audioUrl = rawAudioUrl as string;
              if (audioUrl.includes("api.apify.com") && !audioUrl.includes("token=")) {
                const separator = audioUrl.includes("?") ? "&" : "?";
                audioUrl = \`\${audioUrl}\${separator}token=\${process.env.APIFY_API_TOKEN}\`;
              }
              console.log(\`[Info] Downloading generated MP3 from Epicscrapers: \${audioUrl}\`);
              const response = await fetch(audioUrl);
              if (!response.ok) {
                throw new Error(\`Failed to download from Epicscrapers. HTTP status: \${response.status}\`);
              }
              const arrayBuffer = await response.arrayBuffer();
              fs.writeFileSync(finalMp3Path, Buffer.from(arrayBuffer));
              downloadedSuccess = true;
            } else {
              throw new Error("No download URL found in Epicscrapers dataset.");
            }
          } else {
            throw new Error("No items returned from Epicscrapers dataset.");
          }
        } catch (epicErr: any) {
          console.log("[Info] Epicscrapers fallback had issues:", epicErr.message || epicErr);
          throw new Error(\`Failed to download audio. Apify fallback failed. Last error: \${epicErr.message}\`);
        }
`;

code = code.replace(targetContent, replacement);
fs.writeFileSync('server.ts', code);
