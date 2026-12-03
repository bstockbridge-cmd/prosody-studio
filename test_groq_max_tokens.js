import Groq from "groq-sdk";
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
async function main() {
  const prompt = `Generate a single short 3-4 sentence paragraph for English pronunciation practice. 
The scenario/topic should be: "a funny conversation at a coffee shop about a cat that knows how to open doors".

Return ONLY the text paragraph.`;

  const chatCompletion = await groq.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.7,
    max_tokens: 1024
  });
  console.log(chatCompletion.choices[0].message.content);
}
main();
