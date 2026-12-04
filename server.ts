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
import { GoogleGenAI, Type } from "@google/genai";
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
    "gemini-4-hydrogen",
    "gemini-3.1-flash-lite",
  ])
);

const GEMINI_STT_PLAIN_MODELS = [
  "gemini-3.5-transcribe",
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
] as const;

const GEMINI_COOLDOWN_MS = 45_000;
const geminiCooldownUntil = new Map<string, number>();

function sanitizeGeminiConfigForModel(model: string, config?: Record<string, any>): Record<string, any> | undefined {
  if (!config) return undefined;
  if (!model.startsWith("gemini-4-")) return config;
  const { temperature: _t, topP: _p, topK: _k, candidateCount: _c, ...rest } = config;
  return Object.keys(rest).length > 0 ? rest : undefined;
}

async function runGeminiGenerateContent(opts: {
  models: readonly string[];
  contents: any;
  config?: Record<string, any>;
}): Promise<{ text: string; modelUsed: string }> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const ai = new GoogleGenAI({
    apiKey: geminiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  const now = Date.now();
  const ready = opts.models.filter((m) => (geminiCooldownUntil.get(m) ?? 0) <= now);
  const candidates = ready.length > 0 ? ready : [...opts.models];

  let lastError: any = null;
  for (const model of candidates) {
    try {
      const modelConfig = sanitizeGeminiConfigForModel(model, opts.config);
      const response = await ai.models.generateContent({
        model,
        contents: opts.contents,
        ...(modelConfig ? { config: modelConfig } : {}),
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

  throw lastError || new Error("All Gemini models failed.");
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
  responseSchema?: Record<string, any>;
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
      const geminiConfig: Record<string, any> = {
        temperature: opts.temperature ?? 0.2,
        ...(opts.systemPrompt ? { systemInstruction: opts.systemPrompt } : {}),
        ...(opts.jsonMode ? { responseMimeType: "application/json" } : {}),
        ...(opts.responseSchema ? { responseSchema: opts.responseSchema } : {}),
      };
      const { text, modelUsed } = await runGeminiGenerateContent({
        models: GEMINI_TEXT_MODELS,
        contents: opts.userPrompt,
        config: geminiConfig,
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

  // API Route for Practice Script generation (grounded combinatorial variety + prosody focus)
  type PracticeFocus = "balanced" | "connected" | "intonation" | "stress";
  type PracticeLength = "short" | "medium" | "long";

  const BUSINESS_DOMAINS = [
    "a product roadmap trade-off ahead of a quarterly release",
    "a client contract renewal where priorities have shifted",
    "an executive update on quarterly metrics and retention trends",
    "a candid post-mortem after a rollout or operational setback",
    "a hiring debrief or mentoring check-in with a growing teammate",
    "cross-functional alignment between product, design, and engineering",
    "a budget pitch justifying a focused investment with clear ROI",
    "new customer research findings that challenge an internal assumption",
    "renegotiating vendor or partner delivery timelines under pressure",
    "a job interview story about navigating ambiguity and ownership",
    "introducing a simpler internal workflow to a busy operations team",
    "a conference panel answer or keynote opening on industry shifts",
  ] as const;

  const BUSINESS_INTENTS = [
    "reframe a recent setback into a calm, concrete recovery plan without sounding defensive",
    "persuade a skeptical stakeholder to accept a smart scope trade-off",
    "open with a sharp bottom-line recommendation before unpacking two supporting reasons",
    "push back diplomatically on an unrealistic timeline while keeping strong trust",
    "contrast an outdated team assumption with what customers actually did",
    "align a stretched team around one clear priority for the next two weeks",
    "translate a nuanced operational bottleneck into plain, decision-ready language",
    "close a discussion with crisp ownership, milestones, and accountability",
  ] as const;

  const CASUAL_DOMAINS = [
    "an unexpected turning point during a trip or weekend getaway",
    "discovering a memorable neighborhood café, bakery, or local market",
    "cooking an ambitious meal from scratch or hosting friends for dinner",
    "a book, film, documentary, or podcast that genuinely changed your outlook",
    "picking up a new skill, sport, or creative hobby as an adult",
    "a candid conversation with a friend or relative that stayed with you",
    "changing a small daily habit or routine that surprisingly freed up energy",
    "a live concert, gallery visit, or outdoor hike that beat expectations",
    "comparing the pace and personality of two places you have spent time in",
    "fixing, building, or restoring something yourself instead of replacing it",
    "a relatable everyday observation about how people commute or stay connected",
    "revisiting a familiar place after several years and noticing what changed",
  ] as const;

  const CASUAL_INTENTS = [
    "tell a vivid, grounded story with a clear setup, turning point, and takeaway",
    "give a genuine recommendation while explaining the specific detail that makes it worthwhile",
    "contrast what you expected going in with what actually happened",
    "reflect honestly on a small mistake that turned into a useful lesson",
    "make a warm, thoughtful case for an everyday opinion people often overlook",
    "describe a real sensory moment so the listener can picture being right there",
    "compare two familiar choices and explain what finally changed your mind",
    "answer a friend's question with practical, experience-backed advice",
  ] as const;

  const FOCUS_RUBRICS: Record<
    PracticeFocus,
    { label: string; writingGuidance: string; coachingFocus: string }
  > = {
    balanced: {
      label: "Balanced Prosody",
      writingGuidance:
        "Craft natural, articulate spoken English that balances clear thought groups, contrastive emphasis on key words, varied vocal melody (including at least one natural question or rising list), and effortless word flow.",
      coachingFocus: "natural phrasing, clear emphasis on key ideas, and varied vocal melody",
    },
    connected: {
      label: "Connected Speech",
      writingGuidance: `Write completely natural, fluent spoken English that organically gives the speaker smooth word-boundary linking opportunities WITHOUT ever distorting grammar or meaning:
- Favor flowing conversational phrasing where words ending in a pronounced consonant sound naturally meet vowel-initial function or content words (C->V linking), and where words ending in rounded vowels (/u:, oʊ, aʊ/) or high front vowels (/i:, eɪ, aɪ, ɔɪ/) naturally glide into a following vowel (/w/ or /j/ linking).
- Choose ONLY words and phrasal verbs that genuinely belong to this exact topic. Never force stock phrases or twist sentence grammar just to insert a link—naturalness and idiomatic fluency always come first.`,
      coachingFocus: "smooth consonant-to-vowel linking and gentle /w/ or /j/ glides across word boundaries",
    },
    intonation: {
      label: "Intonation & Pitch",
      writingGuidance: `Write natural spoken English engineered for expressive pitch contour and vocal melody:
- Include at least one natural three-item list (rising pitch on early items, falling on the final item).
- Include at least one genuine clarifying or rhetorical question (natural rising yes/no or falling WH-question contour).
- Use clear setup-and-payoff clauses ("At first...", "Once we looked closer...") and decisive falling conclusions.
- Vary sentence lengths deliberately so the speaker shifts cleanly between curiosity, openness, and certainty.`,
      coachingFocus: "rising-falling list melody, genuine question inflection, and grounded downward endings",
    },
    stress: {
      label: "Stress & Pacing",
      writingGuidance: `Write punchy, high-clarity spoken English built for strong nuclear stress and persuasive pacing:
- Include natural contrastive pairs ("not X, but Y", "before vs. now", "fast vs. sustainable") that invite crisp primary word stress.
- Use concrete verbs and vivid specifics instead of vague filler words.
- Build natural breath-group pause points right before key turns, numbers, or takeaways so the speaker can land important words with weight.`,
      coachingFocus: "contrastive word stress, crisp pauses before key takeaways, and deliberate tempo shifts",
    },
  };

  const LENGTH_SPECS: Record<
    PracticeLength,
    { label: string; chunkRange: string; wordRange: string; perChunkWords: string }
  > = {
    short: {
      label: "Short",
      chunkRange: "2 to 3",
      wordRange: "65 to 85",
      perChunkWords: "25 to 35",
    },
    medium: {
      label: "Medium",
      chunkRange: "4 to 5",
      wordRange: "125 to 160",
      perChunkWords: "25 to 38",
    },
    long: {
      label: "Long",
      chunkRange: "6 to 7",
      wordRange: "210 to 255",
      perChunkWords: "28 to 40",
    },
  };

  const PRACTICE_SCRIPT_RESPONSE_SCHEMA = {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: "A concise 3 to 6 word title for the script.",
      },
      scenario: {
        type: Type.STRING,
        description: "A crisp 1-sentence summary of the specific real-world speaking situation.",
      },
      coachingTip: {
        type: Type.STRING,
        description: "One concrete, actionable 1-sentence delivery tip tailored to the requested prosody focus.",
      },
      chunks: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "Bite-sized spoken paragraphs (1 to 2 sentences each) that form one cohesive monologue.",
      },
    },
    required: ["title", "scenario", "coachingTip", "chunks"],
  };

  const recentSeedKeys: string[] = [];
  const lastDomainByMode: Record<"casual" | "business", string> = { casual: "", business: "" };
  const lastIntentByMode: Record<"casual" | "business", string> = { casual: "", business: "" };

  function pickFreshScenarioSeed(mode: "casual" | "business"): { domain: string; intent: string; seedKey: string } {
    const domains = mode === "business" ? BUSINESS_DOMAINS : CASUAL_DOMAINS;
    const intents = mode === "business" ? BUSINESS_INTENTS : CASUAL_INTENTS;

    const candidates: Array<{ domain: string; intent: string; seedKey: string }> = [];
    for (const domain of domains) {
      for (const intent of intents) {
        const seedKey = `${mode}::${domain}::${intent}`;
        if (!recentSeedKeys.includes(seedKey)) {
          candidates.push({ domain, intent, seedKey });
        }
      }
    }

    const pool =
      candidates.length > 0
        ? candidates
        : domains.flatMap((domain) =>
            intents.map((intent) => ({ domain, intent, seedKey: `${mode}::${domain}::${intent}` }))
          );

    const diversePool = pool.filter(
      (c) => c.domain !== lastDomainByMode[mode] && c.intent !== lastIntentByMode[mode]
    );
    const activePool = diversePool.length > 0 ? diversePool : pool;
    const chosen = activePool[Math.floor(Math.random() * activePool.length)];

    recentSeedKeys.push(chosen.seedKey);
    if (recentSeedKeys.length > 28) recentSeedKeys.shift();
    lastDomainByMode[mode] = chosen.domain;
    lastIntentByMode[mode] = chosen.intent;

    return chosen;
  }

  function normalizePracticeFocus(raw: unknown): PracticeFocus {
    if (raw === "connected" || raw === "intonation" || raw === "stress" || raw === "balanced") {
      return raw;
    }
    return "balanced";
  }

  function normalizePracticeLength(raw: unknown): PracticeLength {
    if (raw === "short" || raw === "medium" || raw === "long") {
      return raw;
    }
    return "medium";
  }

  const handleGenerateConnectedSpeech = async (req: express.Request, res: express.Response) => {
    try {
      const groqKey = process.env.GROQ_API_KEY?.trim();
      const geminiKey = process.env.GEMINI_API_KEY?.trim();

      if (!groqKey && !geminiKey) {
        return res
          .status(500)
          .json({ error: "API key is missing. Please configure GROQ_API_KEY or GEMINI_API_KEY." });
      }

      const requestedMode = req.body?.mode;
      const mode: "casual" | "business" =
        requestedMode === "casual" ? "casual" : requestedMode === "business" ? "business" : Math.random() < 0.5 ? "business" : "casual";
      const isProfessional = mode === "business";
      const focus = normalizePracticeFocus(req.body?.focus);
      const length = normalizePracticeLength(req.body?.length);
      const customTopic =
        typeof req.body?.topic === "string" ? req.body.topic.trim().slice(0, 140) : "";
      const recentScenarios = Array.isArray(req.body?.recentScenarios)
        ? req.body.recentScenarios
            .filter((s: unknown): s is string => typeof s === "string" && s.trim().length > 0)
            .slice(0, 12)
        : [];

      const focusSpec = FOCUS_RUBRICS[focus];
      const lengthSpec = LENGTH_SPECS[length];
      const seed = customTopic ? null : pickFreshScenarioSeed(mode);

      const systemPrompt = `You are an elite executive speech coach and dialogue writer creating realistic, intelligent spoken English practice scripts.

CORE QUALITY STANDARDS:
1. Sense & Naturalness First: Every single sentence must sound like something a sharp, articulate real person would genuinely say aloud. Never write surreal, silly, gimmicky, or awkward word-salad phrasing.
2. Written for the Ear: Use natural spoken rhythm, real contractions (we're, didn't, it's, that's), and clean conversational or executive phrasing—never stiff essay prose or corporate buzzword soup.
3. Cohesive Narrative Arc: Build one unified mini-monologue with a grounded opening context, a concrete middle detail or turning point, and a natural spoken closing. Every chunk must flow logically from the previous chunk.
4. Strict Anti-Cliché Ban: Never use tired openers or filler like "In today's fast-paced world", "Let's dive in", "At the end of the day", "Game-changer", "Picture this", "Imagine this", "I'm going out to meet a potential client", or "Can I make an appointment".
5. Clean Chunking: Return ${lengthSpec.chunkRange} bite-sized spoken chunks (${lengthSpec.perChunkWords} words each, totaling roughly ${lengthSpec.wordRange} words). Do not include chunk numbers, labels, bullet points, stage directions, brackets, or markdown formatting inside the chunks.
6. Read-Aloud Grammar Check: Mentally read every sentence aloud before outputting JSON to verify 100% clean, idiomatic English grammar with zero missing words, fused clauses, or awkward phrasing.

Respond STRICTLY with valid JSON matching this schema:
{
  "title": "<concise 3-6 word title>",
  "scenario": "<crisp 1-sentence description of the specific speaking situation>",
  "coachingTip": "<one concrete, actionable 1-sentence delivery cue focused on ${focusSpec.coachingFocus}>",
  "chunks": ["<chunk 1>", "<chunk 2>", "..."]
}`;

      const scenarioInstruction = customTopic
        ? `CUSTOM USER TOPIC (center the entire script authentically on this): "${customTopic}".
Tone & Register: ${
            isProfessional
              ? "Business / Professional — polished, grounded, and credible for a workplace meeting, presentation, or client conversation."
              : "Casual / Conversational — warm, engaging, and natural as if speaking to a friend or small group."
          }`
        : `GROUNDED SCENARIO DIRECTION:
- Register: ${
            isProfessional
              ? "Business / Professional — realistic workplace communication, crisp and credible."
              : "Casual / Everyday — warm, relatable, engaging human conversation (no sci-fi gimmicks or absurd plots)."
          }
- Domain: ${seed!.domain}
- Communicative Goal: ${seed!.intent}
Invent one fresh, specific, believable real-world situation within this direction (give it a concrete detail so it feels lived-in, not generic).`;

      const avoidanceBlock =
        recentScenarios.length > 0
          ? `\nRECENTLY GENERATED SCENARIOS (DO NOT repeat, recycle, or closely echo any of these topics, settings, or phrasings):\n${recentScenarios
              .map((s, i) => `${i + 1}. ${s}`)
              .join("\n")}`
          : "";

      const userPrompt = `${scenarioInstruction}

PROSODY FOCUS — ${focusSpec.label.toUpperCase()}:
${focusSpec.writingGuidance}

TARGET LENGTH — ${lengthSpec.label.toUpperCase()}:
Write ${lengthSpec.chunkRange} cohesive chunks (${lengthSpec.perChunkWords} words per chunk, ~${lengthSpec.wordRange} words total).${avoidanceBlock}`;

      const { content, modelUsed } = await runTextPrompt({
        systemPrompt,
        userPrompt,
        temperature: 0.75,
        jsonMode: true,
        responseSchema: PRACTICE_SCRIPT_RESPONSE_SCHEMA,
        maxTokens: 4096,
        provider: normalizeProvider(req.body?.provider),
      });

      const parsed = extractJson<{
        title?: string;
        scenario?: string;
        coachingTip?: string;
        chunks?: string[];
        script?: string;
      }>(content);

      const normalizeChunkText = (raw: string) =>
        raw
          .replace(/^\s*(?:chunk\s*\d+[:.)\-]\s*|\d+[.)]\s*|[-*•]\s*)/i, "")
          .replace(/\*\*/g, "")
          .replace(/[\u2018\u2019\u201A\u201B\u02BC]/g, "'")
          .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
          .replace(/[\u2010\u2011\u2012]/g, "-")
          .replace(/([A-Za-z0-9])([—–]+)(?=[A-Za-z0-9])/g, "$1$2 ")
          .replace(/\u00a0/g, " ")
          .replace(/\s+/g, " ")
          .trim();

      let chunks: string[] = [];
      if (Array.isArray(parsed.chunks)) {
        chunks = parsed.chunks
          .map((c) => normalizeChunkText(String(c || "")))
          .filter((c) => c.length > 0);
      } else if (typeof parsed.script === "string" && parsed.script.trim()) {
        chunks = parsed.script
          .split(/\n{2,}/)
          .map((c) => normalizeChunkText(c))
          .filter(Boolean);
      }

      if (chunks.length === 0) {
        throw new Error("Model returned an empty practice script. Please try again.");
      }

      const text = chunks.join("\n\n");
      const title =
        typeof parsed.title === "string" && parsed.title.trim()
          ? parsed.title.trim().replace(/^["']|["']$/g, "")
          : customTopic
            ? `${isProfessional ? "Business" : "Casual"}: ${customTopic.slice(0, 36)}`
            : `${isProfessional ? "Business" : "Casual"} ${focusSpec.label}`;
      const scenario =
        typeof parsed.scenario === "string" && parsed.scenario.trim()
          ? parsed.scenario.trim()
          : customTopic || (seed ? `${seed.domain} (${seed.intent})` : focusSpec.label);
      const coachingTip =
        typeof parsed.coachingTip === "string" && parsed.coachingTip.trim()
          ? parsed.coachingTip.trim()
          : `Focus on ${focusSpec.coachingFocus} as you read each chunk aloud.`;

      res.json({
        text,
        title,
        scenario,
        coachingTip,
        mode,
        focus,
        length,
        isProfessional,
        modelUsed,
      });
    } catch (error: any) {
      console.error("Error generating practice script:", error);
      res.status(500).json({ error: error.message || "Failed to generate practice script." });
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
