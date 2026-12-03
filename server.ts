import "dotenv/config";
import express from "express";
import path from "path";
import os from "os";
import ffmpeg from 'ffmpeg-static';
import ffprobe from 'ffprobe-static';

import { YoutubeTranscript } from "youtube-transcript";
import { ApifyClient } from "apify-client";
import { exec } from "child_process";
import util from "util";
import fs from "fs";
import crypto from "crypto";
import Groq, { toFile } from "groq-sdk";
import { GoogleGenAI } from "@google/genai";
import TextToIpa from "text-to-ipa";

const execAsync = util.promisify(exec);


try { TextToIpa.loadDict(); } catch (e) { console.error('Failed to load dict:', e); }

interface AnalysisJob {
  status: "pending" | "downloading" | "transcribing" | "ipa" | "completed" | "failed";
  progress?: string;
  result?: any;
  error?: string;
  createdAt: number;
}

const jobs = new Map<string, AnalysisJob>();
const analysisCache = new Map<string, string>();
const ANALYSIS_CACHE_FILE = path.join(os.tmpdir(), 'analysis_cache.json');

if (fs.existsSync(ANALYSIS_CACHE_FILE)) {
  try {
    const data = JSON.parse(fs.readFileSync(ANALYSIS_CACHE_FILE, 'utf8'));
    for (const [k, v] of Object.entries(data.analysisCache || {})) {
      analysisCache.set(k, v as string);
    }
    for (const [k, v] of Object.entries(data.jobs || {})) {
      jobs.set(k, v as AnalysisJob);
    }
    console.log(`[Info] Loaded ${analysisCache.size} analysis jobs from disk cache.`);
  } catch(e) {}
}

function saveAnalysisCacheToDisk() {
  try {
    const obj = {
      analysisCache: Object.fromEntries(analysisCache.entries()),
      jobs: Object.fromEntries(jobs.entries())
    };
    fs.writeFileSync(ANALYSIS_CACHE_FILE, JSON.stringify(obj));
  } catch(e) {}
}
const transcriptCache = new Map<string, { transcript: any, isPreformatted: boolean }>();
const CACHE_FILE = path.join(os.tmpdir(), 'transcript_cache.json');

// Load cache from disk if it exists
if (fs.existsSync(CACHE_FILE)) {
  try {
    const data = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    for (const [k, v] of Object.entries(data)) {
      transcriptCache.set(k, v as any);
    }
    console.log(`[Info] Loaded ${transcriptCache.size} transcripts from disk cache.`);
  } catch(e) {}
}

function saveCacheToDisk() {
  try {
    const obj = Object.fromEntries(transcriptCache.entries());
    fs.writeFileSync(CACHE_FILE, JSON.stringify(obj));
  } catch(e) {}
}

// Periodically clean up jobs older than 1 hour to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [jobId, job] of jobs.entries()) {
    if (now - job.createdAt > 3600000) {
      jobs.delete(jobId);
    }
  }
}, 600000); // run every 10 minutes

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

async function getAudioDuration(filePath: string): Promise<number> {
  try {
    const { stdout } = await execAsync(`${ffprobe.path} -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`);
    const val = parseFloat(stdout.trim());
    if (!isNaN(val)) return val;
  } catch (err) {
    console.log("[Info] ffprobe was unable to read duration:", err);
  }
  return 0;
}

