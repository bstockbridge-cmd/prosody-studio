import type React from 'react';
import type {
  ActiveVideoData,
  DetectedPause,
  DiffToken,
  ParsedChunk,
  TakeAnalysisResult,
  TranscriptSegment,
} from '../types/prosody';

// Set to true to re-enable Deep AI word alignment & phonetic analysis UI
export const ENABLE_DEEP_AI = false;

export const BOLD_LABELS = [
  'Situation:',
  'What I did:',
  'Result:',
  'Reflection:',
  'Learning:',
  'How I navigated it:',
  'What I learned:',
  'What I changed:',
  'How I learned:',
  'How I adapted:',
  'Why listening mattered:',
  'How I responded:',
  'How I reciprocated:',
  'How I handled it:',
  'What we did differently:',
];

export function doParse(text: string): { chunks: ParsedChunk[]; count: number } {
  const normalizedText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalizedText.split('\n');

  let startIdx = 0;
  while (startIdx < rawLines.length && !rawLines[startIdx].trim()) startIdx++;
  let endIdx = rawLines.length - 1;
  while (endIdx >= startIdx && !rawLines[endIdx].trim()) endIdx--;
  const lines = startIdx <= endIdx ? rawLines.slice(startIdx, endIdx + 1) : [];

  let globalWordIndex = 0;
  const chunks: ParsedChunk[] = [];

  const pushWords = (lineText: string) => {
    const rawWords = lineText.trim().split(/\s+/).filter((w) => w.length > 0);
    if (rawWords.length === 0) return;
    const chunkWords = rawWords.map((w, idx) => {
      const isLastInChunk = idx === rawWords.length - 1;
      const obj = { text: w, index: globalWordIndex, isLastInChunk };
      globalWordIndex++;
      return obj;
    });
    chunks.push({ type: 'text', words: chunkWords });
  };

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      chunks.push({ type: 'empty_line' });
      return;
    }

    const matchedLabel = BOLD_LABELS.find((label) => trimmed.startsWith(label));
    if (matchedLabel) {
      chunks.push({ type: 'label', text: matchedLabel });
      const remainder = trimmed.slice(matchedLabel.length).trim();
      if (remainder) {
        pushWords(remainder);
      }
    } else {
      pushWords(trimmed);
    }
  });

  return { chunks, count: globalWordIndex };
}

export function autoAnnotateConnectedSpeech(text: string, chunksInput?: ParsedChunk[]): number[] {
  const chunks = chunksInput ?? doParse(text).chunks;
  const words: Array<{ text: string; index: number; isLastInChunk?: boolean }> = [];
  chunks.forEach((chunk) => {
    if (chunk.type === 'text' && chunk.words) {
      chunk.words.forEach((w) => words.push(w));
    }
  });

  const spaceStates = new Array(words.length).fill(0);

  const roundedVowelWords = new Set([
    'go', 'who', 'blue', 'you', 'two', 'do', 'no', 'so', 'to', 'through', 'how', 'now', 'new', 'too',
    'know', 'show', 'glow', 'slow', 'flow', 'grow', 'throw', 'due', 'clue', 'true', 'sue', 'view',
    'flew', 'drew', 'value', 'into', 'onto',
  ]);

  const frontVowelWords = new Set([
    'i', 'my', 'by', 'try', 'why', 'hi', 'high', 'fly', 'buy', 'guy', 'tie', 'die', 'lie', 'three',
    'she', 'he', 'we', 'be', 'see', 'me', 'free', 'tree', 'key', 'tea', 'sea', 'they', 'say', 'day',
    'way', 'may', 'pay', 'lay', 'play', 'stay', 'gray', 'today', 'away', 'the',
  ]);

  const isYuSound = (word: string): boolean => {
    if (/^(euro|europ|euph|eulog|euphem)/.test(word)) return true;
    if (/^(ubiq|ukul)/.test(word)) return true;
    if (/^(univ|unit|unif|uniq|unio|unic|unil|unis|unan)/.test(word)) return true;
    if (/^us[eau]/.test(word)) return true;
    if (/^(util|uten|utop)/.test(word)) return true;
    return false;
  };

  for (let i = 0; i < words.length - 1; i++) {
    const curr = words[i];
    const next = words[i + 1];

    if (curr.isLastInChunk) continue;
    const currRaw = curr.text;
    if (/[.!?;:]/.test(currRaw)) continue;

    const cleanCurr = currRaw.toLowerCase().replace(/[^a-z]/g, '');
    const cleanNext = next.text.toLowerCase().replace(/[^a-z]/g, '');
    if (!cleanCurr || !cleanNext) continue;

    const startsWithVowel = /^[aeiou]/i.test(cleanNext) && !isYuSound(cleanNext);
    if (startsWithVowel) {
      if (roundedVowelWords.has(cleanCurr) || /(u|o|ou|ow|ew|ue|ui)$/i.test(cleanCurr)) {
        spaceStates[curr.index] = 5; // Linking /w/
      } else if (frontVowelWords.has(cleanCurr) || /(i|y|ee|ea|ey|ay)$/i.test(cleanCurr)) {
        spaceStates[curr.index] = 6; // Linking /j/
      } else {
        spaceStates[curr.index] = 4; // C->V link
      }
    }
  }

  return spaceStates;
}

