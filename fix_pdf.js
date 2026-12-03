import fs from 'fs';
let content = fs.readFileSync('src/App.tsx', 'utf8');

content = content.replace(
  /const \[isGeneratingPDF, setIsGeneratingPDF\] = useState\(false\);/,
  `const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [pdfProgress, setPdfProgress] = useState({ current: 0, total: 0 });`
);

content = content.replace(
  /setIsGeneratingPDF\(true\);/,
  `setIsGeneratingPDF(true);
    setPdfProgress({ current: 0, total: 0 });`
);

content = content.replace(
  /for \(const block of blocks\) {/,
  `let currentBlockIndex = 0;
      setPdfProgress({ current: 0, total: blocks.length });
      for (const block of blocks) {
        currentBlockIndex++;
        setPdfProgress({ current: currentBlockIndex, total: blocks.length });
        
        // Give UI a chance to update progress
        await new Promise(resolve => setTimeout(resolve, 10));
        `
);

content = content.replace(
  /{isGeneratingPDF \? "Saving..." : "Save PDF"}/,
  `{isGeneratingPDF ? (pdfProgress.total > 0 ? \`Saving (\${pdfProgress.current}/\${pdfProgress.total})...\` : "Saving...") : "Save PDF"}`
);

fs.writeFileSync('src/App.tsx', content);
