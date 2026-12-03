const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const targetStr = `  // Vite middleware for development`;
const replacementStr = `  app.post("/api/format-transcript", express.json(), async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) return res.status(400).json({ error: "Missing text" });
      
      const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
      const prompt = \`You are an expert editor. Please add proper punctuation (periods, commas, question marks) and natural paragraph breaks (blank lines) to the following transcript. DO NOT change, add, or remove ANY words. Only alter the casing and punctuation.\\n\\nTranscript:\\n\${text}\`;
      
      const chatCompletion = await groq.chat.completions.create({
         messages: [{ role: "user", content: prompt }],
         model: "llama-3.3-70b-versatile",
         temperature: 0.1
      });
      
      res.json({ formattedText: chatCompletion.choices[0].message?.content });
    } catch(err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Vite middleware for development`;

code = code.replace(targetStr, replacementStr);
fs.writeFileSync('server.ts', code);