export function autoAnnotateStress(text: string, chunksInput?: ParsedChunk[]): number[] {
  const chunks = chunksInput ?? doParse(text).chunks;
  const words: Array<{ text: string; index: number }> = [];
  chunks.forEach((chunk) => {
    if (chunk.type === 'text' && chunk.words) {
      chunk.words.forEach((w) => words.push(w));
    }
  });

  const wordStates = new Array(words.length).fill(0);
  const functionWords = new Set([
    'a', 'an', 'the',
    'in', 'on', 'at', 'to', 'for', 'from', 'with', 'by', 'of', 'about', 'into', 'onto', 'through', 'over', 'under', 'above', 'below', 'behind', 'near', 'between', 'off', 'up', 'down', 'out',
    'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'its', 'our', 'their', 'mine', 'yours', 'hers', 'ours', 'theirs',
    'this', 'that', 'these', 'those', 'who', 'whom', 'whose', 'which', 'what',
    'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
    'and', 'but', 'or', 'nor', 'so', 'yet', 'because', 'although', 'if', 'when', 'while', 'as', 'than', 'that', 'since', 'unless',
  ]);

  words.forEach((w) => {
    const clean = w.text.toLowerCase().replace(/[^a-z]/g, '');
    if (clean && !functionWords.has(clean)) {
      wordStates[w.index] = 1;
    }
  });

  return wordStates;
}

export function autoAnnotateIntonation(text: string, chunksInput?: ParsedChunk[]): number[] {
  const chunks = chunksInput ?? doParse(text).chunks;
  const words: Array<{ text: string; index: number }> = [];
  chunks.forEach((chunk) => {
    if (chunk.type === 'text' && chunk.words) {
      chunk.words.forEach((w) => words.push(w));
    }
  });

  const wordStates = new Array(words.length).fill(0);

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const raw = w.text;

    if (/[,;]/.test(raw)) {
      wordStates[w.index] = 2; // Rising
    } else if (/[.!?]/.test(raw)) {
      let sentStartIndex = i;
      while (sentStartIndex > 0) {
        const prevText = words[sentStartIndex - 1].text;
        if (/[.!?]/.test(prevText)) break;
        sentStartIndex--;
      }
      const startWordClean = words[sentStartIndex]?.text.toLowerCase().replace(/[^a-z]/g, '');
      const isQuestion = /\?/.test(raw);
      const isWhQuestion = isQuestion && ['who', 'what', 'where', 'when', 'why', 'how', 'which'].includes(startWordClean);

      if (isQuestion && !isWhQuestion) {
        wordStates[w.index] = 2; // Yes/No Question -> Rising
      } else {
        wordStates[w.index] = 3; // Falling
      }
    }
  }

  return wordStates;
}

