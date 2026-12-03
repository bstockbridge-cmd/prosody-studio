const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

// 1. Remove alignPrompterChunks
code = code.replace(/function alignPrompterChunks[\s\S]*?return newChunks;\n}\n/, '');

// 2. Remove handleFormatPrompter
code = code.replace(/  const handleFormatPrompter = async \(\) => {[\s\S]*?  };\n/, '');

// 3. Remove AI Format button
const aiBtnStr = `              <button 
                onClick={handleFormatPrompter}
                disabled={isFormattingPrompter}
                className="px-4 py-2.5 bg-indigo-50 dark:bg-indigo-900/20 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900/50 rounded-xl font-bold transition-all text-sm flex items-center gap-2 disabled:opacity-50"
              >
                {isFormattingPrompter ? 'Formatting...' : '✨ AI Format'}
              </button>
`;
code = code.replace(aiBtnStr, '');

// 4. Remove isFormattingPrompter state
code = code.replace(/  const \[isFormattingPrompter, setIsFormattingPrompter\] = useState\(false\);\n/, '');

// 5. Add handlePrompterBlur
const blurFn = `
  const handlePrompterBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const root = e.currentTarget;
    const newChunks: any[] = [];
    let currentWords: any[] = [];

    const pushParagraph = () => {
      if (currentWords.length > 0) {
        newChunks.push({ type: 'text', words: currentWords });
        currentWords = [];
      }
    };

    const walk = (node: Node) => {
      if (node.nodeName === 'DIV' || node.nodeName === 'P') {
        pushParagraph();
        if (node.textContent?.trim() === '' || (node.childNodes.length === 1 && node.childNodes[0].nodeName === 'BR')) {
          newChunks.push({ type: 'empty_line' });
        }
        node.childNodes.forEach(walk);
        pushParagraph();
        return;
      }

      if (node.nodeName === 'BR') {
        pushParagraph();
        newChunks.push({ type: 'empty_line' });
        return;
      }

      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        if (el.hasAttribute('data-word-index')) {
          const index = parseInt(el.getAttribute('data-word-index') || '-1', 10);
          
          let text = "";
          el.childNodes.forEach(c => {
            if (c.nodeType === Node.TEXT_NODE) {
              text += c.textContent;
            } else if (c.nodeType === Node.ELEMENT_NODE && !(c as HTMLElement).hasAttribute('data-ignore')) {
              text += c.textContent;
            }
          });
          
          text = text.trim();
          if (text) {
            const parts = text.split(/\\s+/);
            parts.forEach((p, i) => {
              currentWords.push({ index: i === 0 ? index : -1, text: p });
            });
          }
          return;
        }

        if (el.hasAttribute('data-space-span') || el.hasAttribute('data-ignore')) {
          return;
        }
      }

      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.trim();
        if (text) {
          const parts = text.split(/\\s+/);
          parts.forEach(p => {
            currentWords.push({ index: -1, text: p });
          });
        }
        return;
      }

      if (node.childNodes) {
        node.childNodes.forEach(walk);
      }
    };

    root.childNodes.forEach(walk);
    pushParagraph();

    const cleanChunks: any[] = [];
    let lastWasEmpty = true;
    
    for (const c of newChunks) {
      if (c.type === 'empty_line') {
        if (!lastWasEmpty) {
          cleanChunks.push(c);
          lastWasEmpty = true;
        }
      } else if (c.type === 'text' && c.words.length > 0) {
        cleanChunks.push(c);
        lastWasEmpty = false;
      }
    }
    
    if (cleanChunks.length > 0 && cleanChunks[cleanChunks.length - 1].type === 'empty_line') {
      cleanChunks.pop();
    }

    if (cleanChunks.length > 0) {
      setPrompterChunks(cleanChunks);
    } else {
      setPrompterChunks(null);
    }
  };
`;

code = code.replace(`  const handleWordClick = (index, chunkIndex) => {`, blurFn + `\n  const handleWordClick = (index, chunkIndex) => {`);

fs.writeFileSync('src/App.tsx', code);
