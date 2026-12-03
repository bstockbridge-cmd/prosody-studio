const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const alignFn = `
function alignPrompterChunks(originalWords: any[], formattedText: string) {
    const paragraphs = formattedText.split(/\\n\\s*\\n/);
    let origIdx = 0;
    
    const newChunks = [];
    
    for (const p of paragraphs) {
        const fmtTokens = p.trim().split(/\\s+/).filter(Boolean);
        if (fmtTokens.length === 0) continue;
        
        const chunkWords = [];
        let f = 0;
        
        while (origIdx < originalWords.length && f < fmtTokens.length) {
            const oWord = originalWords[origIdx];
            const oClean = oWord.text.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            const fClean = fmtTokens[f].replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            
            if (!oClean) { 
                chunkWords.push({ ...oWord });
                origIdx++;
                continue;
            }
            
            if (oClean === fClean || fClean.includes(oClean) || oClean.includes(fClean)) {
                chunkWords.push({ ...oWord, text: fmtTokens[f] });
                origIdx++;
                f++;
            } else {
                let recovered = false;
                for(let lookAhead=1; lookAhead<3; lookAhead++) {
                    if (f + lookAhead < fmtTokens.length) {
                        const fLook = fmtTokens[f + lookAhead].replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                        if (oClean === fLook) {
                            f += lookAhead;
                            chunkWords.push({ ...oWord, text: fmtTokens[f] });
                            origIdx++;
                            f++;
                            recovered = true;
                            break;
                        }
                    }
                }
                if (!recovered) {
                   chunkWords.push({ ...oWord });
                   origIdx++;
                }
            }
        }
        
        if (chunkWords.length > 0) {
            newChunks.push({ type: 'text', words: chunkWords });
            newChunks.push({ type: 'empty_line' });
        }
    }
    
    if (origIdx < originalWords.length) {
        const remaining = [];
        while (origIdx < originalWords.length) {
            remaining.push(originalWords[origIdx]);
            origIdx++;
        }
        if (remaining.length > 0) {
           newChunks.push({ type: 'text', words: remaining });
        }
    }
    
    return newChunks;
}
`;

code = code.replace(`const ytOpts = { width: "100%", height: "100%", playerVars: { autoplay: 0 } };`, `const ytOpts = { width: "100%", height: "100%", playerVars: { autoplay: 0 } };\n` + alignFn);
fs.writeFileSync('src/App.tsx', code);