export function parseManualTranscript(text: string, videoId: string): {
  talk: ActiveVideoData;
  combinedText: string;
} {
  const globalTimeRegex = /(?:^|\s)\[?\s*(?:(\d{1,3}):)?(\d{1,2}):(\d{2})\s*\]?(?:\s*-?\s*)?(?:\d+\s*(?:minute[s]?(?:,\s*\d+\s*second[s]?)?|second[s]?))?/g;
  const groupedTranscript: TranscriptSegment[] = [];
  let lastIndex = 0;
  let currentTime = 0;
  let match: RegExpExecArray | null;

  while ((match = globalTimeRegex.exec(text)) !== null) {
    const textBefore = text.substring(lastIndex, match.index).replace(/\s+/g, ' ').trim();
    if (textBefore) {
      groupedTranscript.push({ time: currentTime, text: textBefore });
    }

    let h = 0;
    let m = 0;
    let s = 0;
    if (match[1] !== undefined) {
      h = parseInt(match[1], 10);
      m = parseInt(match[2], 10);
      s = parseInt(match[3], 10);
    } else {
      m = parseInt(match[2], 10);
      s = parseInt(match[3], 10);
    }
    currentTime = h * 3600 + m * 60 + s;
    lastIndex = globalTimeRegex.lastIndex;
  }

  const textAfter = text.substring(lastIndex).replace(/\s+/g, ' ').trim();
  if (textAfter) {
    groupedTranscript.push({ time: currentTime, text: textAfter });
  }

  const hasTimestamps = groupedTranscript.length > 1 || (groupedTranscript.length === 1 && groupedTranscript[0].time > 0);
  if (!hasTimestamps) {
    const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    const blocks = normalized.split(/\n+/).map((b) => b.trim()).filter(Boolean);
    let chunkStartTime = 0;
    groupedTranscript.length = 0;
    blocks.forEach((block) => {
      groupedTranscript.push({ time: chunkStartTime, text: block });
      const wordCount = block.split(/\s+/).filter(Boolean).length;
      chunkStartTime += Math.max(1, Math.round(wordCount / 2.5));
    });
  }

  const talk: ActiveVideoData = {
    id: 'custom-' + (videoId || 'manual'),
    videoId: videoId || '',
    transcript: groupedTranscript,
    title: videoId ? 'Custom Video' : 'Transcript Study',
    speaker: 'Unknown',
  };

  const combinedText = hasTimestamps
    ? groupedTranscript.map((t) => t.text).join('\n\n')
    : text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  return { talk, combinedText };
}

export function extractVideoInfo(rawInput: string): {
  parsedVideoId: string;
  urlForAudio: string;
  isTed: boolean;
} {
  const trimmed = rawInput.trim();
  let parsedVideoId = trimmed;
  let urlForAudio = trimmed;
  const isTed = trimmed.includes('ted.com/talks/');

  if (isTed) {
    return { parsedVideoId: trimmed, urlForAudio: trimmed, isTed: true };
  }

  try {
    const urlObj = new URL(trimmed);
    if (urlObj.hostname.includes('youtube.com')) {
      if (urlObj.pathname.startsWith('/shorts/')) {
        parsedVideoId = urlObj.pathname.replace('/shorts/', '').split('/')[0] || trimmed;
      } else {
        parsedVideoId = urlObj.searchParams.get('v') || trimmed;
      }
      urlForAudio = `https://www.youtube.com/watch?v=${parsedVideoId}`;
    } else if (urlObj.hostname.includes('youtu.be')) {
      parsedVideoId = urlObj.pathname.slice(1).split('/')[0] || trimmed;
      urlForAudio = `https://www.youtube.com/watch?v=${parsedVideoId}`;
    }
  } catch {
    urlForAudio = `https://www.youtube.com/watch?v=${parsedVideoId}`;
  }

  return { parsedVideoId, urlForAudio, isTed: false };
}

export function computeScriptMetrics(text: string, wpm = 140): {
  wordCount: number;
  charCount: number;
  paragraphCount: number;
  estimatedSeconds: number;
  formattedDuration: string;
} {
  const trimmed = text.trim();
  if (!trimmed) {
    return { wordCount: 0, charCount: 0, paragraphCount: 0, estimatedSeconds: 0, formattedDuration: '0:00' };
  }
  const words = trimmed.split(/\s+/).filter(Boolean);
  const paragraphs = trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0);
  const estimatedSeconds = Math.max(1, Math.round((words.length / wpm) * 60));
  return {
    wordCount: words.length,
    charCount: trimmed.length,
    paragraphCount: paragraphs.length,
    estimatedSeconds,
    formattedDuration: formatSeconds(estimatedSeconds),
  };
}

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function applySmartCorrection(text: string, original: string, replacement: string): string {
  if (!original) return text;
  const escaped = original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startsAlnum = /^[A-Za-z0-9]/.test(original);
  const endsAlnum = /[A-Za-z0-9]$/.test(original);
  const pattern = `${startsAlnum ? '(?<![A-Za-z0-9])' : ''}${escaped}${endsAlnum ? '(?![A-Za-z0-9])' : ''}`;
  try {
    const regex = new RegExp(pattern, 'i');
    if (regex.test(text)) {
      return text.replace(regex, replacement);
    }
  } catch {
    // Fallback if lookbehind unsupported
  }
  return text.replace(new RegExp(escaped, 'i'), replacement);
}

