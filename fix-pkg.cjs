const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

const devDeps = [
  "@capacitor/cli",
  "@types/express",
  "@types/node",
  "autoprefixer",
  "esbuild",
  "tailwindcss",
  "tsx",
  "typescript",
  "vite"
];

pkg.devDependencies = pkg.devDependencies || {};
for (const dep of devDeps) {
  if (pkg.dependencies[dep]) {
    pkg.devDependencies[dep] = pkg.dependencies[dep];
    delete pkg.dependencies[dep];
  }
}

fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2));
