import Groq from "groq-sdk";
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
async function main() {
  const chatCompletion = await groq.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages: [{ role: "user", content: "Hello" }],
    temperature: 0.7,
    max_tokens: 250
  });
  console.log(JSON.stringify(chatCompletion, null, 2));
}
main();