async function runAudioAnalysis(jobId: string, url: string, startTime?: number, duration?: number) {
  const job = jobs.get(jobId);
  if (!job) return;

  try {
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const id = crypto.createHash('md5').update(url).digest('hex');
    const outputDir = path.join(os.tmpdir(), 'downloads');
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir);

    const outputPath = path.join(outputDir, `${id}.%(ext)s`);
    const finalMp3Path = path.join(outputDir, `${id}.mp3`);
    
    const ytDlpPath = path.join(os.tmpdir(), 'yt-dlp');
    if (!fs.existsSync(ytDlpPath)) {
        console.log("[Info] Downloading yt-dlp binary...");
        job.progress = "Downloading yt-dlp tool...";
        jobs.set(jobId, { ...job });
        try {
          await execAsync(`curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux -o "${ytDlpPath}" && chmod a+rx "${ytDlpPath}"`);
        } catch (e) {
          throw new Error("Failed to download yt-dlp binary. Please ensure it is present.");
        }
    }

    let downloadedSuccess = fs.existsSync(finalMp3Path);
    const isYoutube = url.includes("youtube.com") || url.includes("youtu.be");

    let fastTranscription = null;
    let fastTotalDuration = 0;
    
    if (isYoutube) {
      try {
        job.progress = "Checking for existing Youtube transcript...";
        jobs.set(jobId, { ...job });
        const ytData = await YoutubeTranscript.fetchTranscript(url);
        console.log(`[Info] Fast transcript extracted via YoutubeTranscript for ${url}`);
        const segments = [];
        const words = [];
        for (const item of ytData) {
           const start = item.offset / 1000;
           const end = (item.offset + item.duration) / 1000;
           segments.push({ text: item.text, start, end });
           const tokens = item.text.split(/\s+/).filter(w => w.trim().length > 0);
           const wordDur = (end - start) / Math.max(1, tokens.length);
           tokens.forEach((tok, i) => {
              words.push({ word: tok, start: start + i * wordDur, end: start + (i+1)*wordDur });
           });
        }
        
        let filteredSegments = segments;
        let filteredWords = words;
        
        if (typeof startTime === "number" && typeof duration === "number") {
           const endLimit = startTime + duration;
           filteredSegments = segments.filter(s => s.start >= startTime && s.start < endLimit);
           filteredWords = words.filter(w => w.start >= startTime && w.start < endLimit);
        }
        
        fastTranscription = { segments: filteredSegments, words: filteredWords };
        if (segments.length > 0) {
            fastTotalDuration = segments[segments.length - 1].end;
        }
      } catch (err) {
        console.log(`[Info] YoutubeTranscript was unsuccessful (${err.message || err}). Trying Apify fallback...`);
        if (process.env.APIFY_API_TOKEN) {
            try {
                const client = new ApifyClient({ token: process.env.APIFY_API_TOKEN });
                const run = await client.actor("faVsWy9VTSNVIhWpR").call({ videoUrl: url });
                const { items } = await client.dataset(run.defaultDatasetId).listItems();
                if (items && items.length > 0 && items[0].data) {
                    const ytData = (items[0] as any).data.map((item: any) => ({
                        offset: parseFloat(item.start) * 1000,
                        duration: parseFloat(item.dur) * 1000,
                        text: item.text
                    }));
                    console.log(`[Info] Fast transcript extracted via Apify for ${url}`);
                    const segments = [];
                    const words = [];
                    for (const item of ytData) {
                       const start = item.offset / 1000;
                       const end = (item.offset + item.duration) / 1000;
                       segments.push({ text: item.text, start, end });
                       const tokens = item.text.split(/\s+/).filter((w: string) => w.trim().length > 0);
                       const wordDur = (end - start) / Math.max(1, tokens.length);
                       tokens.forEach((tok: string, i: number) => {
                          words.push({ word: tok, start: start + i * wordDur, end: start + (i+1)*wordDur });
                       });
                    }
                    
                    let filteredSegments = segments;
                    let filteredWords = words;
                    
                    if (typeof startTime === "number" && typeof duration === "number") {
                       const endLimit = startTime + duration;
                       filteredSegments = segments.filter((s: any) => s.start >= startTime && s.start < endLimit);
                       filteredWords = words.filter((w: any) => w.start >= startTime && w.start < endLimit);
                    }
                    
                    fastTranscription = { segments: filteredSegments, words: filteredWords };
                    if (segments.length > 0) {
                        fastTotalDuration = segments[segments.length - 1].end;
                    }
                }
            } catch(apifyErr: any) {
                console.log(`[Info] Apify transcript fallback also failed: ${apifyErr.message}`);
            }
        }
      }
    }

    let transcription = null;
    let totalDuration = 0;

    if (fastTranscription) {
        transcription = fastTranscription;
        totalDuration = fastTotalDuration;
    } else {

    if (!downloadedSuccess) {
      job.status = "downloading";
      job.progress = isYoutube ? "Downloading high-quality audio from YouTube..." : "Downloading high-quality audio from TED...";
      jobs.set(jobId, { ...job });

      console.log(`[Info] Downloading audio for ${url}`);
      if (!isYoutube || !process.env.APIFY_API_TOKEN) {
        try {
          await execAsync(`"${ytDlpPath}" -f "bestaudio/best" -x --audio-format mp3 --audio-quality 9 --ffmpeg-location "${ffmpeg}" -o "${outputPath}" "${url}"`);
          if (fs.existsSync(finalMp3Path)) {
            downloadedSuccess = true;
          }
        } catch (err: any) {
          console.log(`[Info] Local yt-dlp download was blocked or unsuccessful: ${err.message || err}`);
        }
      } else {
        console.log(`[Info] Bypassing local yt-dlp for YouTube to avoid bot block.`);
      }

      if (!downloadedSuccess) {
        if (!isYoutube) {
          throw new Error("Failed to download audio from TED URL. Please ensure the URL is correct and public.");
        }

        if (!process.env.APIFY_API_TOKEN) {
          throw new Error("Local download blocked by YouTube, and APIFY_API_TOKEN is missing for cloud fallback.");
        }


        job.progress = "Using Apify cloud transcriber to bypass IP block (can take up to 4 mins)...";
        jobs.set(jobId, { ...job });

        console.log(`[Info] Using Apify Epicscrapers YouTube Downloader fallback for ${url}`);
        try {
          const client = new ApifyClient({
            token: process.env.APIFY_API_TOKEN,
          });
          const run = await client.actor("epicscrapers/youtube-audio-downloader").call({
            videoUrls: [url]
          });
          const { items } = await client.dataset(run.defaultDatasetId).listItems();
          if (items && items.length > 0) {
            const item = items[0];
            const rawAudioUrl = item.audioFileUrl || item.audio_url || item.audioUrl || item.fileUrl || item.downloadUrl;
            if (rawAudioUrl) {
              let audioUrl = rawAudioUrl as string;
              if (audioUrl.includes("api.apify.com") && !audioUrl.includes("token=")) {
                const separator = audioUrl.includes("?") ? "&" : "?";
                audioUrl = `${audioUrl}${separator}token=${process.env.APIFY_API_TOKEN}`;
              }
              console.log(`[Info] Downloading generated MP3 from Epicscrapers: ${audioUrl}`);
              const response = await fetch(audioUrl);
              if (!response.ok) {
                throw new Error(`Failed to download from Epicscrapers. HTTP status: ${response.status}`);
              }
              const arrayBuffer = await response.arrayBuffer();
              fs.writeFileSync(finalMp3Path, Buffer.from(arrayBuffer));
              downloadedSuccess = true;
            } else {
              throw new Error("No download URL found in Epicscrapers dataset.");
            }
          } else {
            throw new Error("No items returned from Epicscrapers dataset.");
          }
        } catch (epicErr: any) {
          console.log("[Info] Epicscrapers fallback had issues:", epicErr.message || epicErr);
          throw new Error(`Failed to download audio. Apify fallback failed. Last error: ${epicErr.message}`);
        }

      }
    }

    if (!fs.existsSync(finalMp3Path)) {
      throw new Error("Audio download completed but mp3 file not found.");
    }

    totalDuration = await getAudioDuration(finalMp3Path);

    let audioFileToTranscribe = finalMp3Path;
    let isChunked = typeof startTime === "number" && typeof duration === "number";
    let chunkMp3Path = "";

    if (isChunked) {
      const start = startTime as number;
      const dur = duration as number;
      const chunkId = `${id}_${start}_${dur}`;
      chunkMp3Path = path.join(outputDir, `${chunkId}.mp3`);
      
      job.status = "transcribing";
      job.progress = `Extracting audio chunk (${formatTime(start)} to ${formatTime(start + dur)})...`;
      jobs.set(jobId, { ...job });

      try {
        await execAsync(`"${ffmpeg}" -y -ss ${start} -t ${dur} -i "${finalMp3Path}" -acodec libmp3lame -b:a 128k "${chunkMp3Path}"`);
      } catch (ffmpegErr: any) {
        console.log(`[Info] ffmpeg copy was unsuccessful, attempting full re-encode for chunk: ${ffmpegErr.message}`);
        await execAsync(`"${ffmpeg}" -y -ss ${start} -t ${dur} -i "${finalMp3Path}" -acodec libmp3lame -aq 9 "${chunkMp3Path}"`);
      }

      if (!fs.existsSync(chunkMp3Path)) {
        throw new Error("Failed to extract sliced audio chunk.");
      }
      audioFileToTranscribe = chunkMp3Path;
    } else {
      job.status = "transcribing";
      job.progress = "Transcribing audio with Groq Whisper AI...";
      jobs.set(jobId, { ...job });
    }

    console.log(`[Info] Analyzing audio file with Groq Whisper: ${audioFileToTranscribe}`);
    try {
      transcription = await groq.audio.transcriptions.create({
        file: fs.createReadStream(audioFileToTranscribe),
        model: "whisper-large-v3-turbo",
        response_format: "verbose_json",
        timestamp_granularities: ["word", "segment"]
      });
    } catch (err: any) {
      console.log("[Info] Groq error:", err.message || err);
      if (chunkMp3Path && fs.existsSync(chunkMp3Path)) fs.unlinkSync(chunkMp3Path);
      throw new Error(`Failed to analyze audio with Groq API: ${err.message}`);
    }

    // Clean up temporary chunk file immediately
    if (chunkMp3Path && fs.existsSync(chunkMp3Path)) {
      try {
        fs.unlinkSync(chunkMp3Path);
      } catch (e) {
        // ignore
      }
    }

    if (!transcription || !transcription.words) {
      transcription = { words: [], segments: [] };
    }

    // Shift timestamps if chunked
    if (isChunked) {
      const start = startTime as number;
      if (transcription.words) {
        transcription.words = transcription.words.map((w: any) => ({
          ...w,
          start: w.start + start,
          end: w.end + start
        }));
      }
      if (transcription.segments) {
        transcription.segments = transcription.segments.map((s: any) => ({
          ...s,
          start: s.start + start,
          end: s.end + start
        }));
      }
    }

    }

    job.status = "ipa";
    job.progress = "Generating IPA phonetics via Llama AI...";
    jobs.set(jobId, { ...job });

    console.log(`[Info] Generating phonemes with Llama...`);
    const uniqueWords = Array.from(new Set(transcription.words.map((w: any) => w.word.replace(/[^a-zA-Z]/g, '').toLowerCase()).filter(Boolean)));
    
    let ipaMap: Record<string, string> = {};
    try {
       // Chunk the unique words into smaller batches to prevent max completion tokens reached error
       const chunkSize = 50;
       for (let i = 0; i < uniqueWords.length; i += chunkSize) {
          const wordBatch = uniqueWords.slice(i, i + chunkSize);
          const prompt = `Convert the following English words to IPA (International Phonetic Alphabet) notation. 
Return ONLY a valid JSON object where the keys are the words and the values are their IPA transcriptions (without slashes). Do not include any other text.

Words:
${JSON.stringify(wordBatch)}
`;
          const chatCompletion = await groq.chat.completions.create({
             messages: [{ role: "user", content: prompt }],
             model: "openai/gpt-oss-120b",
             temperature: 0.1,
             max_tokens: 4096,
             response_format: { type: "json_object" }
          });
          
          if (chatCompletion.choices[0].message?.content) {
             const batchMap = JSON.parse(chatCompletion.choices[0].message.content);
             for (const [key, val] of Object.entries(batchMap)) {
                ipaMap[key.toLowerCase()] = val as string;
               }
            }
         }
      } catch (err) {
         console.log(`[Info] Llama IPA generation bypassed or had issue. Falling back to local phonetic mapping. (Message: ${(err as any).message || err})`);
      }

  
    // Enhance words with IPA

      const words = transcription.words.map((w: any) => {
        let cleanWord = w.word.replace(/[^a-zA-Z]/g, '').toLowerCase();
        let phoneme = '';
        if (cleanWord) {
           if (ipaMap[cleanWord]) {
              phoneme = ipaMap[cleanWord];
           } else {
              const result = TextToIpa.lookup(cleanWord);
              if (result && !result.error && typeof result.text === 'string') {
                  phoneme = result.text.split(' OR ')[0];
              }
           }
        }
        return {
           text: w.word,
           start: w.start,
           end: w.end,
           phoneme: phoneme || ''
        };
      });

      // Group into paragraphs by segments
      let transcript: any[] = [];
      if (transcription.segments) {
         transcript = transcription.segments.map((s: any) => {
            const segmentWords = words.filter((w: any) => w.start >= s.start && w.start < s.end);
            return {
               time: s.start,
               text: s.text.trim(),
               words: segmentWords
            };
         });
      }

      let videoUrl = "";
      if (url.includes("ted.com")) {
        try {
          console.log(`[Info] Fetching direct TED video URL for ${url}`);
          const { stdout } = await execAsync(`"${ytDlpPath}" -g -f "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best" "${url}"`);
          if (stdout.trim()) {
            videoUrl = stdout.trim().split('\n')[0];
            console.log(`[Info] Successfully fetched TED video URL: ${videoUrl}`);
          }
        } catch (err) {
          console.log("[Info] Failed to fetch direct TED video URL:", err);
        }
      }

      job.status = "completed";
      job.progress = "Analysis complete!";
      job.result = {
         transcript,
         isGroqAnalyzed: true,
         ...(downloadedSuccess ? { audioUrl: `/downloads/${id}.mp3` } : {}),
         videoUrl,
         startTime,
         duration,
         totalDuration
      };
      jobs.set(jobId, { ...job });

  } catch (err: any) {
    console.log(`[Info] Job ${jobId} did not complete:`, err.message || err);
    job.status = "failed";
    job.error = err.message || "Unknown error during analysis";
    jobs.set(jobId, { ...job });
  }
}

