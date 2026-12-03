const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

if (!code.includes('const [prompterVersion')) {
  code = code.replace(
    'const [prompterChunks, setPrompterChunks] = useState<any[] | null>(null);',
    'const [prompterChunks, setPrompterChunks] = useState<any[] | null>(null);\n  const [prompterVersion, setPrompterVersion] = useState(0);'
  );
  
  code = code.replace(
    'setPrompterChunks(cleanChunks);',
    'setPrompterChunks(cleanChunks);\n      setPrompterVersion(v => v + 1);'
  );
  
  code = code.replace(
    'setPrompterChunks(null);',
    'setPrompterChunks(null);\n      setPrompterVersion(v => v + 1);'
  );

  code = code.replace(
    '<div \n              className="max-w-4xl mx-auto font-serif',
    '<div \n              key={prompterVersion}\n              className="max-w-4xl mx-auto font-serif'
  );

  fs.writeFileSync('src/App.tsx', code);
}
