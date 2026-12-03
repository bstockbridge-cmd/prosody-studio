const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const targetStr = `  const [parsedChunks, setParsedChunks] = useState([]);\n  const [totalWords, setTotalWords] = useState(0);`;
const replacementStr = `  const [parsedChunks, setParsedChunks] = useState([]);\n  const [prompterChunks, setPrompterChunks] = useState<any[] | null>(null);\n  const [isFormattingPrompter, setIsFormattingPrompter] = useState(false);\n  const [totalWords, setTotalWords] = useState(0);`;

code = code.replace(targetStr, replacementStr);
fs.writeFileSync('src/App.tsx', code);