const ALLOWED_TEXT_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
] as const;

const GEMINI_TEXT_MODELS = Array.from(
  new Set([
    ...(process.env.GEMINI_MODEL?.trim() ? [process.env.GEMINI_MODEL.trim()] : []),
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.1-flash-lite",
  ])
);

const GEMINI_STT_PLAIN_MODELS = [
  "gemini-3.5-transcribe",
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
] as const;

const GEMINI_COOLDOWN_MS = 45_000;
const geminiCooldownUntil = new Map<string, number>();

async function runGeminiGenerateContent(opts: {
  models: readonly string[];
  contents: any;
  config?: Record<string, any>;
}): Promise<{ text: string; modelUsed: string }> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const ai = new GoogleGenAI({ apiKey: geminiKey });
  const now = Date.now();
  const ready = opts.models.filter((m) => (geminiCooldownUntil.get(m) ?? 0) <= now);
  const candidates = ready.length > 0 ? ready : [...opts.models];

  let lastError: any = null;
  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: opts.contents,
        ...(opts.config ? { config: opts.config } : {}),
      });
      const text = stripThinkTags(response.text || "");
      if (text) {
        return { text, modelUsed: model };
      }
      lastError = new Error(`Empty response from ${model}`);
    } catch (err: any) {
      lastError = err;
      const status = err?.status || err?.statusCode;
      const msg = String(err?.message || "");
      const isQuotaOrDemand =
        status === 429 ||
        status === 503 ||
        msg.includes("RESOURCE_EXHAUSTED") ||
        msg.includes("UNAVAILABLE");
      const retryable = isQuotaOrDemand || status === 500 || status === 404 || status === 400 || !status;
      if (isQuotaOrDemand) {
        geminiCooldownUntil.set(model, Date.now() + GEMINI_COOLDOWN_MS);
      }
      console.warn(`[Gemini] ${model} failed (${status || msg}), trying next...`);
      if (!retryable) break;
    }
  }

  throw lastError || new Error("All Gemini 3.x models failed.");
}