const STRICT_FILLERS = new Set(['um', 'uh', 'umm', 'uhh', 'er', 'ah', 'hmm', 'erm']);
const CONTEXT_FILLERS = new Set(['like', 'basically', 'literally', 'actually']);

function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '').replace(/'/g, '');
}

export function analyzeDeliveryTake(
  referenceText: string,
  whisperPayload: {
    text: string;
    duration?: number;
    words?: Array<{ word: string; start: number; end: number }>;
  },
  fallbackDurationSec: number
): TakeAnalysisResult {
  const rawRefTokens = referenceText
    .replace(/\r\n/g, '\n')
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !BOLD_LABELS.includes(t));

  const refTokens = rawRefTokens.map((raw) => ({
    raw,
    norm: normalizeToken(raw),
  })).filter((t) => t.norm.length > 0);

  const spokenWordsSource = Array.isArray(whisperPayload.words) && whisperPayload.words.length > 0
    ? whisperPayload.words.map((w) => ({ raw: w.word.trim(), start: w.start, end: w.end }))
    : (whisperPayload.text || '')
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => ({ raw: w, start: undefined, end: undefined }));

  const spokenTokens = spokenWordsSource
    .map((w) => ({ ...w, norm: normalizeToken(w.raw) }))
    .filter((w) => w.norm.length > 0);

  // Guard huge inputs by capping LCS matrix at 900x900; fallback to greedy sliding window if larger
  const m = refTokens.length;
  const n = spokenTokens.length;
  const diffTokens: DiffToken[] = [];
  let matchedCount = 0;

  if (m * n <= 810_000 && m > 0 && n > 0) {
    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (refTokens[i].norm === spokenTokens[j].norm) {
          dp[i][j] = 1 + dp[i + 1][j + 1];
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (refTokens[i].norm === spokenTokens[j].norm) {
        diffTokens.push({ word: refTokens[i].raw, status: 'match' });
        matchedCount++;
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        diffTokens.push({ word: refTokens[i].raw, status: 'missed' });
        i++;
      } else {
        const norm = spokenTokens[j].norm;
        diffTokens.push({
          word: spokenTokens[j].raw,
          status: 'extra',
          isFiller: STRICT_FILLERS.has(norm) || CONTEXT_FILLERS.has(norm),
        });
        j++;
      }
    }
    while (i < m) {
      diffTokens.push({ word: refTokens[i].raw, status: 'missed' });
      i++;
    }
    while (j < n) {
      const norm = spokenTokens[j].norm;
      diffTokens.push({
        word: spokenTokens[j].raw,
        status: 'extra',
        isFiller: STRICT_FILLERS.has(norm) || CONTEXT_FILLERS.has(norm),
      });
      j++;
    }
  } else {
    // Fallback linear matching for very long transcripts
    let j = 0;
    for (let i = 0; i < m; i++) {
      let foundAt = -1;
      for (let k = j; k < Math.min(n, j + 8); k++) {
        if (refTokens[i].norm === spokenTokens[k].norm) {
          foundAt = k;
          break;
        }
      }
      if (foundAt !== -1) {
        while (j < foundAt) {
          const norm = spokenTokens[j].norm;
          diffTokens.push({
            word: spokenTokens[j].raw,
            status: 'extra',
            isFiller: STRICT_FILLERS.has(norm) || CONTEXT_FILLERS.has(norm),
          });
          j++;
        }
        diffTokens.push({ word: refTokens[i].raw, status: 'match' });
        matchedCount++;
        j++;
      } else {
        diffTokens.push({ word: refTokens[i].raw, status: 'missed' });
      }
    }
    while (j < n) {
      const norm = spokenTokens[j].norm;
      diffTokens.push({
        word: spokenTokens[j].raw,
        status: 'extra',
        isFiller: STRICT_FILLERS.has(norm) || CONTEXT_FILLERS.has(norm),
      });
      j++;
    }
  }

  const fillerCounts: Record<string, number> = {};
  let totalFillers = 0;
  for (const tok of diffTokens) {
    const norm = normalizeToken(tok.word);
    if (STRICT_FILLERS.has(norm) || (tok.status === 'extra' && CONTEXT_FILLERS.has(norm))) {
      fillerCounts[norm] = (fillerCounts[norm] || 0) + 1;
      totalFillers++;
    }
  }

  const timestamped = (whisperPayload.words || []).filter(
    (w) => typeof w.start === 'number' && typeof w.end === 'number'
  );
  let activeSpanSec = whisperPayload.duration || fallbackDurationSec || 1;
  if (timestamped.length >= 2) {
    const span = timestamped[timestamped.length - 1].end - timestamped[0].start;
    if (span > 0.5) activeSpanSec = span;
  }

  const detectedPauses: DetectedPause[] = [];
  for (let idx = 0; idx < timestamped.length - 1; idx++) {
    const gap = timestamped[idx + 1].start - timestamped[idx].end;
    if (gap >= 0.45) {
      detectedPauses.push({
        afterWord: timestamped[idx].word.trim(),
        nextWord: timestamped[idx + 1].word.trim(),
        durationSec: Number(gap.toFixed(2)),
        kind: gap >= 1.0 ? 'long' : 'short',
      });
    }
  }

  const totalRefWords = refTokens.length;
  const accuracyPct = totalRefWords > 0 ? Math.round((matchedCount / totalRefWords) * 100) : 0;
  const spokenWpm = activeSpanSec > 0 ? Math.round((spokenTokens.length / activeSpanSec) * 60) : 0;
  const missedCount = diffTokens.filter((t) => t.status === 'missed').length;
  const extraCount = diffTokens.filter((t) => t.status === 'extra').length;

  return {
    transcript: whisperPayload.text || '',
    accuracyPct,
    spokenWpm,
    durationSec: Number((whisperPayload.duration || fallbackDurationSec || activeSpanSec).toFixed(1)),
    matchedCount,
    totalRefWords,
    missedCount,
    extraCount,
    fillerCounts,
    totalFillers,
    detectedPauses,
    diffTokens,
  };
}

