import fs from 'fs';
let content = fs.readFileSync('src/App.tsx', 'utf8');

// Replace the absolute translation with a negative margin for html2canvas compatibility
content = content.replace(
  /className="absolute top-\[85%\] left-1\/2 -translate-x-\[30%\] pt-0\.5 flex flex-col items-center justify-start z-1 cursor-pointer hover:scale-110 transition-transform"/,
  'className="absolute top-[85%] left-1/2 ml-[-10px] pt-0.5 flex flex-col items-center justify-start z-1 cursor-pointer hover:scale-110 transition-transform"'
);

fs.writeFileSync('src/App.tsx', content);