function stripThinkTags(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

function extractJson<T = any>(raw: string): T {
  let cleaned = stripThinkTags(raw)
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const firstBracket = cleaned.indexOf("[");
    const startCandidates = [firstBrace, firstBracket].filter((i) => i !== -1);
    if (startCandidates.length > 0) {
      const start = Math.min(...startCandidates);
      const lastBrace = cleaned.lastIndexOf("}");
      const lastBracket = cleaned.lastIndexOf("]");
      const end = Math.max(lastBrace, lastBracket);
      if (end > start) {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      }
    }
    throw new Error("Model response did not contain valid JSON");
  }
}

type AiProvider = "auto" | "groq" | "gemini";

function normalizeProvider(raw: unknown): AiProvider {
  if (raw === "groq" || raw === "gemini") return raw;
  return "auto";
}

async function runTextPrompt(opts: {
  systemPrompt?: string;
  userPrompt: string;
  temperature?: number;
  jsonMode?: boolean;
  maxTokens?: number;
  provider?: AiProvider;
}): Promise<{ content: string; modelUsed: string }> {
  const provider = normalizeProvider(opts.provider);
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (provider === "groq" && !groqKey) {
    throw new Error("GROQ_API_KEY is not configured on the server.");
  }
  if (provider === "gemini" && !geminiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  if (!groqKey && !geminiKey) {
    throw new Error("API key is missing. Configure GROQ_API_KEY or GEMINI_API_KEY.");
  }

  let lastError: any = null;

  if (provider !== "gemini" && groqKey) {
    const groq = new Groq({ apiKey: groqKey });
    const messages: Array<{ role: "system" | "user"; content: string }> = [];
    if (opts.systemPrompt) {
      messages.push({ role: "system", content: opts.systemPrompt });
    }
    messages.push({ role: "user", content: opts.userPrompt });

    for (const model of ALLOWED_TEXT_MODELS) {
      try {
        const completion = await groq.chat.completions.create({
          model,
          messages,
          temperature: opts.temperature ?? 0.2,
          max_tokens: opts.maxTokens ?? 4096,
          ...(opts.jsonMode ? { response_format: { type: "json_object" as const } } : {}),
        });
        const content = stripThinkTags(completion.choices?.[0]?.message?.content || "");
        if (content) {
          return { content, modelUsed: model };
        }
      } catch (err: any) {
        lastError = err;
        const status = err?.status || err?.statusCode;
        const retryable = status === 429 || status === 404 || status === 502 || status === 503 || !status;
        console.warn(`[runTextPrompt] Groq model ${model} failed (${status || err?.message}), trying next...`);
        if (!retryable) break;
      }
    }
  }

  if (provider !== "groq" && geminiKey) {
    try {
      const combinedPrompt = opts.systemPrompt
        ? `${opts.systemPrompt}\n\n${opts.userPrompt}`
        : opts.userPrompt;
      const { text, modelUsed } = await runGeminiGenerateContent({
        models: GEMINI_TEXT_MODELS,
        contents: combinedPrompt,
        config: {
          temperature: opts.temperature ?? 0.2,
          ...(opts.jsonMode ? { responseMimeType: "application/json" } : {}),
        },
      });
      return { content: text, modelUsed };
    } catch (err: any) {
      lastError = err;
      console.error("[runTextPrompt] Gemini failed:", err?.message || err);
    }
  }

  throw lastError || new Error(`Requested AI provider (${provider}) failed.`);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // API routes FIRST
  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      apifyConfigured: Boolean(process.env.APIFY_API_TOKEN?.trim()),
      geminiModels: GEMINI_TEXT_MODELS,
      groqModels: ALLOWED_TEXT_MODELS,
    });
  });

  app.use("/downloads", express.static(path.join(os.tmpdir(), "downloads")));

  app.post("/api/analyze-audio", express.json(), async (req, res) => {
    let { url, startTime, duration } = req.body;
    if (!url) return res.status(400).json({ error: "Missing url" });

    // Clean up and normalize YouTube URL
    try {
      const urlObj = new URL(url);
      if (urlObj.hostname.includes("youtube.com")) {
        let v = urlObj.searchParams.get("v");
        if (!v && urlObj.pathname.startsWith("/shorts/")) {
            v = urlObj.pathname.replace("/shorts/", "").split("/")[0];
        }
        if (v) url = `https://www.youtube.com/watch?v=${v}`;
      } else if (urlObj.hostname.includes("youtu.be")) {
        const pathVal = urlObj.pathname.slice(1);
        if (pathVal) url = `https://www.youtube.com/watch?v=${pathVal}`;
      }
    } catch (e) {
      // ignore
    }

    if (!process.env.GROQ_API_KEY) {
      return res.status(400).json({ error: "GROQ_API_KEY environment variable is required." });
    }

    const parsedStart = typeof startTime === "number" ? startTime : undefined;
    const parsedDuration = typeof duration === "number" ? duration : undefined;
    
    const cacheKey = `${url}_${parsedStart}_${parsedDuration}`;
    if (analysisCache.has(cacheKey)) {
      const existingJobId = analysisCache.get(cacheKey)!;
      const existingJob = jobs.get(existingJobId);
      // Only serve from cache if it's not failed
      if (existingJob && existingJob.status !== 'failed') {
        console.log(`[Info] Serving analyze-audio job ${existingJobId} from cache for ${cacheKey}`);
        return res.json({ jobId: existingJobId });
      }
    }

    const jobId = crypto.randomUUID();
    jobs.set(jobId, { status: "pending", progress: "Queueing audio analysis...", createdAt: Date.now() });
    analysisCache.set(cacheKey, jobId);

    // Run in the background
    runAudioAnalysis(jobId, url, parsedStart, parsedDuration).catch((err) => {
      console.log(`[Info] Unhandled background state on job ${jobId}:`, err.message || err);
      // On failure, maybe delete from cache so it can be retried?
      // Wait, we handle failure check above
    });

    res.json({ jobId });
  });

  app.get("/api/analyze-audio/status/:jobId", (req, res) => {
    const { jobId } = req.params;
    const job = jobs.get(jobId);
    if (!job) {
      return res.status(404).json({ error: "Analysis job not found." });
    }
    res.json(job);
  });

  app.get("/api/transcript", async (req, res) => {
    const videoId = req.query.videoId as string;
    const providerRaw = ((req.query.provider as string) || "auto").toLowerCase();
    const provider = providerRaw === "apify" || providerRaw === "gemini" ? providerRaw : "auto";
    if (!videoId) {
      return res.status(400).json({ error: "Missing videoId or URL" });
    }

    const cacheKey = `${provider}:${videoId}`;
    if (transcriptCache.has(cacheKey)) {
      console.log(`[Info] Serving transcript for ${cacheKey} from cache`);
      return res.json(transcriptCache.get(cacheKey));
    }
    if (provider === "auto" && transcriptCache.has(videoId)) {
      console.log(`[Info] Serving legacy cached transcript for ${videoId}`);
      return res.json(transcriptCache.get(videoId));
    }

    const formatTedParagraphs = (rawText: string) => {
      let paragraphs = rawText.split("\n").filter((p) => p.trim());
      if (paragraphs.length > 0 && paragraphs.some((p) => p.length > 220)) {
        const refined: string[] = [];
        for (const p of paragraphs) {
          if (p.length > 220) {
            const sentences = p.match(/[^.!?]+[.!?]+["']?(?=\s|$)/g) || [p];
            let current = "";
            for (const s of sentences) {
              current += (current ? " " : "") + s.trim();
              if (current.length > 140) {
                refined.push(current);
                current = "";
              }
            }
            if (current) refined.push(current);
          } else {
            refined.push(p);
          }
        }
        paragraphs = refined;
      }
      return paragraphs.map((p, i) => ({ offset: i * 5000, text: p }));
    };

    try {
      // Explicit GEMINI YouTube multimodal transcription
      if (provider === "gemini") {
        const geminiKey = process.env.GEMINI_API_KEY?.trim();
        if (!geminiKey) {
          return res.status(400).json({ error: "GEMINI_API_KEY is not configured on the server." });
        }
        if (videoId.includes("ted.com")) {
          return res.status(400).json({
            error: "Gemini direct video import supports YouTube URLs. Switch to Apify or Groq for TED Talks.",
          });
        }
        const ytUrl = videoId.startsWith("http")
          ? videoId
          : `https://www.youtube.com/watch?v=${videoId}`;

        console.log(`[Info] Using Gemini 3.x (${GEMINI_TEXT_MODELS[0]}) to transcribe YouTube video: ${ytUrl}`);
        const { text: rawResponse, modelUsed } = await runGeminiGenerateContent({
          models: GEMINI_TEXT_MODELS,
          contents: [
            {
              fileData: {
                fileUri: ytUrl,
                mimeType: "video/mp4",
              },
            },
            {
              text: `Transcribe the spoken English speech in this video into short, bite-sized 1-sentence timestamped segments (about 15–30 words or 6–12 seconds each) for shadowing and looping practice.
Respond STRICTLY with valid JSON in this exact shape:
{
  "segments": [
    { "startSec": 0, "text": "..." }
  ]
}`,
            },
          ],
          config: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        });

        const parsed = extractJson<{ segments?: Array<{ startSec?: number; text?: string }> }>(
          rawResponse
        );
        const rawSegments = Array.isArray(parsed.segments) ? parsed.segments : [];
        const transcript = rawSegments
          .map((s) => ({
            offset: Math.max(0, Math.round((Number(s.startSec) || 0) * 1000)),
            duration: 5000,
            text: String(s.text || "").trim(),
          }))
          .filter((s) => s.text.length > 0);

        if (transcript.length === 0) {
          return res.status(404).json({ error: "Gemini returned an empty transcript for this video." });
        }

        const result = { transcript, isPreformatted: true, providerUsed: "gemini", modelUsed };
        transcriptCache.set(cacheKey, result);
        saveCacheToDisk();
        return res.json(result);
      }

      // Explicit APIFY mode (for both TED and YouTube)
      if (provider === "apify") {
        if (!process.env.APIFY_API_TOKEN) {
          return res.status(400).json({ error: "APIFY_API_TOKEN is not configured on the server." });
        }
        const client = new ApifyClient({ token: process.env.APIFY_API_TOKEN });

        if (videoId.includes("ted.com/talks/")) {
          console.log(`[Info] Using Apify (explicit) to fetch TED transcript for ${videoId}`);
          const run = await client.actor("rhHqO8hqnifMvFTsJ").call({
            talkUrls: [videoId],
            language: "en",
            transcriptFormats: ["txt"],
            includeTakeaways: true,
            maxTalks: 0,
            monitorMode: false,
            alertOnNewTalk: true,
            proxyConfiguration: { useApifyProxy: true },
            requestConcurrency: 5,
            diagnose: false,
          });
          const { items } = await client.dataset(run.defaultDatasetId).listItems();
          if (items && items.length > 0 && typeof items[0].transcript === "string") {
            const transcript = formatTedParagraphs(items[0].transcript);
            const result = { transcript, isPreformatted: true, providerUsed: "apify" };
            transcriptCache.set(cacheKey, result);
            saveCacheToDisk();
            return res.json(result);
          }
          return res.status(404).json({ error: "No transcript found via Apify for this TED talk." });
        }

        console.log(`[Info] Using Apify (explicit) to fetch YouTube transcript for ${videoId}`);
        const run = await client
          .actor("faVsWy9VTSNVIhWpR")
          .call({ videoUrl: `https://www.youtube.com/watch?v=${videoId}` });
        const { items } = await client.dataset(run.defaultDatasetId).listItems();
        if (items && items.length > 0 && (items[0] as any).data) {
          const transcript = (items[0] as any).data.map((item: any) => ({
            offset: parseFloat(item.start) * 1000,
            duration: parseFloat(item.dur) * 1000,
            text: item.text,
          }));
          const result = { transcript, isPreformatted: false, providerUsed: "apify" };
          transcriptCache.set(cacheKey, result);
          saveCacheToDisk();
          return res.json(result);
        }
        return res.status(404).json({ error: "Apify did not return a transcript for this YouTube video." });
      }

      // AUTO mode (TED via Apify; YouTube via youtube-transcript -> Apify -> yt-dlp)
      if (videoId.includes("ted.com/talks/")) {
        if (!process.env.APIFY_API_TOKEN) {
          return res.status(400).json({
            error: "APIFY_API_TOKEN environment variable is required to fetch TED talks (or switch to Groq Audio mode).",
          });
        }

        console.log(`[Info] Using Apify to fetch TED transcript for ${videoId}`);
        const client = new ApifyClient({
          token: process.env.APIFY_API_TOKEN,
        });

        const input = {
          talkUrls: [videoId],
          language: "en",
          transcriptFormats: ["txt"],
          includeTakeaways: true,
          maxTalks: 0,
          monitorMode: false,
          alertOnNewTalk: true,
          proxyConfiguration: { useApifyProxy: true },
          requestConcurrency: 5,
          diagnose: false,
        };

        const run = await client.actor("rhHqO8hqnifMvFTsJ").call(input);
        const { items } = await client.dataset(run.defaultDatasetId).listItems();

        if (items && items.length > 0 && typeof items[0].transcript === "string") {
          const transcript = formatTedParagraphs(items[0].transcript);
          const result = { transcript, isPreformatted: true, providerUsed: "apify" };
          transcriptCache.set(cacheKey, result);
          saveCacheToDisk();
          return res.json(result);
        } else {
          return res.status(404).json({ error: "No transcript found for this TED talk." });
        }
      }

      let transcript;
      let providerUsed = "youtube-transcript";
      try {
        transcript = await YoutubeTranscript.fetchTranscript(videoId);
      } catch (ytError: any) {
        console.log(`[Info] youtube-transcript unable to fetch for ${videoId} (${ytError.message}), trying Apify fallback...`);

        let apifySuccess = false;
        if (process.env.APIFY_API_TOKEN) {
          try {
            const client = new ApifyClient({ token: process.env.APIFY_API_TOKEN });
            const run = await client
              .actor("faVsWy9VTSNVIhWpR")
              .call({ videoUrl: `https://www.youtube.com/watch?v=${videoId}` });
            const { items } = await client.dataset(run.defaultDatasetId).listItems();
            if (items && items.length > 0 && (items[0] as any).data) {
              transcript = (items[0] as any).data.map((item: any) => ({
                offset: parseFloat(item.start) * 1000,
                duration: parseFloat(item.dur) * 1000,
                text: item.text,
              }));
              console.log(`[Info] Fast transcript extracted via Apify for ${videoId}`);
              apifySuccess = true;
              providerUsed = "apify";
            }
          } catch (apifyErr: any) {
            console.log(`[Info] Apify transcript fallback failed: ${apifyErr.message}`);
          }
        }

        if (!apifySuccess) {
          console.log(`[Info] Apify not available or failed, falling back to yt-dlp...`);
          const ytDlpPath = path.join(os.tmpdir(), "yt-dlp");
          if (!fs.existsSync(ytDlpPath)) {
            console.log("[Info] Downloading yt-dlp binary for transcript fallback...");
            await execAsync(
              `curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux -o "${ytDlpPath}" && chmod a+rx "${ytDlpPath}"`
            );
          }

          const outputDir = path.join(os.tmpdir(), "downloads");
          if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir);

          const subFilePrefix = path.join(outputDir, `sub_${videoId}_${Date.now()}`);
          try {
            await execAsync(
              `"${ytDlpPath}" --write-auto-sub --sub-format json3 --sub-lang en --skip-download -o "${subFilePrefix}.%(ext)s" "https://www.youtube.com/watch?v=${videoId}"`
            );
          } catch (execErr) {
            if (ytError && ytError.message && ytError.message.includes("disabled")) {
              throw new Error(
                "Transcripts are disabled on this video. Switch the Video Provider to Groq or Gemini to transcribe directly."
              );
            }
            throw new Error("Failed to download subtitles. Try switching Video Provider to Apify, Groq, or Gemini.");
          }

          const subFile = `${subFilePrefix}.en.json3`;
          if (fs.existsSync(subFile)) {
            const data = JSON.parse(fs.readFileSync(subFile, "utf8"));
            transcript = [];
            for (const event of data.events) {
              if (event.segs) {
                const text = event.segs.map((s: any) => s.utf8).join("").trim();
                if (text && text !== "\n") {
                  transcript.push({
                    text: text.replace(/\n/g, " "),
                    offset: event.tStartMs,
                    duration: event.dDurationMs || 0,
                  });
                }
              }
            }
            fs.unlinkSync(subFile);
            providerUsed = "yt-dlp";
          } else {
            throw new Error("Subtitle file not found after yt-dlp execution.");
          }
        }
      }
      const result = { transcript, isPreformatted: false, providerUsed };
      transcriptCache.set(cacheKey, result);
      saveCacheToDisk();
      res.json(result);
    } catch (e: any) {
      res.status(404).json({ error: e.message || "Failed to fetch transcript" });
    }
  });

  app.post("/api/format-transcript", express.json(), async (req, res) => {
    try {
      const { text, provider } = req.body;
      if (!text || typeof text !== "string") return res.status(400).json({ error: "Missing text" });

      const prompt = `You are an expert speech coach and editor. Add proper punctuation (periods, commas, question marks) and break the transcript into short, bite-sized speaking chunks of 1-2 sentences (~18-32 words per chunk) separated by blank lines so the speaker can easily pause, replay, and loop sections. DO NOT change, add, or remove ANY words. Only alter casing, punctuation, and blank-line paragraph breaks. Return ONLY the formatted transcript text with no preamble or commentary.\n\nTranscript:\n${text}`;

      const { content, modelUsed } = await runTextPrompt({
        userPrompt: prompt,
        temperature: 0.1,
        maxTokens: 4096,
        provider: normalizeProvider(provider),
      });

      res.json({ formattedText: content, modelUsed });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to format transcript" });
    }
  });

  app.post("/api/check-script", express.json(), async (req, res) => {
    try {
      const { text, provider } = req.body;
      if (!text || typeof text !== "string") return res.status(400).json({ error: "Missing text" });

      const systemPrompt = `You are an expert speech script proofreader and phonetic correction AI for public speaking.
Analyze the speech script strictly for real dictation errors (misheard homophones like "their" vs "there", "peace" vs "piece", "bare" vs "bear", clear spelling typos, or completely missing punctuation in unpunctuated stream-of-consciousness text).

CRITICAL CONSTRAINTS:
1. Do NOT suggest minor, subjective, or stylistic punctuation tweaks (e.g. moving commas around, changing periods to semicolons, or re-formatting text that is already punctuated and readable).
2. If the text is already grammatically correct and readable, return an empty "corrections": [] array and keep "correctedText" identical to the input.
3. Only report genuine, unambiguous speech-to-text errors or clear typos. Do NOT re-correct text that is already clean.

Respond STRICTLY with valid JSON in this exact structure:
{
  "correctedText": "<the full polished script text>",
  "corrections": [
    { "original": "<misheard word/phrase>", "replacement": "<corrected word/phrase>", "reason": "<brief explanation e.g. homophone / dictation fix>" }
  ]
}`;

      const { content, modelUsed } = await runTextPrompt({
        systemPrompt,
        userPrompt: `Please inspect and correct this speech script:\n\n${text}`,
        temperature: 0.0,
        jsonMode: true,
        maxTokens: 4096,
        provider: normalizeProvider(provider),
      });

      const parsed = extractJson<{ correctedText?: string; corrections?: any[] }>(content);

      const rawCorrections = Array.isArray(parsed.corrections) ? parsed.corrections : [];
      const filteredCorrections = rawCorrections.filter((corr: any) => {
        if (!corr.original || !corr.replacement) return false;
        if (corr.original.trim() === corr.replacement.trim()) return false;
        return true;
      });

      res.json({
        correctedText: parsed.correctedText || text,
        corrections: filteredCorrections,
        modelUsed,
      });
    } catch (err: any) {
      console.error("[Error] check-script failed:", err);
      res.status(500).json({ error: err.message || "Failed to check script" });
    }
  });

  async function transcribeWithGroq(
    buffer: Buffer,
    cleanMime: string,
    ext: string,
    includeTimestamps: boolean
  ) {
    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (!groqKey) throw new Error("GROQ_API_KEY is not configured on the server.");
    const fileObj = await toFile(buffer, `dictation.${ext}`, { type: cleanMime });
    const groq = new Groq({ apiKey: groqKey });

    if (includeTimestamps) {
      const models = ["whisper-large-v3-turbo", "whisper-large-v3"] as const;
      let lastErr: any = null;
      for (const model of models) {
        try {
          const transcription: any = await groq.audio.transcriptions.create({
            file: fileObj,
            model,
            response_format: "verbose_json",
            timestamp_granularities: ["word", "segment"],
            language: "en",
          } as any);
          return {
            text: transcription.text || "",
            duration: typeof transcription.duration === "number" ? transcription.duration : 0,
            words: Array.isArray(transcription.words) ? transcription.words : [],
            segments: Array.isArray(transcription.segments) ? transcription.segments : [],
            modelUsed: model,
          };
        } catch (err: any) {
          lastErr = err;
          const status = err?.status || err?.statusCode;
          if (status === 429 || status === 503) {
            console.warn(`[transcribe-audio] ${model} rate/availability (${status}), trying fallback...`);
            continue;
          }
          console.warn(`[transcribe-audio] verbose_json failed on ${model}, falling back to json:`, err?.message || err);
          break;
        }
      }

      try {
        const fallback = await groq.audio.transcriptions.create({
          file: fileObj,
          model: "whisper-large-v3-turbo",
          response_format: "json",
          language: "en",
        });
        return {
          text: fallback.text || "",
          duration: 0,
          words: [],
          segments: [],
          modelUsed: "whisper-large-v3-turbo",
        };
      } catch (fallbackErr: any) {
        throw lastErr || fallbackErr;
      }
    }

    const transcription = await groq.audio.transcriptions.create({
      file: fileObj,
      model: "whisper-large-v3-turbo",
      response_format: "json",
      language: "en",
    });

    return {
      text: transcription.text || "",
      modelUsed: "whisper-large-v3-turbo",
    };
  }

  async function transcribeWithGemini(
    base64Data: string,
    cleanMime: string,
    includeTimestamps: boolean
  ) {
    if (!includeTimestamps) {
      const { text, modelUsed } = await runGeminiGenerateContent({
        models: GEMINI_STT_PLAIN_MODELS,
        contents: [
          { inlineData: { data: base64Data, mimeType: cleanMime } },
          { text: "Transcribe this English speech audio verbatim. Return ONLY the plain spoken text with no commentary or timestamps." },
        ],
        config: { temperature: 0.1 },
      });
      return {
        text,
        modelUsed,
      };
    }

    const { text: rawResponse, modelUsed } = await runGeminiGenerateContent({
      models: GEMINI_TEXT_MODELS,
      contents: [
        { inlineData: { data: base64Data, mimeType: cleanMime } },
        {
          text: `Transcribe this English speech audio verbatim, including any filler words (um, uh, like) and estimated word-level start/end timestamps in seconds.
Respond STRICTLY with valid JSON in this exact format:
{
  "text": "<full verbatim transcript>",
  "duration": <total audio duration in seconds>,
  "words": [
    { "word": "<word>", "start": 0.12, "end": 0.45 }
  ]
}`,
        },
      ],
      config: {
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const parsed = extractJson<{
      text?: string;
      duration?: number;
      words?: Array<{ word?: string; start?: number; end?: number }>;
    }>(rawResponse);

    const words = Array.isArray(parsed.words)
      ? parsed.words
          .filter((w) => w && typeof w.word === "string" && w.word.trim().length > 0)
          .map((w) => ({
            word: String(w.word).trim(),
            start: Number(w.start) || 0,
            end: Number(w.end) || Number(w.start) || 0,
          }))
      : [];

    return {
      text: String(parsed.text || words.map((w) => w.word).join(" ")).trim(),
      duration: typeof parsed.duration === "number" ? parsed.duration : 0,
      words,
      segments: [],
      modelUsed,
    };
  }

  app.post("/api/transcribe-audio", express.json({ limit: "25mb" }), async (req, res) => {
    try {
      const { audioBase64, mimeType, includeTimestamps, provider: rawProvider } = req.body;
      if (!audioBase64) return res.status(400).json({ error: "Missing audioBase64" });

      const provider = normalizeProvider(rawProvider);
      const base64Data = audioBase64.includes(",") ? audioBase64.split(",")[1] : audioBase64;
      const buffer = Buffer.from(base64Data, "base64");
      const cleanMime = mimeType ? mimeType.split(";")[0] : "audio/webm";
      const ext = cleanMime.includes("mp4") || cleanMime.includes("m4a") ? "m4a" : cleanMime.includes("wav") ? "wav" : "webm";

      if (provider === "gemini") {
        const result = await transcribeWithGemini(base64Data, cleanMime, Boolean(includeTimestamps));
        return res.json(result);
      }

      if (provider === "groq") {
        const result = await transcribeWithGroq(buffer, cleanMime, ext, Boolean(includeTimestamps));
        return res.json(result);
      }

      // Auto: Groq Whisper primary, Gemini fallback
      if (process.env.GROQ_API_KEY?.trim()) {
        try {
          const result = await transcribeWithGroq(buffer, cleanMime, ext, Boolean(includeTimestamps));
          return res.json(result);
        } catch (groqErr: any) {
          if (process.env.GEMINI_API_KEY?.trim()) {
            console.warn("[transcribe-audio] Groq failed, falling back to Gemini:", groqErr?.message || groqErr);
            const result = await transcribeWithGemini(base64Data, cleanMime, Boolean(includeTimestamps));
            return res.json(result);
          }
          throw groqErr;
        }
      }

      if (process.env.GEMINI_API_KEY?.trim()) {
        const result = await transcribeWithGemini(base64Data, cleanMime, Boolean(includeTimestamps));
        return res.json(result);
      }

      return res.status(500).json({ error: "Neither GROQ_API_KEY nor GEMINI_API_KEY is configured on server." });
    } catch (err: any) {
      if (err?.status === 429 || err?.message?.includes("Rate limit")) {
        console.warn("[transcribe-audio] Rate limit reached (429).");
        return res.status(429).json({ error: "STT API rate limit reached. Try switching provider or waiting a moment.", rateLimited: true });
      }
      console.error("[Error] transcribe-audio failed:", err);
      res.status(500).json({ error: err.message || "Audio transcription failed" });
    }
  });

  // API Route for Connected Speech text generation
  const PROFESSIONAL_SCENARIOS = [
    "discussing progress on a software launch during a morning stand-up",
    "reviewing quarterly sales metrics and revenue targets with the finance team",
    "explaining a technical database migration issue to a non-technical stakeholder",
    "negotiating delivery timelines with an international manufacturing partner",
    "onboarding a remote team member and explaining company culture",
    "pitching a creative marketing strategy for an upcoming social media campaign",
    "asking a colleague for feedback on a design prototype before a major presentation",
    "addressing a delay in shipping or service delivery with an apology and solution",
    "organizing an off-site team-building dinner and discussing dietary needs",
    "proposing cloud infrastructure optimizations to reduce monthly overhead",
    "explaining user research findings and customer pain points to product managers",
    "brainstorming ideas for a brand redesign during a collaborative workshop",
    "handling a difficult support ticket with a high-profile corporate client",
    "discussing professional development opportunities and goals with a mentor",
    "coordinating conference booth logistics and travel arrangements for a trade show",
    "revising a budget spreadsheet to allocate more resources to research and development"
  ];

  const CREATIVE_SCENARIOS = [
    "a traveler getting lost in Kyoto while looking for a hidden ramen shop",
    "a funny conversation at a coffee shop about a cat that knows how to open doors",
    "explaining a futuristic tech gadget that translates dog barks into human speech",
    "recommending a popular sci-fi TV show or a Marvel movie to a skeptical friend",
    "recounting a hilarious mishap during a white-water rafting trip",
    "a casual debate about whether pineapple belongs on pizza",
    "chatting about a famous pop star's surprise concert at a small local venue",
    "giving humorous travel advice on how to survive a 14-hour long-haul flight",
    "describing a retro-tech collection of old game consoles and VHS tapes",
    "recounting a fun weekend backpacking trip in the mountains where it rained continuously",
    "a lighthearted discussion about a conspiracy theory that birds are actually secret drones",
    "planning a road trip along the coast with stops at bizarre roadside tourist traps",
    "recommending a classic indie video game with an amazing ambient soundtrack",
    "a playful debate on what superpowers would be the most useless in everyday life",
    "sharing a funny story about trying to bake sourdough bread for the first time",
    "explaining a quirky trend on social media that involves dancing with houseplants"
  ];

  const handleGenerateConnectedSpeech = async (req: express.Request, res: express.Response) => {
    try {
      const groqKey = process.env.GROQ_API_KEY;
      const geminiKey = process.env.GEMINI_API_KEY;

      if (!groqKey && !geminiKey) {
        return res.status(500).json({ error: "API key is missing. Please configure GROQ_API_KEY or GEMINI_API_KEY in the Settings menu." });
      }

      const requestedMode = req.body?.mode;
      let isProfessional = Math.random() < 0.5;
      if (requestedMode === 'casual') isProfessional = false;
      if (requestedMode === 'business') isProfessional = true;

      const SCENARIOS = isProfessional ? PROFESSIONAL_SCENARIOS : CREATIVE_SCENARIOS;
      const randomScenario = SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)];

      const prompt = `Generate 3 short, bite-sized practice chunks (1-2 sentences each, separated by blank lines, ~20-30 words per chunk) that form a cohesive mini-monologue for English pronunciation practice.
The scenario/topic should be: "${randomScenario}".

The chunks must contain natural opportunities for connected speech:
- Consonant to vowel linking (e.g., 'aim to', 'go over', 'finish by', 'keep it')
- Linking /w/ sounds (between words like 'go out', 'who is', 'blue ink', 'you are')
- Linking /j/ sounds (between words like 'my office', 'three o'clock', 'she asks', 'day in')

CRITICAL STYLE RULES:
1. Do NOT start with cliché or overused phrases like "I'm going out to meet a potential client" or "Can I make an appointment". Use unique, fresh, and varied sentence starters.
2. The tone should match the scenario: if professional (${isProfessional ? 'Yes' : 'No'}), keep it realistic for business; if creative/casual (${!isProfessional ? 'Yes' : 'No'}), make it engaging, lively, humorous, or cozy depending on the topic.
3. Separate the chunks with blank lines (\n\n) and return ONLY the text, with absolutely no extra formatting, numbering, introduction, markdown, quotes, or commentary.`;

      const { content, modelUsed } = await runTextPrompt({
        userPrompt: prompt,
        temperature: 0.7,
        maxTokens: 4096,
        provider: normalizeProvider(req.body?.provider),
      });

      res.json({ text: content, scenario: randomScenario, isProfessional, modelUsed });
    } catch (error: any) {
      console.error("Error generating text:", error);
      res.status(500).json({ error: error.message || "Failed to generate text." });
    }
  };

  app.post("/api/generate", express.json(), handleGenerateConnectedSpeech);
  app.post("/api/generate-connected-speech", express.json(), handleGenerateConnectedSpeech);

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
