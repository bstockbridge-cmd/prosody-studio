import Groq from "groq-sdk";
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
async function main() {
  const chatCompletion = await groq.chat.completions.create({
    model: "qwen/qwen3.6-27b",
    messages: [{ role: "user", content: "Hello, write a short sentence about cats." }],
    temperature: 0.7,
    max_tokens: 250
  });
  console.log(chatCompletion.choices[0].message.content);
}
main();
