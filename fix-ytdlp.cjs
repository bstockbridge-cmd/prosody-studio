const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const targetStr = `      try {\n        await execAsync(\`"\${ytDlpPath}" -f "bestaudio/best" -x --audio-format mp3 --audio-quality 9 --ffmpeg-location "\${ffmpeg}" -o "\${outputPath}" "\${url}"\`);\n        if (fs.existsSync(finalMp3Path)) {\n          downloadedSuccess = true;\n        }\n      } catch (err: any) {\n        console.log(\`[Info] Local yt-dlp download was blocked or failed: \${err.message || err}\`);\n      }`;

const repStr = `      if (!isYoutube) {
        try {
          await execAsync(\`"\${ytDlpPath}" -f "bestaudio/best" -x --audio-format mp3 --audio-quality 9 --ffmpeg-location "\${ffmpeg}" -o "\${outputPath}" "\${url}"\`);
          if (fs.existsSync(finalMp3Path)) {
            downloadedSuccess = true;
          }
        } catch (err: any) {
          console.log(\`[Info] Local yt-dlp download was blocked or failed: \${err.message || err}\`);
        }
      } else {
        console.log(\`[Info] Bypassing local yt-dlp for YouTube to avoid bot block.\`);
      }`;

code = code.replace(targetStr, repStr);
fs.writeFileSync('server.ts', code);
