const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const formatFn = `
  const handleFormatPrompter = async () => {
    setIsFormattingPrompter(true);
    try {
      const allWords: any[] = [];
      parsedChunks.forEach((c: any) => {
        if (c.type === 'text' && c.words) {
          allWords.push(...c.words);
        }
      });
      const textToFormat = allWords.map(w => w.text).join(' ');
      
      const res = await fetch('/api/format-transcript', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToFormat })
      });
      if (!res.ok) throw new Error('Failed to format');
      const data = await res.json();
      
      const newChunks = alignPrompterChunks(allWords, data.formattedText);
      setPrompterChunks(newChunks);
    } catch (e) {
      console.error(e);
      alert('Failed to format text for prompter.');
    } finally {
      setIsFormattingPrompter(false);
    }
  };
`;

code = code.replace(`  const handleWordClick = (index, chunkIndex) => {`, formatFn + '\n  const handleWordClick = (index, chunkIndex) => {');
fs.writeFileSync('src/App.tsx', code);