export function getWordStyle(
  intState: number,
  pacState: number,
  actualDarkMode: boolean
): React.CSSProperties {
  const style: React.CSSProperties = {
    padding: '0px 0px',
    borderRadius: '4px',
    transition: 'all 0.15s ease-in-out',
    color: actualDarkMode ? '#e5e7eb' : '#1f2937',
  };

  if (pacState > 0) {
    if (actualDarkMode) {
      if (pacState === 1) { style.fontWeight = '800'; style.letterSpacing = '1px'; style.color = '#818cf8'; }
      else if (pacState === 2) { style.fontStyle = 'italic'; style.letterSpacing = '-0.5px'; style.color = '#fbbf24'; }
      else if (pacState === 3) { style.fontWeight = '900'; style.textTransform = 'uppercase'; style.fontSize = '1.1em'; style.color = '#fb7185'; }
      else if (pacState === 4) { style.fontSize = '0.85em'; style.color = '#9ca3af'; }
    } else {
      if (pacState === 1) { style.fontWeight = '800'; style.letterSpacing = '1px'; style.color = '#4338ca'; }
      else if (pacState === 2) { style.fontStyle = 'italic'; style.letterSpacing = '-0.5px'; style.color = '#d97706'; }
      else if (pacState === 3) { style.fontWeight = '900'; style.textTransform = 'uppercase'; style.fontSize = '1.1em'; style.color = '#be123c'; }
      else if (pacState === 4) { style.fontSize = '0.85em'; style.color = '#9ca3af'; }
    }
  } else {
    if (actualDarkMode) {
      if (intState === 1) { style.backgroundColor = 'rgba(59, 130, 246, 0.25)'; style.color = '#93c5fd'; style.padding = '0px 3px'; }
      else if (intState === 2) { style.backgroundColor = 'rgba(34, 197, 94, 0.25)'; style.color = '#86efac'; style.padding = '0px 3px'; }
      else if (intState === 3) { style.backgroundColor = 'rgba(239, 68, 68, 0.25)'; style.color = '#fca5a5'; style.padding = '0px 3px'; }
    } else {
      if (intState === 1) { style.backgroundColor = '#bfdbfe'; style.padding = '0px 3px'; style.color = '#1e3a8a'; }
      else if (intState === 2) { style.backgroundColor = '#bbf7d0'; style.padding = '0px 3px'; style.color = '#14532d'; }
      else if (intState === 3) { style.backgroundColor = '#fecaca'; style.padding = '0px 3px'; style.color = '#7f1d1d'; }
    }
  }

  return style;
}

export function countActiveMarks(
  wordIntonations: number[],
  wordPacings: number[],
  spaceIntonations: number[]
): number {
  let total = 0;
  for (const v of wordIntonations) if (v > 0) total++;
  for (const v of wordPacings) if (v > 0) total++;
  for (const v of spaceIntonations) if (v > 0) total++;
  return total;
}
