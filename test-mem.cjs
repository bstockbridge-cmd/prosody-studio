const TextToIpa = require('text-to-ipa');
const v8 = require('v8');
console.log("Before:", Math.round(process.memoryUsage().rss / 1024 / 1024), "MB");
TextToIpa.loadDict();
console.log("After:", Math.round(process.memoryUsage().rss / 1024 / 1024), "MB");
