import Groq from "groq-sdk";
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
async function main() {
  const prompt = `Generate a single short 3-4 sentence paragraph for English pronunciation practice. 
The scenario/topic should be: "a funny conversation at a coffee shop about a cat that knows how to open doors".

The paragraph must contain natural opportunities for connected speech:
- Consonant to vowel linking (e.g., 'aim to', 'go over', 'finish by', 'keep it')
- Linking /w/ sounds (between words like 'go out', 'who is', 'blue ink', 'you are')
- Linking /j/ sounds (between words like 'my office', 'three o'clock', 'she asks', 'day in')

CRITICAL STYLE RULES:
1. Do NOT start with cliché or overused phrases like "I'm going out to meet a potential client" or "Can I make an appointment". Use unique, fresh, and varied sentence starters.
2. The tone should match the scenario: if professional (No), keep it realistic for business; if creative/casual (Yes), make it engaging, lively, humorous, or cozy depending on the topic.
3. Return ONLY the text paragraph, with absolutely no extra formatting, introduction, markdown, quotes, or commentary.`;

  const chatCompletion = await groq.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.7,
    max_tokens: 250
  });
  console.log(JSON.stringify(chatCompletion, null, 2));
}
main();
