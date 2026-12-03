const code = `
  app.post("/api/format-transcript", express.json(), async (req, res) => {
    try {
       const { text } = req.body;
       const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
       const prompt = \`You are an expert editor. Please add proper punctuation (periods, commas, question marks) and natural paragraph breaks (blank lines) to the following transcript. DO NOT change, add, or remove ANY words. Only alter the casing and punctuation.\\n\\nTranscript:\\n\${text}\`;
       
       const chatCompletion = await groq.chat.completions.create({
          messages: [{ role: "user", content: prompt }],
          model: "llama-3.3-70b-versatile",
          temperature: 0.2
       });
       
       res.json({ formattedText: chatCompletion.choices[0].message?.content });
    } catch(err) {
       res.status(500).json({ error: err.message });
    }
  });
`;
