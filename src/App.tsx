import React, { useState, useEffect, useRef, useMemo } from 'react';
import YouTube from 'react-youtube';
import { motion } from 'motion/react';
const ytOpts = { width: "100%", height: "100%", playerVars: { autoplay: 0 } };



// Set to true to re-enable Deep AI word alignment & phonetic analysis UI
const ENABLE_DEEP_AI = false;

export default function App() {
  const [inputText, setInputText] = useState("");
  const [isPracticing, setIsPracticing] = useState(false);
  const [activeTool, setActiveTool] = useState("intonation"); 
  const [activeInfo, setActiveInfo] = useState<string | null>(null);
  
  const [parsedChunks, setParsedChunks] = useState([]);
  const [prompterChunks, setPrompterChunks] = useState<any[] | null>(null);
  const [prompterVersion, setPrompterVersion] = useState(0);
  const [totalWords, setTotalWords] = useState(0);
  
  const [activeTedTalk, setActiveTedTalk] = useState(null);
  const playerRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const tedVideoRef = useRef<HTMLVideoElement | null>(null);
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [syncOffset, setSyncOffset] = useState(0);
  const [tedSeekTime, setTedSeekTime] = useState(0);
  const [manualSyncOffset, setManualSyncOffset] = useState(0.5);



  const [wordIntonations, setWordIntonations] = useState([]);
  const [wordPacings, setWordPacings] = useState([]);
  const [spaceIntonations, setSpaceIntonations] = useState([]);
  const [spacePacings, setSpacePacings] = useState([]);
  const [customVideoId, setCustomVideoId] = useState("");
  const [analysisMode, setAnalysisMode] = useState<'fast' | 'deep'>('fast');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState("");
  const [chunkStart, setChunkStart] = useState<number | null>(null);
  const [totalVideoDuration, setTotalVideoDuration] = useState<number>(0);
  
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [pdfProgress, setPdfProgress] = useState({ current: 0, total: 0 });
  const [saveToast, setSaveToast] = useState(false);
  const [isLegendVisible, setIsLegendVisible] = useState(true);
  const [isControlsVisible, setIsControlsVisible] = useState(true);
  const skipSaveRef = useRef(true); 

  // ── THEME STATE ────────────────────────────────────────────────────────
  const [isDarkMode, setIsDarkMode] = useState(true);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // ── AI TTS STATE ───────────────────────────────────────────────────────
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState(null);

  // ── CONNECTED SPEECH GENERATOR STATE ──────────────────────────────────
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [generatedScenarioToast, setGeneratedScenarioToast] = useState<{ scenario: string; isProfessional: boolean } | null>(null);

  // ── TELEPROMPTER STATE ─────────────────────────────────────────────────
  const [isTeleprompterMode, setIsTeleprompterMode] = useState(false);

  useEffect(() => {
    let interval;
    if (activeTedTalk && isPracticing) {
      interval = setInterval(async () => {
        if (isTeleprompterMode) return; // Skip updating video time when in prompter to save CPU
        try {
          if (playerRef.current && playerRef.current.getCurrentTime) {
            try { Promise.resolve(playerRef.current.getCurrentTime()).then(time => { setVideoCurrentTime(time || 0); }).catch(e => console.error("time error", e)); } catch(e) {}
          }
        } catch (e) {}
      }, 250);
    }
    return () => clearInterval(interval);
  }, [activeTedTalk, isPracticing, isTeleprompterMode]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(0.4); 
  const teleprompterRef = useRef(null);
  const exactScrollRef = useRef(0); 
  const speedRef = useRef(scrollSpeed); 
  
  const elapsedTimeRef = useRef(0);
  const timerDomRef = useRef(null);

  const formatTime = (totalSeconds) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    let interval;
    if (isPlaying) {
      interval = setInterval(() => {
        elapsedTimeRef.current += 1;
        if (timerDomRef.current) {
          timerDomRef.current.innerText = formatTime(elapsedTimeRef.current);
        }
      }, 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isPlaying]);

  useEffect(() => {
    speedRef.current = scrollSpeed;
  }, [scrollSpeed]);

  // ── RECORDING STATE ────────────────────────────────────────────────────
  const [isRecording, setIsRecording] = useState(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const startActualRecording = async () => {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mediaRecorder = new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;
        audioChunksRef.current = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        mediaRecorder.onstop = () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const audioUrl = URL.createObjectURL(audioBlob);
          setRecordedAudioUrl(audioUrl);
          stream.getTracks().forEach(track => track.stop()); 
        };

        mediaRecorder.start();
        setIsRecording(true);
        setRecordedAudioUrl(null); 
        
        if (!isPlaying) setIsPlaying(true);
      } catch (err) {
        console.error("Error accessing microphone:", err);
        setModalConfig({
          isOpen: true,
          title: 'Microphone Error',
          message: 'Could not access the microphone. Please check your browser permissions.',
          isAlert: true,
          confirmText: 'Okay',
          confirmStyle: 'primary',
          onConfirm: closeModal
        });
      }
  };

  const toggleRecording = async (e) => {
    if (e) e.preventDefault();

    localStorage.setItem('speech-markup-v1', JSON.stringify({
      text: inputText,
      activeTedTalk,
      wordIntonations,
      wordPacings,
      spaceIntonations,
      spacePacings,
    }));

    if (isRecording) {
      if (mediaRecorderRef.current) mediaRecorderRef.current.stop();
      setIsRecording(false);
    } else {
        const hasSeenWarning = localStorage.getItem('elite-speech-mic-warning');
        
        if (!hasSeenWarning) {
          setModalConfig({
            isOpen: true,
            title: 'First-time Mic Setup',
            message: 'If this is your first time granting microphone access, your browser may automatically refresh and unsaved data will be lost. Make sure you have exported a backup of your script before proceeding.',
            isAlert: false,
            confirmText: 'Proceed to Record',
            confirmStyle: 'primary',
            onConfirm: () => {
               localStorage.setItem('elite-speech-mic-warning', 'true');
               closeModal();
               setTimeout(() => startActualRecording(), 400);
            }
          });
        } else {
            startActualRecording();
        }
    }
  };

  // ── SCRIPT DICTATION & MIC DEVICE SELECTION ─────────────────────────────
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioDevice, setSelectedAudioDevice] = useState<string>('');
  const [isDictating, setIsDictating] = useState(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [audioVolumeLevel, setAudioVolumeLevel] = useState<number>(0);

  const isDictatingRef = useRef(false);
  const baselineTextRef = useRef<string>('');
  const initialDictationTextRef = useRef<string>('');
  const speechRecognitionRef = useRef<any>(null);
  const dictationRecorderRef = useRef<MediaRecorder | null>(null);
  const dictationChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  // ── SCRIPT CHECK & LOGICAL CORRECTION STATE ────────────────────────────
  const [isCheckingScript, setIsCheckingScript] = useState(false);
  const [pendingCorrections, setPendingCorrections] = useState<any[]>([]);
  const [showCorrectionsBanner, setShowCorrectionsBanner] = useState(false);

  const loadAudioDevices = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter(d => d.kind === 'audioinput');
      setAudioDevices(audioInputs);
      if (audioInputs.length > 0 && !selectedAudioDevice) {
        setSelectedAudioDevice(audioInputs[0].deviceId);
      }
    } catch (err) {
      console.error("Error enumerating devices:", err);
    }
  };

  useEffect(() => {
    loadAudioDevices();
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      const handleDeviceChange = () => loadAudioDevices();
      navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
      };
    }
  }, []);

  const requestMicPermissionAndLoadDevices = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedAudioDevice ? { deviceId: { exact: selectedAudioDevice } } : true
      });
      stream.getTracks().forEach(track => track.stop());
      await loadAudioDevices();
    } catch (err) {
      console.error("Mic permission error:", err);
    }
  };

  const toggleDictation = async () => {
    if (isDictating || isDictatingRef.current) {
      // STOP DICTATION
      isDictatingRef.current = false;
      setIsDictating(false);

      if (speechRecognitionRef.current) {
        try { speechRecognitionRef.current.stop(); } catch (e) {}
        speechRecognitionRef.current = null;
      }

      if (dictationRecorderRef.current && dictationRecorderRef.current.state !== 'inactive') {
        setIsTranscribingAudio(true);
        setInterimTranscript('Processing spoken text...');

        dictationRecorderRef.current.onstop = async () => {
          try {
            const blob = new Blob(dictationChunksRef.current, { type: dictationRecorderRef.current?.mimeType || 'audio/webm' });

            if (audioStreamRef.current) {
              audioStreamRef.current.getTracks().forEach(t => t.stop());
              audioStreamRef.current = null;
            }
            if (audioContextRef.current) {
              try { audioContextRef.current.close(); } catch (e) {}
              audioContextRef.current = null;
            }
            setAudioVolumeLevel(0);

            // Check if WebSpeech API already captured text during dictation
            const initialText = initialDictationTextRef.current.trim();
            const currentBase = baselineTextRef.current.trim();
            const hasWebSpeechText = currentBase !== initialText;

            if (!hasWebSpeechText && blob.size > 1000) {
              const reader = new FileReader();
              reader.readAsDataURL(blob);
              reader.onloadend = async () => {
                const base64Audio = reader.result as string;
                try {
                  const res = await fetch('/api/transcribe-audio', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ audioBase64: base64Audio, mimeType: blob.type })
                  });

                  if (res.ok) {
                    const data = await res.json();
                    const finalText = data.text ? data.text.trim() : '';
                    if (finalText) {
                      const base = initialDictationTextRef.current.trim();
                      setInputText(base ? `${base} ${finalText}` : finalText);
                    }
                  }
                } catch (err) {
                  console.error("Transcribe API error:", err);
                } finally {
                  setIsTranscribingAudio(false);
                  setInterimTranscript('');
                }
              };
            } else {
              setIsTranscribingAudio(false);
              setInterimTranscript('');
            }
          } catch (err) {
            console.error("Error processing recording:", err);
            setIsTranscribingAudio(false);
            setInterimTranscript('');
          }
        };

        try {
          dictationRecorderRef.current.requestData();
          dictationRecorderRef.current.stop();
        } catch (e) {}
      } else {
        if (audioStreamRef.current) {
          audioStreamRef.current.getTracks().forEach(t => t.stop());
          audioStreamRef.current = null;
        }
        if (audioContextRef.current) {
          try { audioContextRef.current.close(); } catch (e) {}
          audioContextRef.current = null;
        }
        setAudioVolumeLevel(0);
        setIsTranscribingAudio(false);
        setInterimTranscript('');
      }
      return;
    }

    // START DICTATION
    initialDictationTextRef.current = inputText;
    baselineTextRef.current = inputText;
    isDictatingRef.current = true;
    setIsDictating(true);
    setIsTranscribingAudio(false);
    setInterimTranscript('Listening... speak now');

    // 1. Web Speech API for INSTANT live streaming words directly on screen
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event: any) => {
          let finalConcat = '';
          let currentInterim = '';

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalConcat += transcript + ' ';
            } else {
              currentInterim += transcript;
            }
          }

          if (finalConcat) {
            const currentBase = baselineTextRef.current.trim();
            baselineTextRef.current = currentBase
              ? `${currentBase} ${finalConcat.trim()}`
              : finalConcat.trim();
            setInputText(baselineTextRef.current);
            setInterimTranscript('');
          } else if (currentInterim) {
            setInterimTranscript(currentInterim);
            const currentBase = baselineTextRef.current.trim();
            setInputText(currentBase ? `${currentBase} ${currentInterim}` : currentInterim);
          }
        };

        recognition.onerror = (err: any) => {
          console.warn("Speech recognition notice:", err?.error || err);
        };

        recognition.onend = () => {
          if (isDictatingRef.current) {
            try { recognition.start(); } catch (e) {}
          }
        };

        recognition.start();
        speechRecognitionRef.current = recognition;
      } catch (e) {
        console.warn("WebSpeech init notice:", e);
      }
    }

    // 2. MediaRecorder audio stream for volume meter + robust single-call fallback on stop
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedAudioDevice 
          ? { deviceId: { exact: selectedAudioDevice }, echoCancellation: true, noiseSuppression: true } 
          : { echoCancellation: true, noiseSuppression: true }
      });
      audioStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateVolume = () => {
          if (!audioStreamRef.current || !isDictatingRef.current) return;
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
          const avg = sum / dataArray.length;
          setAudioVolumeLevel(Math.min(100, Math.round((avg / 128) * 100)));
          requestAnimationFrame(updateVolume);
        };
        updateVolume();
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm') 
        ? 'audio/webm' 
        : MediaRecorder.isTypeSupported('audio/mp4') 
          ? 'audio/mp4' 
          : '';

      const mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      dictationRecorderRef.current = mediaRecorder;
      dictationChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          dictationChunksRef.current.push(e.data);
        }
      };

      mediaRecorder.start(250);

    } catch (e: any) {
      console.warn("Mic MediaRecorder notice:", e);
    }
  };

  const handleCheckScript = async () => {
    if (!inputText.trim() || isCheckingScript) return;
    setIsCheckingScript(true);

    try {
      const res = await fetch('/api/check-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: inputText })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to check script');
      }

      const data = await res.json();
      const correctionsList = Array.isArray(data.corrections) ? data.corrections : [];
      setPendingCorrections(correctionsList);
      setShowCorrectionsBanner(true);
    } catch (err: any) {
      console.error("Check script error:", err);
      setModalConfig({
        isOpen: true,
        title: 'Script Check Issue',
        message: err.message || 'Could not check script with AI. Please try again.',
        isAlert: true,
        confirmText: 'Okay',
        confirmStyle: 'primary',
        onConfirm: closeModal
      });
    } finally {
      setIsCheckingScript(false);
    }
  };

  // ── CONNECTED SPEECH AUTO-ANNOTATOR ──────────────────────────────────────
  const autoAnnotateConnectedSpeech = (text: string, chunksInput?: any[]) => {
    let chunks = chunksInput;
    if (!chunks) {
      const parsed = doParse(text);
      chunks = parsed.chunks;
    }
    const words: Array<{ text: string; index: number; isLastInChunk: boolean }> = [];
    chunks.forEach(chunk => {
      if (chunk.type === 'text' && chunk.words) {
        chunk.words.forEach((w: any) => words.push(w));
      }
    });

    const spaceStates = new Array(words.length).fill(0);

    const roundedVowelWords = new Set([
      'go', 'who', 'blue', 'you', 'two', 'do', 'no', 'so', 'to', 'through', 'how', 'now', 'new', 'too', 'know', 'show', 'glow', 'slow', 'flow', 'grow', 'throw', 'due', 'clue', 'true', 'sue', 'view', 'flew', 'drew', 'value', 'into', 'onto'
    ]);

    const frontVowelWords = new Set([
      'i', 'my', 'by', 'try', 'why', 'hi', 'high', 'fly', 'buy', 'guy', 'tie', 'die', 'lie', 'three', 'she', 'he', 'we', 'be', 'see', 'me', 'free', 'tree', 'key', 'tea', 'sea', 'they', 'say', 'day', 'way', 'may', 'pay', 'lay', 'play', 'stay', 'gray', 'today', 'away', 'the'
    ]);

    for (let i = 0; i < words.length - 1; i++) {
      const curr = words[i];
      const next = words[i + 1];

      if (curr.isLastInChunk) continue;

      const currRaw = curr.text;
      if (/[.!?;:]/.test(currRaw)) continue;

      const cleanCurr = currRaw.toLowerCase().replace(/[^a-z]/g, '');
      const cleanNext = next.text.toLowerCase().replace(/[^a-z]/g, '');

      if (!cleanCurr || !cleanNext) continue;

      const isYuSound = (word: string): boolean => {
        if (/^(euro|europ|euph|eulog|euphem)/.test(word)) return true;
        if (/^(ubiq|ukul)/.test(word)) return true;
        if (/^(univ|unit|unif|uniq|unio|unic|unil|unis|unan)/.test(word)) return true;
        if (/^us[eau]/.test(word)) return true; // use, useful, user, usage, usual, usually
        if (/^(util|uten|utop)/.test(word)) return true; // utility, utilize, utensil, utopia
        return false;
      };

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
  };

  const autoAnnotateStress = (text: string, chunksInput?: any[]) => {
    let chunks = chunksInput;
    if (!chunks) {
      const parsed = doParse(text);
      chunks = parsed.chunks;
    }
    const words: Array<{ text: string; index: number }> = [];
    chunks.forEach((chunk: any) => {
      if (chunk.type === 'text' && chunk.words) {
        chunk.words.forEach((w: any) => words.push(w));
      }
    });

    const wordStates = new Array(words.length).fill(0);

    const functionWords = new Set([
      'a', 'an', 'the',
      'in', 'on', 'at', 'to', 'for', 'from', 'with', 'by', 'of', 'about', 'into', 'onto', 'through', 'over', 'under', 'above', 'below', 'behind', 'near', 'between', 'off', 'up', 'down', 'out',
      'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'its', 'our', 'their', 'mine', 'yours', 'hers', 'ours', 'theirs',
      'this', 'that', 'these', 'those', 'who', 'whom', 'whose', 'which', 'what',
      'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
      'and', 'but', 'or', 'nor', 'so', 'yet', 'because', 'although', 'if', 'when', 'while', 'as', 'than', 'that', 'since', 'unless'
    ]);

    words.forEach((w) => {
      const clean = w.text.toLowerCase().replace(/[^a-z]/g, '');
      if (clean && !functionWords.has(clean)) {
        wordStates[w.index] = 1; // 1 = Stress
      }
    });

    return wordStates;
  };

  const autoAnnotateIntonation = (text: string, chunksInput?: any[]) => {
    let chunks = chunksInput;
    if (!chunks) {
      const parsed = doParse(text);
      chunks = parsed.chunks;
    }
    const words: Array<{ text: string; index: number }> = [];
    chunks.forEach((chunk: any) => {
      if (chunk.type === 'text' && chunk.words) {
        chunk.words.forEach((w: any) => words.push(w));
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
  };

  const handleGenerateConnectedSpeechScript = async (mode?: 'casual' | 'business') => {
    setIsGeneratingScript(true);
    setGeneratedScenarioToast(null);
    try {
      const res = await fetch('/api/generate-connected-speech', { 
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to generate connected speech text');
      }
      const data = await res.json();
      if (data.text) {
        setInputText(data.text);
        const parsed = doParse(data.text);
        setParsedChunks(parsed.chunks);
        setTotalWords(parsed.count);
        setWordIntonations(new Array(parsed.count).fill(0));
        setWordPacings(new Array(parsed.count).fill(0));
        setSpacePacings(new Array(parsed.count).fill(0));
        setSpaceIntonations(new Array(parsed.count).fill(0));

        setActiveTool("connected");
        setIsPracticing(true);

        if (data.scenario) {
          setGeneratedScenarioToast({
            scenario: data.scenario,
            isProfessional: !!data.isProfessional
          });
          setTimeout(() => setGeneratedScenarioToast(null), 8000);
        }
      }
    } catch (err: any) {
      console.error("Connected speech script generation error:", err);
      setModalConfig({
        isOpen: true,
        title: 'Script Generator Error',
        message: err.message || 'Could not generate connected speech scenario. Please verify your API keys in Settings.',
        isAlert: true,
        confirmText: 'Okay',
        confirmStyle: 'primary',
        onConfirm: closeModal
      });
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const handleAcceptCorrection = (corr: { original: string; replacement: string; reason: string }, index: number) => {
    if (corr.original) {
      const escaped = corr.original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      setInputText(prev => prev.replace(regex, corr.replacement));
    }
    setPendingCorrections(prev => prev.filter((_, i) => i !== index));
  };

  const handleIgnoreCorrection = (index: number) => {
    setPendingCorrections(prev => prev.filter((_, i) => i !== index));
  };

  const handleAcceptAllCorrections = () => {
    if (!pendingCorrections || pendingCorrections.length === 0) return;
    let updatedText = inputText;
    pendingCorrections.forEach(corr => {
      if (corr.original) {
        const escaped = corr.original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        updatedText = updatedText.replace(regex, corr.replacement);
      }
    });
    setInputText(updatedText);
    setPendingCorrections([]);
  };

  const handleDismissAllCorrections = () => {
    setPendingCorrections([]);
  };

  useEffect(() => {
    let scrollFrame;
    if (isTeleprompterMode && isPlaying && teleprompterRef.current) {
      exactScrollRef.current = teleprompterRef.current.scrollTop;
      
      let lastTime = performance.now();
      const scroll = (time) => {
        if (teleprompterRef.current) {
          const currentScroll = teleprompterRef.current.scrollTop;
          const dt = time - lastTime;
          lastTime = time;

          // High threshold prevents tablet smooth scrolling from fighting the JS
          if (Math.abs(currentScroll - exactScrollRef.current) > 25) {
            exactScrollRef.current = currentScroll;
          }

          const frameSpeed = speedRef.current * (dt / 16.666);
          exactScrollRef.current += frameSpeed;
          teleprompterRef.current.scrollTop = exactScrollRef.current;
        }
        scrollFrame = requestAnimationFrame(scroll);
      };
      scrollFrame = requestAnimationFrame(scroll);
    }
    return () => cancelAnimationFrame(scrollFrame);
  }, [isTeleprompterMode, isPlaying]); 

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target && e.target.isContentEditable) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (!isTeleprompterMode && !isPracticing) return; 
      
      if (isPracticing && activeTedTalk && !isTeleprompterMode) {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        
        if (e.code === 'Space') {
          if (playerRef.current && playerRef.current.getPlayerState) {
            e.preventDefault();
            try {
              const state = playerRef.current.getPlayerState();
              if (state === 1) playerRef.current.pauseVideo();
              else playerRef.current.playVideo();
            } catch (err) {}
          } else {
            // For TED talks, if focus is lost, space will scroll the page.
            // We prevent it and refocus the iframe. User will need to press space again,
            // or we just let it scroll if they want? Better to prevent and refocus.
            e.preventDefault();
            const iframe = document.querySelector('iframe');
            if (iframe) iframe.focus();
          }
        } else if (e.code === 'ArrowLeft') {
          if (playerRef.current && playerRef.current.seekTo) {
            e.preventDefault();
            try {
               const currentTime = playerRef.current.getCurrentTime();
               playerRef.current.seekTo(Math.max(0, currentTime - 5));
            } catch (err) {}
          } else {
            e.preventDefault();
            const iframe = document.querySelector('iframe');
            if (iframe) iframe.focus();
          }
        } else if (e.code === 'ArrowRight') {
          if (playerRef.current && playerRef.current.seekTo) {
            e.preventDefault();
            try {
               const currentTime = playerRef.current.getCurrentTime();
               playerRef.current.seekTo(currentTime + 5);
            } catch (err) {}
          } else {
            e.preventDefault();
            const iframe = document.querySelector('iframe');
            if (iframe) iframe.focus();
          }
        }
      }

      if (isTeleprompterMode) {
        if (!e.target || !e.target.isContentEditable) {
          if (e.code === 'Space') {
            e.preventDefault(); 
            setIsPlaying(prev => !prev);
          } else if (e.code === 'ArrowUp') {
            e.preventDefault(); 
            setScrollSpeed(prev => Math.min(1.0, parseFloat((prev + 0.05).toFixed(2))));
          } else if (e.code === 'ArrowDown') {
            e.preventDefault(); 
            setScrollSpeed(prev => Math.max(0.1, parseFloat((prev - 0.05).toFixed(2))));
          }
        }
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTeleprompterMode, isPracticing, activeTedTalk, customVideoId]);

  // ── MODAL STATE ────────────────────────────────────────────────────────
  const [modalConfig, setModalConfig] = useState({ isOpen: false, title: '', message: '', onConfirm: null, isAlert: false, confirmText: 'Confirm', confirmStyle: 'destructive' });
  const closeModal = () => setModalConfig({ isOpen: false, title: '', message: '', onConfirm: null, isAlert: false, confirmText: 'Confirm', confirmStyle: 'destructive' });

  const [manualTranscriptConfig, setManualTranscriptConfig] = useState({ isOpen: false, videoId: '', text: '' });
  
  const handleManualTranscriptSubmit = () => {
    const text = manualTranscriptConfig.text;
    const videoId = manualTranscriptConfig.videoId;
    if (!text.trim()) {
      setManualTranscriptConfig(prev => ({ ...prev, isOpen: false }));
      return;
    }
    
    const globalTimeRegex = /(?:^|\s)\[?\s*(?:(\d{1,3}):)?(\d{1,2}):(\d{2})\s*\]?(?:\s*-?\s*)?(?:\d+\s*(?:minute[s]?(?:,\s*\d+\s*second[s]?)?|second[s]?))?/g;
    const groupedTranscript = [];
    let lastIndex = 0;
    let currentTime = 0;
    let match;
    
    while ((match = globalTimeRegex.exec(text)) !== null) {
      const textBefore = text.substring(lastIndex, match.index).replace(/\s+/g, ' ').trim();
      if (textBefore) {
        groupedTranscript.push({ time: currentTime, text: textBefore });
      }
      
      let h = 0, m = 0, s = 0;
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
    
    // fallback if no timestamps were found
    const hasTimestamps = groupedTranscript.length > 1 || (groupedTranscript.length === 1 && groupedTranscript[0].time > 0);
    if (!hasTimestamps) {
      // Preserve the user's paragraph/line structure instead of slicing mid-sentence every 40 words
      const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
      const blocks = normalized.split(/\n+/).map(b => b.trim()).filter(Boolean);
      let chunkStartTime = 0;

      groupedTranscript.length = 0; // clear

      blocks.forEach((block) => {
        groupedTranscript.push({ time: chunkStartTime, text: block });
        const wordCount = block.split(/\s+/).filter(Boolean).length;
        chunkStartTime += Math.max(1, Math.round(wordCount / 2.5)); // approx 150 wpm
      });
    }

    const customTalk = {
      id: 'custom-' + videoId,
      videoId: videoId,
      transcript: groupedTranscript,
      title: "Custom Video",
      speaker: "Unknown"
    };

    setActiveTedTalk(customTalk);
    setTedSeekTime(0);
    setSyncOffset(0);
    
    const combinedText = hasTimestamps
      ? customTalk.transcript.map(t => t.text).join('\n\n')
      : text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    setInputText(combinedText);
    setIsPracticing(false);
    
    setManualTranscriptConfig({ isOpen: false, videoId: '', text: '' });
    
    setTimeout(() => {
      handleStartPractice(combinedText);
    }, 50);
  };

  // ── SHARED PARSE HELPER ─────────────────────────────────────────────────
  const doParse = (text) => {
    const boldLabels = [
      "Situation:", "What I did:", "Result:", "Reflection:", 
      "Learning:", "How I navigated it:", "What I learned:", 
      "What I changed:", "How I learned:", "How I adapted:", 
      "Why listening mattered:", "How I responded:", 
      "How I reciprocated:", "How I handled it:", "What we did differently:"
    ];
    const normalizedText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const rawLines = normalizedText.split('\n');

    // Trim only outer leading/trailing blank lines while preserving all internal line & paragraph breaks
    let startIdx = 0;
    while (startIdx < rawLines.length && !rawLines[startIdx].trim()) startIdx++;
    let endIdx = rawLines.length - 1;
    while (endIdx >= startIdx && !rawLines[endIdx].trim()) endIdx--;
    const lines = startIdx <= endIdx ? rawLines.slice(startIdx, endIdx + 1) : [];

    let globalWordIndex = 0;
    const chunks = [];

    const pushWords = (lineText) => {
      const rawWords = lineText.trim().split(/\s+/).filter(w => w.length > 0);
      if (rawWords.length === 0) return;
      const chunkWords = rawWords.map((w, idx) => {
        const isLastInChunk = idx === rawWords.length - 1;
        const obj = { text: w, index: globalWordIndex, isLastInChunk };
        globalWordIndex++;
        return obj;
      });
      chunks.push({ type: 'text', words: chunkWords });
    };

    lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) {
        chunks.push({ type: 'empty_line' });
        return;
      }

      const matchedLabel = boldLabels.find(label => trimmed.startsWith(label));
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
  };

  // ── RESTORE SESSION ───────────────────────
  useEffect(() => {
    const saved = localStorage.getItem('speech-markup-v1');
    if (!saved) { skipSaveRef.current = false; return; }
    try {
      const s = JSON.parse(saved);
      if (!s.text?.trim()) { skipSaveRef.current = false; return; }
      let chunksToUse;
      let countToUse;
      if (s.activeTedTalk && s.activeTedTalk.originalText === s.text && s.activeTedTalk.originalChunks) {
        chunksToUse = s.activeTedTalk.originalChunks;
        countToUse = s.activeTedTalk.originalChunks.reduce((acc, c) => acc + (c.words ? c.words.length : 0), 0);
      } else {
        const parsed = doParse(s.text);
        chunksToUse = parsed.chunks;
        countToUse = parsed.count;
      }
      const chunks = chunksToUse;
      const count = countToUse;
      const fill = (arr) => {
        const a = new Array(count).fill(0);
        if (Array.isArray(arr)) arr.slice(0, count).forEach((v, i) => a[i] = v);
        return a;
      };
      setInputText(s.text);
      setParsedChunks(chunks);
setPrompterChunks(null);
      setPrompterVersion(v => v + 1);
      setTotalWords(count);
      setWordIntonations(fill(s.wordIntonations));
      setWordPacings(fill(s.wordPacings));
      setSpaceIntonations(fill(s.spaceIntonations));
      setSpacePacings(fill(s.spacePacings));
      if (s.customVideoId) setCustomVideoId(s.customVideoId);
      if (s.activeTedTalk) setActiveTedTalk(s.activeTedTalk);
      if (typeof s.chunkStart === 'number') setChunkStart(s.chunkStart);
      if (typeof s.totalVideoDuration === 'number') setTotalVideoDuration(s.totalVideoDuration);
      setIsPracticing(true);
    } catch(e) { console.error('Restore failed:', e); }
    setTimeout(() => { skipSaveRef.current = false; }, 500);
  }, []);

  // ── AUTO-SAVE ─────────────────
  useEffect(() => {
    if (skipSaveRef.current || !isPracticing || totalWords === 0) return;
    localStorage.setItem('speech-markup-v1', JSON.stringify({
      text: inputText,
      activeTedTalk,
      wordIntonations,
      wordPacings,
      spaceIntonations,
      spacePacings,
      customVideoId,
      chunkStart,
      totalVideoDuration
    }));
    setSaveToast(true);
    const t = setTimeout(() => setSaveToast(false), 2000);
    return () => clearTimeout(t);
  }, [wordIntonations, wordPacings, spaceIntonations, spacePacings, customVideoId, chunkStart, totalVideoDuration]);

  const handleStartPractice = (overrideText = null) => {
    const textToParse = typeof overrideText === 'string' ? overrideText : inputText;
    if (!textToParse.trim()) return;
    
    if (customVideoId && !activeTedTalk) {
      // Don't overwrite if we're setting it from handleCustomVideoSubmit
      // We will let handleCustomVideoSubmit set the correct object
      setTimeout(() => {
        setActiveTedTalk(prev => {
          if (prev) return prev;
          
          let parsedId = customVideoId;
          try {
            const urlObj = new URL(customVideoId);
            if (urlObj.hostname.includes("youtube.com")) {
              if (urlObj.pathname.startsWith("/shorts/")) {
                parsedId = urlObj.pathname.replace("/shorts/", "").split("/")[0] || customVideoId;
              } else {
                parsedId = urlObj.searchParams.get("v") || customVideoId;
              }
            } else if (urlObj.hostname.includes("youtu.be")) {
              parsedId = urlObj.pathname.slice(1);
            }
          } catch(e) {}
          
          return {
            id: 'custom-' + parsedId,
            videoId: parsedId,
            transcript: [],
            title: "Custom Video",
            speaker: "Unknown"
          };
        });
      }, 0);
    }

    let chunksToUse;
    let countToUse;
    if (activeTedTalk && activeTedTalk.originalText === textToParse && activeTedTalk.originalChunks) {
      chunksToUse = activeTedTalk.originalChunks;
      countToUse = activeTedTalk.originalChunks.reduce((acc, c) => acc + (c.words ? c.words.length : 0), 0);
    } else {
      const parsed = doParse(textToParse);
      chunksToUse = parsed.chunks;
      countToUse = parsed.count;
    }
    setParsedChunks(chunksToUse);
setPrompterChunks(null);
    setTotalWords(countToUse);
    const count = countToUse;

    const nextWordIntonations = new Array(count).fill(0);
    for (let i = 0; i < Math.min(wordIntonations.length, count); i++) {
      nextWordIntonations[i] = wordIntonations[i];
    }

    const nextWordPacings = new Array(count).fill(0);
    for (let i = 0; i < Math.min(wordPacings.length, count); i++) {
      nextWordPacings[i] = wordPacings[i];
    }

    const nextSpaceIntonations = new Array(count).fill(0);
    for (let i = 0; i < Math.min(spaceIntonations.length, count); i++) {
      nextSpaceIntonations[i] = spaceIntonations[i];
    }

    const nextSpacePacings = new Array(count).fill(0);
    for (let i = 0; i < Math.min(spacePacings.length, count); i++) {
      nextSpacePacings[i] = spacePacings[i];
    }

    setWordIntonations(nextWordIntonations);
    setWordPacings(nextWordPacings);
    setSpaceIntonations(nextSpaceIntonations);
    setSpacePacings(nextSpacePacings);

    setIsPracticing(true);

    setTimeout(() => {
      localStorage.setItem('speech-markup-v1', JSON.stringify({
        text: textToParse,
        activeTedTalk,
        wordIntonations: nextWordIntonations,
        wordPacings: nextWordPacings,
        spaceIntonations: nextSpaceIntonations,
        spacePacings: nextSpacePacings,
        customVideoId
      }));
    }, 100);
  };

  const formatSeconds = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleCustomVideoSubmit = async (nextStartTime?: number) => {
    if (!customVideoId) return;
    
    let parsedVideoId = customVideoId;
    let urlForAudio = customVideoId;
    try {
      const urlObj = new URL(customVideoId);
      if (urlObj.hostname.includes("youtube.com")) {
        if (urlObj.pathname.startsWith("/shorts/")) {
          parsedVideoId = urlObj.pathname.replace("/shorts/", "").split("/")[0] || customVideoId;
        } else {
          parsedVideoId = urlObj.searchParams.get("v") || customVideoId;
        }
        urlForAudio = `https://www.youtube.com/watch?v=${parsedVideoId}`;
      } else if (urlObj.hostname.includes("youtu.be")) {
        parsedVideoId = urlObj.pathname.slice(1);
        urlForAudio = `https://www.youtube.com/watch?v=${parsedVideoId}`;
      }
    } catch (e) {
      // Not a valid URL, assume it's an ID
      urlForAudio = `https://www.youtube.com/watch?v=${parsedVideoId}`;
    }

    const isAppend = typeof nextStartTime === 'number';
    const activeStart = isAppend ? (nextStartTime as number) : 0;

    setIsAnalyzing(true);
    if (isAppend) {
      setAnalysisProgress(`Preparing chunk analysis from ${formatSeconds(activeStart)}...`);
    } else {
      setAnalysisProgress(analysisMode === 'fast' ? "Extracting instant plain transcript..." : "Initializing audio analysis request...");
    }

    try {
      let data;
      if (analysisMode === 'fast') {
         const res = await fetch(`/api/transcript?videoId=${encodeURIComponent(parsedVideoId)}`);
         if (!res.ok) {
           const err = await res.json();
           throw new Error(err.error || "Failed to fetch transcript");
         }
         data = await res.json();
      } else {
         // Deep AI Mode
         const analyzeRes = await fetch('/api/analyze-audio', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              url: urlForAudio,
              startTime: activeStart,
              duration: 180
            })
         });
         
         if (analyzeRes.ok) {
            const { jobId } = await analyzeRes.json();
            setAnalysisProgress(isAppend ? "Queueing next chunk..." : "Queueing analysis...");
            
            // Poll status
            let attempts = 0;
            const maxAttempts = 120; // 6 minutes maximum
            while (attempts < maxAttempts) {
                await new Promise(resolve => setTimeout(resolve, 3000));
                const statusRes = await fetch(`/api/analyze-audio/status/${jobId}`);
                if (!statusRes.ok) {
                    throw new Error("Failed to check analysis status.");
                }
                const jobStatus = await statusRes.json();
                if (jobStatus.progress) {
                    setAnalysisProgress(jobStatus.progress);
                }
                if (jobStatus.status === "completed") {
                    data = jobStatus.result;
                    break;
                } else if (jobStatus.status === "failed") {
                    console.error("Job failed:", jobStatus.error);
                    // Fallback to youtube-transcript instead of throwing error
                    setAnalysisProgress("Groq analysis failed. Extracting plain transcript instead...");
                    const res = await fetch(`/api/transcript?videoId=${encodeURIComponent(parsedVideoId)}`);
                    if (!res.ok) {
                      const err = await res.json();
                      throw new Error(err.error || "Failed to fetch transcript");
                    }
                    data = await res.json();
                    break;
                }
                attempts++;
            }
            if (!data) {
                throw new Error("Analysis timed out. Please try again.");
            }
         } else {
            if (isAppend) {
              throw new Error("Groq analysis initialization failed for next chunk.");
            }
            // Fallback to youtube-transcript
            setAnalysisProgress("Groq analysis initialization failed. Extracting plain transcript instead...");
            const res = await fetch(`/api/transcript?videoId=${encodeURIComponent(parsedVideoId)}`);
            if (!res.ok) {
              const err = await res.json();
              throw new Error(err.error || "Failed to fetch transcript");
            }
            data = await res.json();
         }
      }
      
      let groupedTranscript = isAppend && activeTedTalk ? [...activeTedTalk.transcript] : [];
      let combinedText = isAppend && activeTedTalk ? activeTedTalk.originalText : "";
      
      if (data.isGroqAnalyzed) {
         let globalWordIndex = isAppend ? totalWords : 0;
         const chunks = isAppend && activeTedTalk ? [...activeTedTalk.originalChunks] : [];
         
         let currentText = "";
         let currentStartTime: number | null = null;
         let currentSegmentWords: any[] = [];
         
         data.transcript.forEach((segment: any, segmentIndex: number) => {
             if (currentStartTime === null) currentStartTime = segment.time;
             
             const cleanedText = segment.text.replace(/\s+/g, ' ');
             currentText += (currentText ? " " : "") + cleanedText;
             
             if (segment.words) {
                 segment.words.forEach((w: any) => {
                     currentSegmentWords.push(w);
                 });
             }
             
             const isSentenceEnd = /[.?!]["']?\s*$/.test(currentText);
             const isLastSegment = segmentIndex === data.transcript.length - 1;
             
             if ((currentText.length > 250 && isSentenceEnd) || currentText.length > 800 || isLastSegment) {
                 const mappedWords = currentSegmentWords.map((w: any, idx: number) => {
                     const isLastInChunk = idx === currentSegmentWords.length - 1;
                     const obj = { text: w.text, phoneme: w.phoneme, start: w.start, end: w.end, index: globalWordIndex, isLastInChunk };
                     globalWordIndex++;
                     return obj;
                 });
                 
                 if (mappedWords.length > 0) {
                     chunks.push({ type: 'text', words: mappedWords, time: currentStartTime });
                     chunks.push({ type: 'empty_line' });
                     const finalText = currentText.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
                     combinedText += (combinedText ? "\n\n" : "") + finalText;
                     groupedTranscript.push({
                         time: currentStartTime,
                         text: finalText
                     });
                 }
                 
                 currentText = "";
                 currentStartTime = null;
                 currentSegmentWords = [];
             }
         });
         
         const customTalk = {
           id: 'custom-' + parsedVideoId,
           videoId: parsedVideoId,
           transcript: groupedTranscript,
           title: "Custom Video (Analyzed)",
           speaker: "Unknown",
           audioUrl: data.audioUrl,
           videoUrl: data.videoUrl,
           originalChunks: chunks,
           originalText: combinedText
         };
         setActiveTedTalk(customTalk);
         
         if (!isAppend) {
           setTedSeekTime(0);
           setSyncOffset(0);
         }
         setInputText(combinedText);
         
         setParsedChunks(chunks);
setPrompterChunks(null);
         const additionalWordsCount = globalWordIndex - (isAppend ? totalWords : 0);
         setTotalWords(globalWordIndex);
         
         if (isAppend) {
           setWordIntonations(prev => [...prev, ...new Array(additionalWordsCount).fill(0)]);
           setWordPacings(prev => [...prev, ...new Array(additionalWordsCount).fill(0)]);
           setSpaceIntonations(prev => [...prev, ...new Array(additionalWordsCount).fill(0)]);
           setSpacePacings(prev => [...prev, ...new Array(additionalWordsCount).fill(0)]);
         } else {
           setWordIntonations(new Array(globalWordIndex).fill(0));
           setWordPacings(new Array(globalWordIndex).fill(0));
           setSpaceIntonations(new Array(globalWordIndex).fill(0));
           setSpacePacings(new Array(globalWordIndex).fill(0));
         }
         setIsPracticing(true);

         // Set chunk state
         setChunkStart(data.startTime ?? 0);
         setTotalVideoDuration(data.totalDuration ?? 0);
 
      } else {
         // Fallback logic
         let currentText = "";
         let startTime = 0;
         if (data.isPreformatted) {
           for (let i = 0; i < data.transcript.length; i++) {
             groupedTranscript.push({
               time: Math.round(data.transcript[i].offset / 1000),
               text: data.transcript[i].text.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
             });
           }
         } else {
           for (let i = 0; i < data.transcript.length; i++) {
             const item = data.transcript[i];
             if (currentText === "") startTime = item.offset / 1000;
             const cleanedText = item.text.replace(/\s+/g, ' ');
             currentText += (currentText ? " " : "") + cleanedText;
             const isSentenceEnd = /[.?!]["']?\s*$/.test(currentText);
             if ((currentText.length > 250 && isSentenceEnd) || currentText.length > 800 || i === data.transcript.length - 1) {
               groupedTranscript.push({
                 time: Math.round(startTime),
                 text: currentText.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim()
               });
               currentText = "";
             }
           }
         }
 
         const customTalk = {
           id: 'custom-' + parsedVideoId,
           videoId: parsedVideoId,
           transcript: groupedTranscript,
           title: "Custom Video",
           speaker: "Unknown",
           isFastMode: analysisMode === 'fast'
         };
 
         setActiveTedTalk(customTalk);
         setTedSeekTime(0);
         setSyncOffset(0);
         
         combinedText = customTalk.transcript.map(t => t.text).join('\n\n');
         setInputText(combinedText);
         setIsPracticing(false);
         handleStartPractice(combinedText);
         
         setChunkStart(null);
         setTotalVideoDuration(0);
      }
      
    } catch (e: any) {
      if (isAppend) {
         setModalConfig({
           isOpen: true,
           title: 'Chunk Analysis Failed',
           message: e.message || 'There was an issue processing the next audio chunk.',
           isAlert: true,
           confirmText: 'Ok',
           confirmStyle: 'primary',
           onConfirm: () => closeModal()
         });
         return;
      }
      setManualTranscriptConfig({ isOpen: true, videoId: parsedVideoId, text: '' });
      
      const customTalk = {
        id: 'custom-' + parsedVideoId,
        videoId: parsedVideoId,
        transcript: [],
        title: "Custom Video",
        speaker: "Unknown"
      };
      setActiveTedTalk(customTalk);
      setTedSeekTime(0);
      setSyncOffset(0);
      setInputText("");
      setIsPracticing(false);
      setChunkStart(null);
      setTotalVideoDuration(0);
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress("");
    }
  };
  const handleEdit = () => {
    setIsPracticing(false);
    setTedSeekTime(0);
    setSyncOffset(0);
  };

  const resetMarkup = () => {
    setModalConfig({
      isOpen: true,
      title: 'Clear Formatting',
      message: 'Are you sure you want to remove all highlights and pauses? Your text will remain intact.',
      isAlert: false,
      confirmText: 'Clear Formatting',
      confirmStyle: 'destructive',
      onConfirm: () => {
        setWordIntonations(new Array(totalWords).fill(0));
        setWordPacings(new Array(totalWords).fill(0));
        setSpaceIntonations(new Array(totalWords).fill(0));
        setSpacePacings(new Array(totalWords).fill(0));
        closeModal();
      }
    });
  };

  const handleStartOver = () => {
    setModalConfig({
      isOpen: true,
      title: 'Start Over completely?',
      message: 'This will permanently delete your text and all markup. You cannot undo this action.',
      isAlert: false,
      confirmText: 'Delete Everything',
      confirmStyle: 'destructive',
      onConfirm: () => {
        localStorage.removeItem('speech-markup-v1');
        setInputText("");
        setParsedChunks([]);
setPrompterChunks(null);
        setTotalWords(0);
        setWordIntonations([]);
        setWordPacings([]);
        setSpaceIntonations([]);
        setSpacePacings([]);
        setIsPracticing(false);
        setActiveTedTalk(null);
        setCustomVideoId("");
        closeModal();
      }
    });
  };

  // --- TTS AUDIO HELPERS ---
  const base64ToArrayBuffer = (base64) => {
    const binaryString = window.atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  };

  const pcmToWav = (pcmData, sampleRate) => {
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);
    const dataSize = pcmData.byteLength;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeString = (view, offset, string) => {
      for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
      }
    };

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeString(view, 36, 'data');
    view.setUint32(40, dataSize, true);

    for (let i = 0; i < pcmData.length; i++) {
      view.setInt16(44 + i * 2, pcmData[i], true);
    }

    return new Blob([view], { type: 'audio/wav' });
  };

  const handleGenerateAudio = async () => {
    if (!inputText.trim()) return;
    setIsGeneratingAudio(true);
    setGeneratedAudioUrl(null);
    try {
      // Send request securely to the Netlify backend function
      const response = await fetch('/.netlify/functions/generate-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: inputText })
      });
      
      if (!response.ok) throw new Error("TTS request failed on server");
      const result = await response.json();
      
      const audioData = result.audioData;
      const mimeType = result.mimeType;

      if (audioData && mimeType && mimeType.startsWith("audio/")) {
        const sampleRateMatch = mimeType.match(/rate=(\d+)/);
        const sampleRate = sampleRateMatch ? parseInt(sampleRateMatch[1], 10) : 24000;
        
        const pcmData = base64ToArrayBuffer(audioData);
        const pcm16 = new Int16Array(pcmData);
        const wavBlob = pcmToWav(pcm16, sampleRate);
        const audioUrl = URL.createObjectURL(wavBlob);
        setGeneratedAudioUrl(audioUrl);
      } else {
        throw new Error("Invalid audio data received.");
      }

    } catch(e) {
      console.error("TTS Error:", e);
      setModalConfig({
        isOpen: true,
        title: 'Generation Failed',
        message: 'Could not connect to the backend audio server. Once you upload this site to Netlify, this button will function perfectly!',
        isAlert: true,
        confirmText: 'Okay',
        confirmStyle: 'primary',
        onConfirm: closeModal
      });
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const handleSeekVideo = (chunkIndex) => {
    if (!activeTedTalk) return;
    
    let textChunkCount = 0;
    for (let i = 0; i <= chunkIndex; i++) {
      if (parsedChunks[i].type === 'text') {
        textChunkCount++;
      }
    }
    const transcriptIndex = textChunkCount - 1;
    
    if (activeTedTalk.transcript[transcriptIndex]) {
      const time = activeTedTalk.transcript[transcriptIndex].time;
      if (playerRef.current && playerRef.current.seekTo) {
        playerRef.current.seekTo(Math.max(0, time + syncOffset));
        playerRef.current.playVideo();
      } else {
        // For custom iframes where we can't seek the video directly,
        // we reload the iframe with the new start time
        setTedSeekTime(Math.max(0, time + syncOffset));
        setSyncOffset(-time + videoCurrentTime);
      }
    }
  };




  const handlePrompterBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const root = e.currentTarget;
    const newChunks: any[] = [];
    let currentWords: any[] = [];

    const pushParagraph = () => {
      if (currentWords.length > 0) {
        newChunks.push({ type: 'text', words: currentWords });
        currentWords = [];
      }
    };

    const walk = (node: Node) => {
      if (node.nodeName === 'DIV' || node.nodeName === 'P') {
        pushParagraph();
        if (node.textContent?.trim() === '' || (node.childNodes.length === 1 && node.childNodes[0].nodeName === 'BR')) {
          newChunks.push({ type: 'empty_line' });
        }
        node.childNodes.forEach(walk);
        pushParagraph();
        return;
      }

      if (node.nodeName === 'BR') {
        pushParagraph();
        newChunks.push({ type: 'empty_line' });
        return;
      }

      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        if (el.hasAttribute('data-word-index')) {
          const index = parseInt(el.getAttribute('data-word-index') || '-1', 10);
          
          let text = "";
          el.childNodes.forEach(c => {
            if (c.nodeType === Node.TEXT_NODE) {
              text += c.textContent;
            } else if (c.nodeType === Node.ELEMENT_NODE && !(c as HTMLElement).hasAttribute('data-ignore')) {
              text += c.textContent;
            }
          });
          
          text = text.trim();
          if (text) {
            const parts = text.split(/\s+/);
            parts.forEach((p, i) => {
              currentWords.push({ index: i === 0 ? index : -1, text: p });
            });
          }
          return;
        }

        if (el.hasAttribute('data-space-span') || el.hasAttribute('data-ignore')) {
          return;
        }
      }

      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.trim();
        if (text) {
          const parts = text.split(/\s+/);
          parts.forEach(p => {
            currentWords.push({ index: -1, text: p });
          });
        }
        return;
      }

      if (node.childNodes) {
        node.childNodes.forEach(walk);
      }
    };

    root.childNodes.forEach(walk);
    pushParagraph();

    const cleanChunks: any[] = [];
    let lastWasEmpty = true;
    
    for (const c of newChunks) {
      if (c.type === 'empty_line') {
        if (!lastWasEmpty) {
          cleanChunks.push(c);
          lastWasEmpty = true;
        }
      } else if (c.type === 'text' && c.words.length > 0) {
        cleanChunks.push(c);
        lastWasEmpty = false;
      }
    }
    
    if (cleanChunks.length > 0 && cleanChunks[cleanChunks.length - 1].type === 'empty_line') {
      cleanChunks.pop();
    }

    if (cleanChunks.length > 0) {
      setPrompterChunks(cleanChunks);
      setPrompterVersion(v => v + 1);
    } else {
      setPrompterChunks(null);
    }
  };

  const handleWordClick = (index: number, chunkIndex: number, e?: React.MouseEvent) => {
    if (activeTool === "intonation") {
      const newStates = [...wordIntonations];
      newStates[index] = (newStates[index] + 1) % 4; 
      setWordIntonations(newStates);
    } else if (activeTool === "persuasion") { 
      const newStates = [...wordPacings];
      newStates[index] = (newStates[index] + 1) % 5; 
      setWordPacings(newStates);
    } else if (activeTool === "connected") {
      handleSpaceClick(index);
    }
    
    // Return focus to the iframe so keyboard controls keep working natively
    setTimeout(() => {
      const iframe = document.querySelector('iframe');
      if (iframe) iframe.focus();
    }, 10);
  };

  const handleSpaceClick = (index: number) => {
    const newStates = [...spaceIntonations];
    const current = newStates[index] || 0;

    if (activeTool === "connected") {
      // Connected Speech cycles: 0 (none) -> 4 (CV Link) -> 5 (Linking w) -> 6 (Linking j) -> 0
      if (current === 0) newStates[index] = 4;
      else if (current === 4) newStates[index] = 5;
      else if (current === 5) newStates[index] = 6;
      else newStates[index] = 0;
    } else if (activeTool === "intonation") {
      // Intonation cycles: 0 (none) -> 1 (Pause |) -> 2 (Double Pause ||) -> 0
      if (current === 0) newStates[index] = 1;
      else if (current === 1) newStates[index] = 2;
      else newStates[index] = 0;
    } else if (activeTool === "persuasion") {
      // Persuasion cycles: 0 (none) -> 3 (Long Pause [...]) -> 0
      if (current === 0) newStates[index] = 3;
      else newStates[index] = 0;
    } else {
      newStates[index] = (current + 1) % 4;
    }

    setSpaceIntonations(newStates);
    
    setTimeout(() => {
      const iframe = document.querySelector('iframe');
      if (iframe) iframe.focus();
    }, 10);
  };

  const handleApplyConnectedSpeechMarks = () => {
    if (!parsedChunks || parsedChunks.length === 0 || totalWords === 0) return;
    const autoSpaces = autoAnnotateConnectedSpeech(inputText, parsedChunks);
    setSpaceIntonations(autoSpaces);
  };

  const handleApplyStressMarks = () => {
    if (!parsedChunks || parsedChunks.length === 0 || totalWords === 0) return;
    const autoStress = autoAnnotateStress(inputText, parsedChunks);
    setWordIntonations(prev => {
      const next = [...prev];
      autoStress.forEach((val, idx) => {
        if (val === 1) next[idx] = 1;
      });
      return next;
    });
  };

  const handleApplyIntonationMarks = () => {
    if (!parsedChunks || parsedChunks.length === 0 || totalWords === 0) return;
    const autoInto = autoAnnotateIntonation(inputText, parsedChunks);
    setWordIntonations(prev => {
      const next = [...prev];
      autoInto.forEach((val, idx) => {
        if (val !== 0) next[idx] = val;
      });
      return next;
    });
  };

  const executePrint = async () => {
    setIsGeneratingPDF(true);
    setPdfProgress({ current: 0, total: 0 });
    
    const wasDark = document.documentElement.classList.contains('dark');
    if (wasDark) {
      document.documentElement.classList.remove('dark');
    }
    // Always wait for DOM to repaint with PDF export state and light theme styles
    await new Promise(resolve => setTimeout(resolve, 300));

    try {
      const element = document.getElementById('pdf-content');
      if (!element) return;
      const blocks = Array.from(element.querySelectorAll('.print-block'));

      if (blocks.length === 0) {
        setIsGeneratingPDF(false);
        closeModal();
        if (wasDark) document.documentElement.classList.add('dark');
        return;
      }

      const marginIn   = 0.75;
      const pageWIn    = 8.5;
      const pageHIn    = 11;
      const contentWIn = pageWIn - 2 * marginIn;
      const scale      = 2; 

      const { jsPDF } = (window as any).jspdf;
      const pdf = new jsPDF({ unit: 'in', format: 'letter', orientation: 'portrait' });

      let cursorY   = marginIn;
      let firstPage = true;

      let currentBlockIndex = 0;
      setPdfProgress({ current: 0, total: blocks.length });
      for (const block of blocks) {
        currentBlockIndex++;
        setPdfProgress({ current: currentBlockIndex, total: blocks.length });
        setModalConfig(prev => ({ ...prev, confirmText: `Generating (${currentBlockIndex}/${blocks.length})...`, message: `Saving a full video script with multiple pages to PDF can take a significant amount of time.\n\nProcessing document segment ${currentBlockIndex} of ${blocks.length}... Please leave this tab open.` }));
        
        // Give UI a chance to update progress
        await new Promise(resolve => setTimeout(resolve, 10));

        if ((block as HTMLElement).dataset.emptyLine === 'true') {
          if (!firstPage) {
            cursorY += 0.25;
            if (cursorY > pageHIn - marginIn) {
              pdf.addPage();
              cursorY = marginIn;
            }
          }
          continue;
        }
        
        // @ts-ignore
        const canvas = await html2canvas(block, {
          scale,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          onclone: (clonedDoc) => {
            clonedDoc.documentElement.classList.remove('dark');
          }
        });

        const blockHIn = (canvas.height / canvas.width) * contentWIn;

        if (!firstPage && cursorY + blockHIn > pageHIn - marginIn) {
          pdf.addPage();
          cursorY = marginIn;
        }

        pdf.addImage(
          canvas.toDataURL('image/jpeg', 0.98),
          'JPEG',
          marginIn,
          cursorY,
          contentWIn,
          blockHIn
        );

        cursorY += blockHIn + 0.04;
        firstPage = false;
      }

      pdf.save('Elite_Speech_Studio_Script.pdf');
    } catch (err) {
      console.error('PDF generation error:', err);
      setModalConfig({
        isOpen: true,
        title: 'Export Error',
        message: 'We encountered an issue creating your PDF. Please try again.',
        isAlert: true,
        confirmText: 'Okay',
        confirmStyle: 'primary',
        onConfirm: closeModal
      });
    } finally {
      setIsGeneratingPDF(false);
      closeModal();
      if (wasDark) document.documentElement.classList.add('dark');
    }
  };

  const handlePrint = () => {
    setModalConfig({
      isOpen: true,
      title: 'Saving PDF',
      message: 'Saving a full video script with multiple pages to PDF can take a significant amount of time (often a minute or more). Please be patient and leave this tab open while it generates.',
      isAlert: false,
      confirmText: 'Generate PDF',
      confirmStyle: 'primary',
      onConfirm: () => {
        setModalConfig(prev => ({ ...prev, confirmText: 'Generating... Please wait.', onConfirm: null }));
        setTimeout(() => executePrint(), 100);
      }
    });
  };

  const handleExportBackup = () => {
    const state = { text: inputText, activeTedTalk, wordIntonations, wordPacings, spaceIntonations, spacePacings, customVideoId };
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'elite-speech-studio-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const s = JSON.parse(ev.target.result as string);
        if (!s.text?.trim()) throw new Error('Invalid file');
        let chunksToUse;
        let countToUse;
        if (s.activeTedTalk && s.activeTedTalk.originalText === s.text && s.activeTedTalk.originalChunks) {
          chunksToUse = s.activeTedTalk.originalChunks;
          countToUse = s.activeTedTalk.originalChunks.reduce((acc, c) => acc + (c.words ? c.words.length : 0), 0);
        } else {
          const parsed = doParse(s.text);
          chunksToUse = parsed.chunks;
          countToUse = parsed.count;
        }
        const chunks = chunksToUse;
        const count = countToUse;
        const fill = (arr) => {
          const a = new Array(count).fill(0);
          if (Array.isArray(arr)) arr.slice(0, count).forEach((v, i) => a[i] = v);
          return a;
        };
        setInputText(s.text);
        setParsedChunks(chunks);
setPrompterChunks(null);
        setTotalWords(count);
        setWordIntonations(fill(s.wordIntonations));
        setWordPacings(fill(s.wordPacings));
        setSpaceIntonations(fill(s.spaceIntonations));
        setSpacePacings(fill(s.spacePacings));
        if (s.customVideoId) setCustomVideoId(s.customVideoId);
        if (s.activeTedTalk) setActiveTedTalk(s.activeTedTalk);
        setIsPracticing(true);
        localStorage.setItem('speech-markup-v1', JSON.stringify(s));
      } catch(err) {
        setModalConfig({
          isOpen: true,
          title: 'Invalid File',
          message: 'Could not load file. Please ensure it is a valid backup JSON file.',
          isAlert: true,
          confirmText: 'Okay',
          confirmStyle: 'primary',
          onConfirm: closeModal
        });
      }
    };
    reader.readAsText(file);
    e.target.value = ''; 
  };

  // ── DUAL-THEME RENDER HELPERS ─────────────────────────
  const getWordStyle = (index: number): React.CSSProperties => {
    const intState = wordIntonations[index] || 0;
    const pacState = wordPacings[index] || 0;
    
    let style: React.CSSProperties = { padding: '0px 0px', borderRadius: '4px', transition: 'all 0.15s ease-in-out' };
    const actualDarkMode = isDarkMode && !isGeneratingPDF;

    // Base text color
    style.color = actualDarkMode ? '#e5e7eb' : '#1f2937';

    // Apply Persuasion (Slow / Fast / Loud / Soft) - overrides stress and intonation on the word
    if (pacState > 0) {
      if (actualDarkMode) {
        if (pacState === 1) { style.fontWeight = '800'; style.letterSpacing = '1px'; style.color = '#818cf8'; } // Slow
        else if (pacState === 2) { style.fontStyle = 'italic'; style.letterSpacing = '-0.5px'; style.color = '#fbbf24'; } // Fast
        else if (pacState === 3) { style.fontWeight = '900'; style.textTransform = 'uppercase'; style.fontSize = '1.1em'; style.color = '#fb7185'; } // Loud
        else if (pacState === 4) { style.fontSize = '0.85em'; style.color = '#9ca3af'; } // Soft
      } else {
        if (pacState === 1) { style.fontWeight = '800'; style.letterSpacing = '1px'; style.color = '#4338ca'; } // Slow
        else if (pacState === 2) { style.fontStyle = 'italic'; style.letterSpacing = '-0.5px'; style.color = '#d97706'; } // Fast
        else if (pacState === 3) { style.fontWeight = '900'; style.textTransform = 'uppercase'; style.fontSize = '1.1em'; style.color = '#be123c'; } // Loud
        else if (pacState === 4) { style.fontSize = '0.85em'; style.color = '#9ca3af'; } // Soft
      }
    } else {
      // Apply Intonation (Stress / Rising / Falling) if persuasion is not set on this word
      if (actualDarkMode) {
        if (intState === 1) { style.backgroundColor = 'rgba(59, 130, 246, 0.25)'; style.color = '#93c5fd'; style.padding = '0px 3px'; } // Stress
        else if (intState === 2) { style.backgroundColor = 'rgba(34, 197, 94, 0.25)'; style.color = '#86efac'; style.padding = '0px 3px'; } // Rising
        else if (intState === 3) { style.backgroundColor = 'rgba(239, 68, 68, 0.25)'; style.color = '#fca5a5'; style.padding = '0px 3px'; } // Falling
      } else {
        if (intState === 1) { style.backgroundColor = '#bfdbfe'; style.padding = '0px 3px'; style.color = '#1e3a8a'; } // Stress
        else if (intState === 2) { style.backgroundColor = '#bbf7d0'; style.padding = '0px 3px'; style.color = '#14532d'; } // Rising
        else if (intState === 3) { style.backgroundColor = '#fecaca'; style.padding = '0px 3px'; style.color = '#7f1d1d'; } // Falling
      }
    }

    return style;
  };

  const renderSpace = (index: number) => {
    const intState = spaceIntonations[index] || 0;
    
    const baseLight = { backgroundColor: '#f3f4f6', color: '#6b7280', padding: '0 4px', borderRadius: '4px', fontWeight: '800', border: '1px solid #e5e7eb', display: 'inline-block', fontSize: '0.85em', verticalAlign: 'middle' };
    const silenceLight = { backgroundColor: '#111827', color: '#f9fafb', padding: '0 4px', borderRadius: '4px', fontWeight: '800', letterSpacing: '1px', display: 'inline-block', fontSize: '0.85em', verticalAlign: 'middle' };
    
    const baseDark = { backgroundColor: '#27272a', color: '#a1a1aa', padding: '0 4px', borderRadius: '4px', fontWeight: '800', border: '1px solid #3f3f46', display: 'inline-block', fontSize: '0.85em', verticalAlign: 'middle' };
    const silenceDark = { backgroundColor: '#e5e7eb', color: '#111827', padding: '0 4px', borderRadius: '4px', fontWeight: '800', letterSpacing: '1px', display: 'inline-block', fontSize: '0.85em', verticalAlign: 'middle' };

    const actualDarkMode = isDarkMode && !isGeneratingPDF;
    const baseStyle = actualDarkMode ? baseDark : baseLight;
    const silenceStyle = actualDarkMode ? silenceDark : silenceLight;
    
    if (intState === 1) return <span style={baseStyle}>|</span>;
    if (intState === 2) return <span style={baseStyle}>||</span>;
    if (intState === 3) return <span style={silenceStyle}>[...]</span>;
    
    if (intState === 4 || intState === 5 || intState === 6) {
      let color = actualDarkMode ? '#fbbf24' : '#d97706'; // Amber / Yellow for C->V
      let label = 'c→v';

      if (intState === 5) {
        color = actualDarkMode ? '#38bdf8' : '#0284c7'; // Light Blue for /w/
        label = '/w/';
      } else if (intState === 6) {
        color = actualDarkMode ? '#c084fc' : '#9333ea'; // Purple for /j/
        label = '/j/';
      }

      return (
        <span 
          className="relative inline-block align-baseline select-none" 
          title={intState === 4 ? "Consonant-to-Vowel Link" : intState === 5 ? "Linking /w/ Sound" : "Linking /j/ Sound"}
        >
          <span className="select-none text-transparent font-sans">&nbsp;</span>
          <span className="absolute top-[85%] left-1/2 ml-[-10px] pt-0.5 flex flex-col items-center justify-start z-1 cursor-pointer hover:scale-110 transition-transform">
            <svg className="w-5 h-2 overflow-visible block" viewBox="0 0 20 8" fill="none">
              <path d="M 1 1 Q 10 7.5 19 1" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
            </svg>
            <span className="text-[10px] font-bold tracking-tight leading-none block pt-0.5 whitespace-nowrap" style={{ color }}>
              {label}
            </span>
          </span>
        </span>
      );
    }
    
    return <span className="select-none text-transparent font-sans">&nbsp;</span>;
  };

  


  return (
    <div className="max-w-6xl mx-auto space-y-6 flex flex-col min-h-[calc(100vh-4rem)]">
      
      {modalConfig.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
          <div className="bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] rounded-xl p-8 max-w-sm w-full shadow-2xl transform transition-all duration-300">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-3 tracking-wide">{modalConfig.title}</h2>
            <p className="text-gray-600 dark:text-gray-400 mb-8 leading-relaxed text-sm">{modalConfig.message}</p>
            <div className="flex flex-col gap-3">
              <button 
                onClick={modalConfig.onConfirm}
                className={`w-full py-2.5 rounded-lg font-bold tracking-wide text-sm uppercase transition-all shadow-sm ${modalConfig.confirmStyle === 'destructive' ? 'bg-[#ef4444] hover:bg-[#dc2626] text-white' : 'bg-[#2563eb] hover:bg-[#1d4ed8] text-white'}`}
              >
                {modalConfig.confirmText}
              </button>
              {!modalConfig.isAlert && (
                <button 
                  onClick={closeModal}
                  className="w-full py-2.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#27272a] rounded-lg font-bold tracking-wide text-sm uppercase transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {manualTranscriptConfig.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
          <div className="bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] rounded-xl p-8 max-w-2xl w-full shadow-2xl transform transition-all duration-300 max-h-[90vh] flex flex-col">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-2 tracking-wide">Manual Transcript Entry</h2>
            <p className="text-gray-600 dark:text-gray-400 mb-4 text-sm leading-relaxed">
              We couldn't automatically fetch the transcript for this video. You can open the video on YouTube, click "Show transcript", copy the text, and paste it below. 
              <br/>(It's perfectly fine to include timestamps like "0:00" in the text you paste).
            </p>
            <textarea
              className="flex-grow w-full bg-gray-50 dark:bg-[#0e0e10] text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-[#3f3f46] rounded-xl p-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#ffb800] resize-none mb-6 min-h-[300px]"
              placeholder="0:00&#10;Hello everyone, welcome back...&#10;0:04&#10;Today we will be discussing..."
              value={manualTranscriptConfig.text}
              onChange={e => setManualTranscriptConfig(prev => ({ ...prev, text: e.target.value }))}
            />
            <div className="flex gap-3 justify-end mt-auto shrink-0">
              <button 
                onClick={() => setManualTranscriptConfig(prev => ({ ...prev, isOpen: false }))}
                className="px-6 py-2.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#27272a] rounded-lg font-bold tracking-wide text-sm uppercase transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleManualTranscriptSubmit}
                className="px-8 py-2.5 bg-[#ffb800] hover:bg-[#e6a600] text-gray-900 rounded-lg font-bold tracking-wide text-sm uppercase transition-colors shadow-sm"
              >
                Parse & Start
              </button>
            </div>
          </div>
        </div>
      )}

      {isAnalyzing && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] rounded-xl p-8 max-w-md w-full shadow-2xl text-center transform transition-all duration-300 animate-scale-up">
            <div className="flex justify-center mb-6">
              <div className="relative flex items-center justify-center w-16 h-16">
                <span className="absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-20 animate-ping"></span>
                <div className="w-12 h-12 rounded-full border-4 border-blue-500/30 border-t-blue-600 animate-spin"></div>
              </div>
            </div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-2 tracking-wide">Analyzing Audio Delivery</h2>
            <p className="text-sm font-semibold text-blue-600 dark:text-blue-400 mb-4 animate-pulse min-h-[1.5rem]">
              {analysisProgress || "Initiating analysis pipeline..."}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed bg-gray-50 dark:bg-[#1f1f23] p-3 rounded-lg border border-gray-100 dark:border-[#2a2a2e]">
              To process your custom video, Elite Speech Studio fetches the high-quality audio stream and processes it using Groq's high-speed Whisper Large v3 AI, supplemented by local and LLM-based phonetic analysis. This may take <strong>1 to 2 minutes</strong>. Please keep this tab open.
            </p>
          </div>
        </div>
      )}

      <div className="flex-grow space-y-8 mt-4">

        {!isPracticing ? (
          <div className="no-print flex flex-col h-[calc(100dvh-2rem)] md:h-[calc(100vh-8rem)] min-h-[500px] w-full max-w-5xl mx-auto bg-white dark:bg-[#18181b] rounded-xl shadow-2xl border border-gray-200 dark:border-[#27272a] overflow-hidden transition-colors duration-300">
            <div className="min-h-[3.5rem] py-2 bg-gray-50 dark:bg-[#1f1f23] border-b border-gray-200 dark:border-[#3f3f46] flex flex-wrap items-center justify-between px-4 sm:px-6 shrink-0 transition-colors duration-300 gap-3">
              <div className="flex items-center gap-3 shrink-0">
                <img 
                  src="https://storage.googleapis.com/ai-studio-bucket-162400446775-asia-southeast1/site_logo.svg" 
                  alt="Elite Speech Studio Logo" 
                  className="w-7 h-7 object-contain" 
                  referrerPolicy="no-referrer"
                />
                <h1 className="text-sm font-bold tracking-widest text-gray-900 dark:text-gray-100 uppercase font-sans whitespace-nowrap">Elite Speech</h1>
              </div>
              <div className="flex items-center flex-wrap gap-2 sm:gap-3">
                {activeTedTalk && (
                  <div className="flex items-center gap-1.5 bg-[#ffb800]/15 text-[#d97706] dark:text-[#ffb800] px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#ffb800]/30 select-none">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#ffb800] animate-pulse"></span>
                    Video: {activeTedTalk.title || 'Custom'}
                  </div>
                )}
                
                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white cursor-pointer transition-colors flex items-center gap-1.5 bg-white dark:bg-[#27272a] hover:bg-gray-100 dark:hover:bg-[#3f3f46] px-3 py-1.5 rounded-lg border border-gray-300 dark:border-[#3f3f46] shadow-sm whitespace-nowrap">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                  Import Project
                  <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
                </label>

                {ENABLE_DEEP_AI && (
                  <>
                    <div className="hidden sm:block w-px h-4 bg-gray-300 dark:bg-gray-600"></div>

                    <div className="flex items-center bg-gray-200/70 dark:bg-[#27272a] p-0.5 rounded-lg border border-gray-300 dark:border-[#3f3f46] shadow-inner">
                      <button
                        onClick={() => setAnalysisMode('fast')}
                        disabled={isAnalyzing}
                        className={`text-[11px] px-2.5 py-1 rounded-md font-semibold transition-all ${
                          analysisMode === 'fast'
                            ? 'bg-white dark:bg-[#3f3f46] text-gray-900 dark:text-gray-100 shadow-sm border border-gray-200 dark:border-[#4f4f56]'
                            : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
                        }`}
                        title="Instant subtitles directly from YouTube (takes ~1 sec)"
                      >
                        ⚡ Fast Mode
                      </button>
                      <button
                        onClick={() => setAnalysisMode('deep')}
                        disabled={isAnalyzing}
                        className={`text-[11px] px-2.5 py-1 rounded-md font-semibold transition-all ${
                          analysisMode === 'deep'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
                        }`}
                        title="Deep AI word alignment & phonetic analysis (takes ~2 mins)"
                      >
                        🤖 Deep AI
                      </button>
                    </div>
                  </>
                )}

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={customVideoId}
                    onChange={(e) => setCustomVideoId(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customVideoId && !isAnalyzing) {
                        handleCustomVideoSubmit();
                      }
                    }}
                    placeholder={analysisMode === 'fast' ? "YouTube ID or Video URL" : "YouTube URL"}
                    disabled={isAnalyzing}
                    className="text-xs text-gray-900 dark:text-gray-100 bg-white dark:bg-[#1f1f23] px-3 py-1.5 rounded-lg border border-gray-300 dark:border-[#3f3f46] shadow-sm outline-none w-32 sm:w-44 focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
                  />
                  {customVideoId && (
                     <button 
                       onClick={handleCustomVideoSubmit} 
                       disabled={isAnalyzing}
                       className="text-xs bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white px-3 py-1.5 rounded-lg font-semibold transition-colors flex items-center gap-1 shadow-sm shrink-0"
                     >
                       {isAnalyzing ? (
                         <span className="flex items-center gap-1">
                           <svg className="animate-spin h-3 w-3 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                           Loading
                         </span>
                       ) : 'Load Video'}
                     </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex-1 bg-white dark:bg-[#0e0e10] p-6 relative flex flex-col min-h-0 overflow-hidden transition-colors duration-300">
              {/* Speech Dictation & AI Script Correction Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-gray-200 dark:border-[#27272a] shrink-0">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  {/* Audio Input Device Dropdown */}
                  <div className="flex items-center gap-2 bg-gray-50 dark:bg-[#18181b] px-3 py-1.5 rounded-xl border border-gray-200 dark:border-[#27272a] shadow-sm">
                    <svg className="w-4 h-4 text-gray-500 dark:text-gray-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path>
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                      <line x1="12" y1="19" x2="12" y2="22"></line>
                    </svg>
                    <select
                      value={selectedAudioDevice}
                      onChange={(e) => setSelectedAudioDevice(e.target.value)}
                      onFocus={loadAudioDevices}
                      className="text-xs text-gray-700 dark:text-gray-200 bg-transparent font-semibold outline-none cursor-pointer max-w-[130px] sm:max-w-[200px] truncate"
                      title="Select Audio Input Microphone"
                    >
                      <option value="" className="bg-white dark:bg-[#18181b]">Default Microphone</option>
                      {audioDevices.map((device, idx) => (
                        <option key={device.deviceId || idx} value={device.deviceId} className="bg-white dark:bg-[#18181b]">
                          {device.label || `Microphone ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={requestMicPermissionAndLoadDevices}
                      title="Refresh microphone device list"
                      className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-0.5 rounded transition-colors"
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="23 4 23 10 17 10"></polyline>
                        <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                      </svg>
                    </button>
                  </div>

                  {/* Dictate Button */}
                  <button
                    onClick={toggleDictation}
                    disabled={isTranscribingAudio}
                    type="button"
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border shadow-xs ${
                      isTranscribingAudio
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-300 dark:border-blue-800'
                        : isDictating
                          ? 'bg-red-500 text-white border-red-600 animate-pulse'
                          : 'bg-gray-50 hover:bg-gray-100 dark:bg-[#18181b] dark:hover:bg-[#27272a] text-gray-800 dark:text-gray-200 border-gray-200 dark:border-[#27272a]'
                    }`}
                    title={isDictating ? "Click to stop dictating" : "Speak into microphone to dictate script"}
                  >
                    {isTranscribingAudio ? (
                      <>
                        <svg className="animate-spin h-3.5 w-3.5 text-blue-600 dark:text-blue-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Transcribing spoken audio...
                      </>
                    ) : isDictating ? (
                      <>
                        <div className="w-2 h-2 rounded-full bg-white animate-ping" />
                        Listening... (Stop)
                      </>
                    ) : (
                      <>
                        <div className="w-2 h-2 rounded-full bg-red-500" />
                        Dictate Script
                      </>
                    )}
                  </button>

                  {/* Audio Volume Bar Indicator when Dictating */}
                  {isDictating && (
                    <div className="flex items-center gap-1.5 bg-gray-100 dark:bg-[#1f1f23] px-2.5 py-1 rounded-lg border border-gray-200 dark:border-[#27272a]">
                      <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-tight">Mic Level</span>
                      <div className="w-12 h-2 bg-gray-200 dark:bg-[#27272a] rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-emerald-500 transition-all duration-75" 
                          style={{ width: `${Math.max(5, audioVolumeLevel)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {(isDictating || isTranscribingAudio) && interimTranscript && (
                    <span className="text-xs text-amber-600 dark:text-amber-400 font-medium italic animate-pulse truncate max-w-[180px] sm:max-w-[280px]">
                      "{interimTranscript}"
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Checked AI Logic Correction Button */}
                  <button
                    onClick={handleCheckScript}
                    disabled={isCheckingScript || !inputText.trim()}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-200 dark:disabled:bg-[#27272a] text-white dark:disabled:text-gray-500 text-xs font-bold rounded-xl transition-all shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                    title="Run AI logical check to analyze homophones, mispronounced words, and punctuation"
                  >
                    {isCheckingScript ? (
                      <>
                        <svg className="animate-spin h-3.5 w-3.5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Checking Logic...
                      </>
                    ) : (
                      <>
                        <svg className="w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                        Logic Check
                      </>
                    )}
                  </button>

                  {/* Generate Connected Speech Script Buttons with Casual / Business options */}
                  <div className="flex items-center bg-purple-50 dark:bg-purple-950/40 p-1 rounded-xl border border-purple-200/80 dark:border-purple-800/60 shadow-xs gap-1">
                    <span className="text-[11px] font-bold text-purple-900 dark:text-purple-200 px-1.5 flex items-center gap-1">
                      {isGeneratingScript ? (
                        <svg className="animate-spin h-3.5 w-3.5 text-purple-600 dark:text-purple-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                      ) : (
                        <svg className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
                        </svg>
                      )}
                      {isGeneratingScript ? "Generating..." : "Generate Connected Speech:"}
                    </span>
                    <button
                      onClick={() => handleGenerateConnectedSpeechScript('casual')}
                      disabled={isGeneratingScript || isDictating || isTranscribingAudio}
                      type="button"
                      className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-200 dark:disabled:bg-[#27272a] text-white text-xs font-bold rounded-lg transition-all shadow-xs flex items-center gap-1 disabled:opacity-50 cursor-pointer active:scale-95"
                      title="Generate a casual everyday practice scenario"
                    >
                      ☕ Casual
                    </button>
                    <button
                      onClick={() => handleGenerateConnectedSpeechScript('business')}
                      disabled={isGeneratingScript || isDictating || isTranscribingAudio}
                      type="button"
                      className="px-2.5 py-1 bg-white dark:bg-[#18181b] hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-900 dark:text-purple-200 border border-purple-300 dark:border-purple-700 disabled:bg-gray-200 dark:disabled:bg-[#27272a] text-xs font-bold rounded-lg transition-all shadow-xs flex items-center gap-1 disabled:opacity-50 cursor-pointer active:scale-95"
                      title="Generate a professional business practice scenario"
                    >
                      💼 Business
                    </button>
                  </div>
                </div>
              </div>

              {/* Generated Connected Speech Scenario Toast */}
              {generatedScenarioToast && (
                <div className="mb-3 p-3 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 rounded-xl flex items-center justify-between gap-2 text-xs shadow-xs">
                  <div className="flex items-center gap-2 text-purple-900 dark:text-purple-200 font-medium">
                    <span className="p-1 bg-purple-600 text-white rounded-full font-bold text-[10px]">🔗</span>
                    <span>
                      <strong>Connected Speech Scenario ({generatedScenarioToast.isProfessional ? "Professional" : "Creative"}):</strong> "{generatedScenarioToast.scenario}"
                    </span>
                  </div>
                  <button
                    onClick={() => setGeneratedScenarioToast(null)}
                    className="text-purple-400 hover:text-purple-700 dark:hover:text-purple-200 p-1 font-bold text-xs"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Live Speech Stream Banner when Dictating */}
              {isDictating && (
                <div className="mb-3 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl flex items-center justify-between gap-3 text-xs shadow-sm">
                  <div className="flex items-center gap-2 overflow-hidden min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping shrink-0" />
                    <span className="font-bold text-red-700 dark:text-red-400 shrink-0">Live Dictation:</span>
                    <span className="text-gray-800 dark:text-gray-200 font-serif text-sm truncate italic">
                      {interimTranscript || "Listening... speak into your microphone"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="w-12 h-2 bg-gray-200 dark:bg-[#27272a] rounded-full overflow-hidden hidden sm:block">
                      <div className="h-full bg-emerald-500 transition-all duration-75" style={{ width: `${Math.max(8, audioVolumeLevel)}%` }} />
                    </div>
                    <button
                      onClick={toggleDictation}
                      className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg text-[11px] transition-colors"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}

              {/* Interactive AI Logic Corrections Card with Accept / Ignore Controls */}
              {showCorrectionsBanner && (
                <div className="mb-4 p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl transition-all shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-bold text-xs sm:text-sm">
                      <span className="p-1 bg-emerald-600 text-white rounded-full">
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                      </span>
                      {pendingCorrections.length > 0
                        ? `AI Logic Check: ${pendingCorrections.length} suggested correction${pendingCorrections.length > 1 ? 's' : ''}`
                        : 'Script Checked — Logic looks great! No errors detected.'}
                    </div>

                    <div className="flex items-center gap-2">
                      {pendingCorrections.length > 0 && (
                        <>
                          <button
                            onClick={handleAcceptAllCorrections}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs transition-colors shadow-xs"
                          >
                            Accept All ({pendingCorrections.length})
                          </button>
                          <button
                            onClick={handleDismissAllCorrections}
                            className="px-2.5 py-1 bg-gray-200 dark:bg-[#27272a] hover:bg-gray-300 dark:hover:bg-[#3f3f46] text-gray-700 dark:text-gray-300 font-bold rounded-lg text-xs transition-colors"
                          >
                            Ignore All
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => setShowCorrectionsBanner(false)}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 text-sm font-bold"
                        title="Close panel"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  {pendingCorrections.length > 0 ? (
                    <div className="space-y-2">
                      {pendingCorrections.map((corr, idx) => (
                        <div key={idx} className="p-2.5 bg-white dark:bg-[#18181b] border border-emerald-100 dark:border-emerald-900/40 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                            <span className="line-through text-red-600 dark:text-red-400 font-mono bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 rounded font-semibold">
                              "{corr.original}"
                            </span>
                            <span className="text-gray-400 dark:text-gray-500">→</span>
                            <span className="text-emerald-700 dark:text-emerald-400 font-bold font-mono bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                              "{corr.replacement}"
                            </span>
                            {corr.reason && (
                              <span className="text-gray-500 dark:text-gray-400 text-[11px] italic">
                                ({corr.reason})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => handleAcceptCorrection(corr, idx)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-md text-[11px] transition-colors"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => handleIgnoreCorrection(idx)}
                              className="px-2.5 py-1 bg-gray-100 dark:bg-[#27272a] hover:bg-gray-200 dark:hover:bg-[#3f3f46] text-gray-600 dark:text-gray-300 font-medium rounded-md text-[11px] transition-colors"
                            >
                              Ignore
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-emerald-800 dark:text-emerald-300">
                      Your script has been verified. You can proceed with practice or teleprompter recording.
                    </div>
                  )}
                </div>
              )}

              <textarea
                className="w-full h-full bg-transparent text-gray-900 dark:text-gray-100 font-serif text-lg md:text-xl leading-relaxed resize-none outline-none placeholder-gray-400 dark:placeholder-gray-500 break-words"
                style={{ wordBreak: 'break-word' }}
                placeholder="Paste or dictate your text to map out the exact delivery of your next speech, presentation, or interview. Speak directly into your microphone, run AI logic check, and mark your script with the physics of persuasion."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
              ></textarea>
            </div>

            <div className="h-16 bg-gray-50 dark:bg-[#18181b] border-t border-gray-200 dark:border-[#27272a] flex items-center justify-between px-6 shrink-0 transition-colors duration-300">
              <div>
                {inputText ? (
                  <button
                    onClick={handleStartOver}
                    className="text-[#ef4444] hover:text-[#dc2626] dark:text-[#f87171] dark:hover:text-[#fca5a5] font-bold text-xs uppercase tracking-wider transition-colors px-3 py-2 rounded-lg hover:bg-red-50 dark:hover:bg-[#7f1d1d]/20 flex items-center gap-1.5"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                    Clear Workspace
                  </button>
                ) : <div/>}
              </div>
              
              <button
                onClick={handleStartPractice}
                disabled={!inputText.trim()}
                className="bg-[#ffb800] hover:bg-[#e6a600] disabled:bg-gray-300 dark:disabled:bg-[#27272a] text-gray-900 dark:disabled:text-[#52525b] text-xs font-extrabold uppercase tracking-widest py-2.5 px-7 rounded-xl transition-all shadow-md shadow-[#ffb800]/20 disabled:shadow-none border border-transparent disabled:border-gray-300 dark:disabled:border-[#3f3f46] flex items-center gap-2"
              >
                <span>Initialize Workspace</span>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                  <polyline points="12 5 19 12 12 19"></polyline>
                </svg>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">

            <header className="no-print flex items-center justify-between bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] p-4 rounded-2xl shadow-md mb-6 transition-colors duration-300">
              <div className="flex items-center gap-3">
                <img 
                  src="https://storage.googleapis.com/ai-studio-bucket-162400446775-asia-southeast1/site_logo.svg" 
                  alt="Elite Speech Studio Logo" 
                  className="w-8 h-8 object-contain" 
                  referrerPolicy="no-referrer"
                />
                <div>
                  <h1 className="text-lg font-bold tracking-widest text-gray-900 dark:text-gray-100 uppercase leading-none font-sans">Elite Speech</h1>
                  <p className="text-[10px] text-[#ffb800] tracking-widest uppercase mt-1.5 font-semibold">Prosody Studio</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => setIsDarkMode(!isDarkMode)} 
                  title="Toggle Theme"
                  className="px-3 py-2 flex items-center gap-2 text-xs font-bold text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 bg-gray-50 hover:bg-gray-200 dark:bg-[#0e0e10] dark:hover:bg-[#3f3f46] rounded-lg transition-colors border border-gray-200 dark:border-[#27272a]"
                >
                  {isDarkMode ? (
                    <>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>
                      LIGHT
                    </>
                  ) : (
                    <>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
                      DARK
                    </>
                  )}
                </button>
                <div className="text-xs font-mono font-semibold tracking-wider text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-[#0e0e10] px-4 py-2 rounded-lg border border-gray-200 dark:border-[#27272a]">
                  WORDS: <span className="text-gray-900 dark:text-gray-100">{totalWords}</span>
                </div>
              </div>
            </header>

            <div className={`no-print bg-white dark:bg-[#18181b] p-4 rounded-2xl shadow-sm border border-gray-200 dark:border-[#27272a] sticky top-4 z-40 transition-colors duration-300 ${isControlsVisible ? 'space-y-4' : ''}`}>
              
              <div className={`w-full flex flex-col xl:flex-row justify-between items-center gap-4 ${isControlsVisible ? 'border-b border-gray-100 dark:border-gray-800 pb-4' : ''}`}>
                <div className="flex flex-col sm:flex-row items-center gap-4 w-full xl:w-auto justify-between xl:justify-start">
                  <div className="flex bg-gray-100 dark:bg-[#0e0e10] p-1.5 rounded-xl border border-gray-200 dark:border-gray-800">
                    <button 
                      onClick={() => setActiveTool("intonation")}
                      className={`px-4 py-2 rounded-lg text-xs sm:text-sm transition-all ${activeTool === "intonation" ? "bg-[#ffb800] shadow-sm text-gray-900 font-bold" : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 font-medium"}`}
                    >
                      Intonation Mode
                    </button>
                    <button 
                      onClick={() => setActiveTool("connected")}
                      className={`px-4 py-2 rounded-lg text-xs sm:text-sm transition-all ${activeTool === "connected" ? "bg-[#ffb800] shadow-sm text-gray-900 font-bold" : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 font-medium"}`}
                    >
                      Connected Speech
                    </button>
                    <button 
                      onClick={() => setActiveTool("persuasion")}
                      className={`px-4 py-2 rounded-lg text-xs sm:text-sm transition-all ${activeTool === "persuasion" ? "bg-[#ffb800] shadow-sm text-gray-900 font-bold" : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 font-medium"}`}
                    >
                      Persuasion Mode
                    </button>
                  </div>

                  {!isControlsVisible && (
                    <button
                      onClick={() => setIsControlsVisible(true)}
                      className="px-3 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#27272a] rounded-lg font-semibold transition-colors text-sm flex items-center gap-1.5 shadow-sm border border-gray-200 dark:border-[#3f3f46]"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="7 13 12 18 17 13"></polyline><polyline points="7 6 12 11 17 6"></polyline></svg>
                      Show Controls
                    </button>
                  )}

                  {isControlsVisible && (
                    <div className="w-24 flex justify-center sm:justify-start">
                      <span className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all duration-500 ${saveToast ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400 opacity-100' : 'bg-transparent text-gray-400 opacity-0'}`}>
                        Saved
                      </span>
                    </div>
                  )}
                </div>

                {isControlsVisible && (
                  <div className="flex flex-wrap gap-2 items-center justify-center xl:justify-end">
                    <button
                      onClick={() => setIsControlsVisible(false)}
                      className="px-3 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#27272a] rounded-lg font-semibold transition-colors text-sm flex items-center gap-1"
                    >
                      Hide All
                    </button>

                    <button
                      onClick={() => setIsLegendVisible(!isLegendVisible)}
                      className="px-3 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#27272a] rounded-lg font-semibold transition-colors text-sm flex items-center gap-1"
                    >
                      {isLegendVisible ? 'Hide Legend' : 'Show Legend'}
                    </button>

                  <div className="hidden sm:block w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />

                  <button
                    onClick={handleExportBackup}
                    title="Download Backup"
                    className="px-3 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#27272a] rounded-lg font-semibold transition-colors text-sm flex items-center gap-1.5"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                    Export
                  </button>

                  <label
                    title="Restore Backup"
                    className="px-3 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#27272a] rounded-lg font-semibold transition-colors text-sm cursor-pointer flex items-center gap-1.5"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                    Import
                    <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
                  </label>

                  <div className="hidden sm:block w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />

                  {analysisMode === 'deep' && chunkStart !== null && totalVideoDuration > (chunkStart + 180) && (
                    <button
                      onClick={() => handleCustomVideoSubmit((chunkStart ?? 0) + 180)}
                      disabled={isAnalyzing}
                      title={`Transcribe and analyze next 3 minutes (from ${formatSeconds((chunkStart ?? 0) + 180)})`}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 text-white rounded-xl font-bold transition-all shadow-md text-sm flex items-center gap-1.5 border border-transparent animate-pulse"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="13 17 18 12 13 7"></polyline>
                        <polyline points="6 17 11 12 6 7"></polyline>
                      </svg>
                      Analyze Next Part ({formatSeconds((chunkStart ?? 0) + 180)} - {formatSeconds(Math.min((chunkStart ?? 0) + 360, totalVideoDuration))})
                    </button>
                  )}

                  <button 
                    onClick={handleEdit}
                    className="px-4 py-2 text-gray-700 dark:text-gray-200 bg-white dark:bg-[#1f1f23] border border-gray-200 dark:border-[#3f3f46] hover:bg-gray-50 dark:hover:bg-[#27272a] rounded-xl font-semibold transition-colors shadow-sm text-sm"
                  >
                    Edit/Load Script
                  </button>
                  
                  <button 
                    onClick={resetMarkup}
                    className="px-4 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#27272a] rounded-xl font-semibold transition-colors text-sm"
                  >
                    Clear Marks
                  </button>

                  <button 
                    onClick={handleStartOver}
                    className="px-4 py-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl font-semibold transition-colors text-sm"
                  >
                    Start Over
                  </button>

                  <div className="w-full sm:w-auto flex flex-wrap gap-2 mt-2 sm:mt-0">
                    
                    <button 
                      onClick={() => {
                        if (playerRef.current && playerRef.current.pauseVideo) {
                           playerRef.current.pauseVideo();
                        }
                        setIsTeleprompterMode(true);
                      }}
                      className="flex-1 sm:flex-none px-5 py-2.5 bg-gray-100 dark:bg-[#1f1f23] hover:bg-gray-200 dark:hover:bg-[#27272a] text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-[#3f3f46] rounded-xl font-semibold transition-colors flex items-center justify-center gap-2 text-sm"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="15" rx="2" ry="2"></rect><polyline points="17 2 12 7 7 2"></polyline></svg>
                      Prompter
                    </button>

                    <button 
                      onClick={handlePrint}
                      disabled={isGeneratingPDF}
                      className={`flex-1 sm:flex-none px-5 py-2.5 ${isGeneratingPDF ? 'bg-gray-400 dark:bg-gray-600' : 'bg-gray-900 hover:bg-black dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-white'} text-white rounded-xl font-semibold transition-colors shadow-sm flex items-center justify-center gap-2`}
                    >
                      {isGeneratingPDF ? (pdfProgress.total > 0 ? `Saving (${pdfProgress.current}/${pdfProgress.total})...` : "Saving...") : "Save PDF"}
                    </button>
                  </div>
                </div>
              )}
            </div>

              {isControlsVisible && isLegendVisible && (
                <div className="flex flex-col lg:flex-row gap-4 justify-center px-2 pb-2">
                  <div 
                    onClick={() => setActiveTool("intonation")}
                    className={`cursor-pointer flex flex-col flex-1 p-4 rounded-xl border transition-all duration-300 ease-in-out relative ${activeTool === "intonation" ? "bg-blue-50 dark:bg-blue-900/20 border-transparent dark:border-blue-800/30 ring-2 ring-blue-500/50 grayscale-0 opacity-100" : "bg-white dark:bg-[#1f1f23] border-gray-200 dark:border-[#3f3f46] opacity-60 grayscale-[0.3] hover:opacity-100 hover:grayscale-0"}`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-bold text-gray-900 dark:text-gray-100 text-xs tracking-wider uppercase">Intonation Guide</span>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveInfo(activeInfo === "intonation" ? null : "intonation");
                          }}
                          title="Intonation Information"
                          className="w-4 h-4 rounded-full border border-gray-300 dark:border-gray-600 bg-gray-100 dark:bg-gray-800 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 text-[10px] font-bold italic flex items-center justify-center transition-all cursor-pointer shadow-xs leading-none"
                        >
                          i
                        </button>
                        {activeInfo === "intonation" && (
                          <div 
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-6 w-64 z-50 p-3 bg-gray-900 text-white dark:bg-[#18181b] dark:text-gray-100 rounded-xl shadow-xl border border-gray-700 dark:border-gray-700 text-xs leading-relaxed font-normal normal-case space-y-1.5"
                          >
                            <div className="flex justify-between items-center border-b border-gray-700/80 pb-1 font-semibold text-blue-400 text-[11px] tracking-wide uppercase">
                              <span>Intonation Info</span>
                              <button onClick={() => setActiveInfo(null)} className="text-gray-400 hover:text-white text-xs">✕</button>
                            </div>
                            <p><strong className="text-blue-300">Stress:</strong> Emphasize key content words for pitch and clarity.</p>
                            <p><strong className="text-green-300">Rising:</strong> Use for questions or continuing thoughts.</p>
                            <p><strong className="text-red-300">Falling:</strong> Use for statements, commands, and completion.</p>
                            <p><strong className="text-gray-300">Pause / Double Pause:</strong> Short (|) or longer (||) natural breaks.</p>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium mb-3">
                      <div className="flex items-center text-gray-700 dark:text-gray-300"><span className={`w-3.5 h-3.5 rounded shadow-sm mr-1.5 ${isDarkMode ? 'bg-blue-500/30 border border-blue-500/50' : 'bg-[#bfdbfe]'}`}></span> Stress</div>
                      <div className="flex items-center text-gray-700 dark:text-gray-300"><span className={`w-3.5 h-3.5 rounded shadow-sm mr-1.5 ${isDarkMode ? 'bg-green-500/30 border border-green-500/50' : 'bg-[#bbf7d0]'}`}></span> Rising</div>
                      <div className="flex items-center text-gray-700 dark:text-gray-300"><span className={`w-3.5 h-3.5 rounded shadow-sm mr-1.5 ${isDarkMode ? 'bg-red-500/30 border border-red-500/50' : 'bg-[#fecaca]'}`}></span> Falling</div>
                      <div className="flex items-center text-gray-700 dark:text-gray-300"><span className="bg-gray-100 dark:bg-[#27272a] border border-gray-200 dark:border-[#3f3f46] text-gray-500 dark:text-gray-400 px-1 rounded font-bold mr-1.5 text-[10px]">|</span> Pause</div>
                      <div className="flex items-center text-gray-700 dark:text-gray-300"><span className="bg-gray-100 dark:bg-[#27272a] border border-gray-200 dark:border-[#3f3f46] text-gray-500 dark:text-gray-400 px-1 rounded font-bold mr-1.5 text-[10px]">||</span> Double Pause</div>
                    </div>

                    <div className="pt-2 border-t border-blue-200/80 dark:border-blue-800/40 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleApplyStressMarks();
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 active:scale-95 text-white shadow-xs transition-all flex items-center gap-1 cursor-pointer"
                        title="Reveal stress markers on content words for the current studio script"
                      >
                        Reveal Stress
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleApplyIntonationMarks();
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 active:scale-95 text-white shadow-xs transition-all flex items-center gap-1 cursor-pointer"
                        title="Reveal rising and falling intonation pitch markers for the current studio script"
                      >
                        Reveal Intonation
                      </button>
                    </div>
                  </div>

                  <div className="hidden lg:block w-px bg-gray-100 dark:bg-gray-800 my-2"></div>

                  <div 
                    onClick={() => setActiveTool("connected")}
                    className={`cursor-pointer flex flex-col flex-1 p-4 rounded-xl border transition-all duration-300 ease-in-out relative ${activeTool === "connected" ? "bg-purple-50 dark:bg-purple-900/20 border-transparent dark:border-purple-800/30 ring-2 ring-purple-500/50 grayscale-0 opacity-100" : "bg-white dark:bg-[#1f1f23] border-gray-200 dark:border-[#3f3f46] opacity-60 grayscale-[0.3] hover:opacity-100 hover:grayscale-0"}`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-bold text-gray-900 dark:text-gray-100 text-xs tracking-wider uppercase">Connected Speech Guide</span>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveInfo(activeInfo === "connected" ? null : "connected");
                          }}
                          title="Connected Speech Information"
                          className="w-4 h-4 rounded-full border border-gray-300 dark:border-gray-600 bg-gray-100 dark:bg-gray-800 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-gray-600 dark:text-gray-300 hover:text-purple-600 dark:hover:text-purple-400 text-[10px] font-bold italic flex items-center justify-center transition-all cursor-pointer shadow-xs leading-none"
                        >
                          i
                        </button>
                        {activeInfo === "connected" && (
                          <div 
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-6 w-72 sm:w-80 z-50 p-3 bg-gray-900 text-white dark:bg-[#18181b] dark:text-gray-100 rounded-xl shadow-xl border border-gray-700 dark:border-gray-700 text-xs leading-relaxed font-normal normal-case space-y-2"
                          >
                            <div className="flex justify-between items-center border-b border-gray-700/80 pb-1 font-semibold text-purple-400 text-[11px] tracking-wide uppercase">
                              <span>Connected Speech Rules</span>
                              <button onClick={() => setActiveInfo(null)} className="text-gray-400 hover:text-white text-xs">✕</button>
                            </div>
                            <p><strong className="text-amber-300">Consonant to Vowel:</strong> Link when a word ends in a consonant and next starts with a vowel.</p>
                            <p><strong className="text-sky-300">/w/:</strong> First word ends in /əʊ/, /uː/, /aʊ/ (e.g. go, do, now).</p>
                            <p><strong className="text-purple-300">/j/:</strong> First word ends in /aɪ/, /eɪ/, /ɔɪ/, /iː/ (e.g. my, they, boy, she).</p>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium items-baseline mb-3">
                      <div className="flex items-center text-gray-700 dark:text-gray-300">
                        <span className="inline-flex flex-col items-center mr-1.5 text-[#d97706] dark:text-[#fbbf24] font-bold text-[10px]">
                          <svg className="w-4 h-1.5 overflow-visible block" viewBox="0 0 20 8" fill="none"><path d="M 1 1 Q 10 7.5 19 1" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
                          <span>c→v</span>
                        </span>
                        CV Link
                      </div>
                      <div className="flex items-center text-gray-700 dark:text-gray-300">
                        <span className="inline-flex flex-col items-center mr-1.5 text-[#0284c7] dark:text-[#38bdf8] font-bold text-[10px]">
                          <svg className="w-4 h-1.5 overflow-visible block" viewBox="0 0 20 8" fill="none"><path d="M 1 1 Q 10 7.5 19 1" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
                          <span>/w/</span>
                        </span>
                        Linking /w/
                      </div>
                      <div className="flex items-center text-gray-700 dark:text-gray-300">
                        <span className="inline-flex flex-col items-center mr-1.5 text-[#9333ea] dark:text-[#c084fc] font-bold text-[10px]">
                          <svg className="w-4 h-1.5 overflow-visible block" viewBox="0 0 20 8" fill="none"><path d="M 1 1 Q 10 7.5 19 1" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
                          <span>/j/</span>
                        </span>
                        Linking /j/
                      </div>
                    </div>

                    <div className="pt-2 border-t border-purple-200/80 dark:border-purple-800/40 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleApplyConnectedSpeechMarks();
                        }}
                        className="w-full sm:w-auto justify-center px-3 py-1 rounded-lg text-xs font-bold bg-purple-600 hover:bg-purple-700 active:scale-95 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                        title="Reveal connected speech liaison markers for the current studio script"
                      >
                        <svg className="w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
                        </svg>
                        Reveal Markers
                      </button>
                    </div>
                  </div>

                  <div className="hidden lg:block w-px bg-gray-100 dark:bg-gray-800 my-2"></div>

                  <div 
                    onClick={() => setActiveTool("persuasion")}
                    className={`cursor-pointer flex flex-col flex-1 p-4 rounded-xl border transition-all duration-300 ease-in-out relative ${activeTool === "persuasion" ? "bg-indigo-50 dark:bg-indigo-900/20 border-transparent dark:border-indigo-800/30 ring-2 ring-indigo-500/50 grayscale-0 opacity-100" : "bg-white dark:bg-[#1f1f23] border-gray-200 dark:border-[#3f3f46] opacity-60 grayscale-[0.3] hover:opacity-100 hover:grayscale-0"}`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-bold text-gray-900 dark:text-gray-100 text-xs tracking-wider uppercase">Persuasion Guide</span>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveInfo(activeInfo === "persuasion" ? null : "persuasion");
                          }}
                          title="Persuasion Information"
                          className="w-4 h-4 rounded-full border border-gray-300 dark:border-gray-600 bg-gray-100 dark:bg-gray-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-gray-600 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-400 text-[10px] font-bold italic flex items-center justify-center transition-all cursor-pointer shadow-xs leading-none"
                        >
                          i
                        </button>
                        {activeInfo === "persuasion" && (
                          <div 
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-6 w-64 z-50 p-3 bg-gray-900 text-white dark:bg-[#18181b] dark:text-gray-100 rounded-xl shadow-xl border border-gray-700 dark:border-gray-700 text-xs leading-relaxed font-normal normal-case space-y-1.5"
                          >
                            <div className="flex justify-between items-center border-b border-gray-700/80 pb-1 font-semibold text-indigo-400 text-[11px] tracking-wide uppercase">
                              <span>Persuasion Info</span>
                              <button onClick={() => setActiveInfo(null)} className="text-gray-400 hover:text-white text-xs">✕</button>
                            </div>
                            <p><strong className="text-indigo-300">Pacing & Dynamics:</strong> Adjust speech rate (Slow/Fast) and volume (Loud/Soft) to drive focus and engagement.</p>
                            <p><strong className="text-amber-300">Long Pause [...]:</strong> Create impactful pauses before key takeaways.</p>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium items-baseline">
                      <div className="flex items-center"><span className={`${isDarkMode ? 'text-indigo-400' : 'text-[#4338ca]'} font-bold tracking-[1px] mr-1.5`}>Slow</span></div>
                      <div className="flex items-center"><span className={`${isDarkMode ? 'text-amber-400' : 'text-[#d97706]'} italic tracking-tight mr-1.5`}>Fast</span></div>
                      <div className="flex items-center"><span className={`${isDarkMode ? 'text-rose-400' : 'text-[#be123c]'} font-black uppercase text-xs mr-1.5`}>Loud</span></div>
                      <div className="flex items-center"><span className={`${isDarkMode ? 'text-gray-400' : 'text-[#9ca3af]'} text-[11px] mr-1.5`}>Soft</span></div>
                      <div className="flex items-center text-gray-700 dark:text-gray-300"><span className="bg-[#111827] dark:bg-[#e5e7eb] text-[#f9fafb] dark:text-[#111827] px-1 rounded font-bold mr-1.5 text-[10px]">[...]</span> Long Pause</div>
                    </div>
                  </div>
                </div>
              )}
              
            </div>

            {activeTedTalk && (
              <motion.div 
                key={activeTedTalk.id}
                drag 
                dragMomentum={false}
                className="fixed top-8 left-8 w-[280px] rounded-xl overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.3)] border border-gray-200/50 dark:border-white/10 bg-black z-50 transition-shadow duration-300 group cursor-move"
              >
                {activeTedTalk.videoId ? (
                  <div className="w-full aspect-video relative pointer-events-none">
                    <div className="pointer-events-auto w-full h-full">
                      {activeTedTalk.videoId.length === 11 ? (
                        <YouTube
                          key={activeTedTalk.videoId}
                          videoId={activeTedTalk.videoId}
                          opts={{ width: "100%", height: "100%", playerVars: { autoplay: 0, mute: activeTedTalk.audioUrl ? 1 : 0, controls: activeTedTalk.audioUrl ? 0 : 1, disablekb: activeTedTalk.audioUrl ? 1 : 0 } }}
                          onReady={(event) => { 
                             ytPlayerRef.current = event.target;
                             if (!activeTedTalk.audioUrl) {
                               playerRef.current = event.target; 
                               if (typeof event.target.unMute === 'function') {
                                 event.target.unMute();
                               }
                               if (typeof event.target.setVolume === 'function') {
                                 event.target.setVolume(100);
                               }
                             } else {
                               if (typeof event.target.mute === 'function') {
                                 event.target.mute();
                               }
                             }
                          }} 
                          onStateChange={(event) => { 
                             if (!activeTedTalk.audioUrl) {
                               playerRef.current = event.target; 
                             } 
                          }}
                          className={`absolute inset-0 w-full h-full ${activeTedTalk.audioUrl ? 'pointer-events-none' : ''}`}
                          iframeClassName="w-full h-full"
                        />
                      ) : activeTedTalk.videoUrl ? (
                          <video
                            ref={(el) => {
                               tedVideoRef.current = el;
                               if (el && !activeTedTalk.audioUrl) {
                                  playerRef.current = {
                                     getCurrentTime: () => el.currentTime,
                                     seekTo: (time) => { el.currentTime = time; },
                                     playVideo: () => el.play().catch(e => console.log("video play error", e)),
                                     pauseVideo: () => el.pause(),
                                     getPlayerState: () => el.paused ? 2 : 1,
                                  };
                               }
                            }}
                            src={activeTedTalk.videoUrl}
                            muted
                            playsInline
                            className="absolute inset-0 w-full h-full object-contain pointer-events-auto"
                          />
                      ) : activeTedTalk.videoId.includes("ted.com") ? (
                        activeTedTalk.audioUrl ? (
                          <div className="absolute inset-0 w-full h-full bg-[#0e0e10] flex items-center justify-center border-0 pointer-events-none">
                            <div className="text-gray-500 font-bold text-xs text-center px-4 flex flex-col gap-2 items-center">
                              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>
                              <span>Video player sidelined to prevent overlapping audio.</span>
                            </div>
                          </div>
                        ) : (
                          <iframe 
                            key={tedSeekTime}
                            src={`${activeTedTalk.videoId.replace('www.ted.com', 'embed.ted.com')}${tedSeekTime > 0 ? `?start_time=${tedSeekTime}` : ''}`} 
                            className="absolute inset-0 w-full h-full border-0 pointer-events-auto"
                            allowFullScreen
                          />
                        )
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {activeTedTalk.audioUrl && (
                  <div className="bg-[#18181b] p-3 border-t border-[#27272a]/80 flex flex-col gap-1.5 pointer-events-auto">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                        <span>Analyzed Audio</span>
                        <span className="text-blue-400 font-mono text-[9px]">({videoCurrentTime.toFixed(1)}s)</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] text-gray-500 font-bold uppercase tracking-wider">Sync:</span>
                        <input 
                           type="range" 
                           min="-2" 
                           max="2" 
                           step="0.1" 
                           value={manualSyncOffset} 
                           onChange={(e) => setManualSyncOffset(parseFloat(e.target.value))}
                           className="w-16 h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                        />
                        <span className="text-[9px] text-gray-400 font-mono w-6 text-right">{(manualSyncOffset > 0 ? '+' : '')}{manualSyncOffset.toFixed(1)}s</span>
                      </div>
                    </div>
                    {activeTedTalk.videoId && activeTedTalk.videoId.includes("ted.com") ? (
                      <audio 
                        src={activeTedTalk.audioUrl}
                        controls
                        className="w-full h-9"
                        onError={() => {
                          setModalConfig({
                            isOpen: true,
                            title: 'Audio File Missing',
                            message: 'The cached audio file has expired (server restarted). Please click "Initialize Workspace" and re-run AI Mode to restore it.',
                            isAlert: true,
                            confirmText: 'Okay',
                            confirmStyle: 'primary',
                            onConfirm: closeModal
                          });
                        }}
                        onTimeUpdate={(e: any) => {
                           if (isTeleprompterMode) return;
                           setVideoCurrentTime(e.target.currentTime);
                           if (tedVideoRef.current) {
                              const diff = tedVideoRef.current.currentTime - e.target.currentTime;
                              if (Math.abs(diff) > 0.5) {
                                 tedVideoRef.current.currentTime = e.target.currentTime;
                              }
                           }
                        }}
                        onPlay={() => {
                           if (tedVideoRef.current) {
                              tedVideoRef.current.play().catch(e => console.log(e));
                           }
                        }}
                        onPause={() => {
                           if (tedVideoRef.current) {
                              tedVideoRef.current.pause();
                           }
                        }}
                        ref={(el) => {
                           if (el) {
                              playerRef.current = {
                                 getCurrentTime: () => el.currentTime,
                                 seekTo: (time) => { 
                                    el.currentTime = time;
                                    if (tedVideoRef.current) {
                                       tedVideoRef.current.currentTime = time;
                                    }
                                 },
                                 playVideo: () => {
                                    el.play().catch(e => console.log("audio play error", e));
                                    if (tedVideoRef.current) {
                                       tedVideoRef.current.play().catch(e => console.log(e));
                                    }
                                 },
                                 pauseVideo: () => {
                                    el.pause();
                                    if (tedVideoRef.current) {
                                       tedVideoRef.current.pause();
                                    }
                                 },
                                 getPlayerState: () => el.paused ? 2 : 1,
                              };
                           }
                        }}
                      />
                    ) : activeTedTalk.videoId && activeTedTalk.videoId.length === 11 ? (
                      <audio 
                        src={activeTedTalk.audioUrl}
                        controls
                        className="w-full h-9"
                        onError={() => {
                          setModalConfig({
                            isOpen: true,
                            title: 'Audio File Missing',
                            message: 'The cached audio file has expired (server restarted). Please click "Initialize Workspace" and re-run AI Mode to restore it.',
                            isAlert: true,
                            confirmText: 'Okay',
                            confirmStyle: 'primary',
                            onConfirm: closeModal
                          });
                        }}
                        onTimeUpdate={(e: any) => {
                           if (isTeleprompterMode) return;
                           setVideoCurrentTime(e.target.currentTime);
                        }}
                        onSeeked={(e: any) => {
                           if (ytPlayerRef.current && ytPlayerRef.current.seekTo) {
                               ytPlayerRef.current.seekTo(e.target.currentTime);
                           }
                        }}
                        onPlay={() => {
                           if (ytPlayerRef.current && ytPlayerRef.current.playVideo) ytPlayerRef.current.playVideo();
                        }}
                        onPause={() => {
                           if (ytPlayerRef.current && ytPlayerRef.current.pauseVideo) ytPlayerRef.current.pauseVideo();
                        }}
                        ref={(el) => {
                           if (el) {
                              playerRef.current = {
                                 getCurrentTime: () => el.currentTime,
                                 seekTo: (time) => { el.currentTime = time; },
                                 playVideo: () => el.play().catch(e => console.log("audio play error", e)),
                                 pauseVideo: () => el.pause(),
                                 getPlayerState: () => el.paused ? 2 : 1,
                              };
                           }
                        }}
                      />
                    ) : (
                      <audio 
                        src={activeTedTalk.audioUrl}
                        controls
                        className="w-full h-9"
                        onError={() => {
                          setModalConfig({
                            isOpen: true,
                            title: 'Audio File Missing',
                            message: 'The cached audio file has expired (server restarted). Please click "Initialize Workspace" and re-run AI Mode to restore it.',
                            isAlert: true,
                            confirmText: 'Okay',
                            confirmStyle: 'primary',
                            onConfirm: closeModal
                          });
                        }}
                        onTimeUpdate={(e: any) => {
                           if (!isTeleprompterMode) setVideoCurrentTime(e.target.currentTime);
                        }}
                        onSeeked={(e: any) => {
                           if (tedVideoRef.current) {
                               tedVideoRef.current.currentTime = e.target.currentTime;
                           }
                        }}
                        onPlay={() => {
                           if (tedVideoRef.current) tedVideoRef.current.play().catch(e => console.log(e));
                        }}
                        onPause={() => {
                           if (tedVideoRef.current) tedVideoRef.current.pause();
                        }}
                        ref={(el) => {
                           if (el) {
                              playerRef.current = {
                                 getCurrentTime: () => el.currentTime,
                                 seekTo: (time) => { el.currentTime = time; },
                                 playVideo: () => el.play().catch(e => console.log("audio play error", e)),
                                 pauseVideo: () => el.pause(),
                                 getPlayerState: () => el.paused ? 2 : 1,
                                 };
                              }
                           }}
                        />
                      )}
                    </div>
                  )}
                </motion.div>
            )}

            <div className={`print-canvas bg-white dark:bg-[#18181b] p-8 md:p-16 rounded-3xl shadow-sm border border-gray-200 dark:border-[#27272a] min-h-[600px] overflow-hidden transition-colors duration-300 ${isTeleprompterMode ? 'hidden' : ''}`}>
              <div id="pdf-content" className="text-[1.35rem] leading-[2.4] text-gray-800 dark:text-gray-200 font-serif bg-white dark:bg-[#18181b] px-2 max-w-4xl mx-auto transition-colors duration-300" style={{ overflowWrap: 'break-word' }}>
                
                {!isTeleprompterMode && (() => {
                  let textChunkCounter = 0;
                  const getActiveChunkIndex = () => {
                    if (!activeTedTalk || videoCurrentTime === 0) return -1;
                    let activeIdx = -1;
                    for (let i = 0; i < activeTedTalk.transcript.length; i++) {
                      if ((videoCurrentTime - syncOffset + manualSyncOffset) >= activeTedTalk.transcript[i].time) {
                        activeIdx = i;
                      } else {
                        break;
                      }
                    }
                    return activeIdx;
                  };
                  const activeTranscriptIndex = getActiveChunkIndex();

                  return parsedChunks.map((chunk, chunkIndex) => {
                    if (chunk.type === 'label') {
                      return (
                        <div key={`label-${chunkIndex}`} className="print-block font-sans font-black text-gray-900 dark:text-gray-100 mt-6 mb-2 block text-xl tracking-tight uppercase transition-colors">
                          {chunk.text}
                        </div>
                      );
                    } else if (chunk.type === 'empty_line') {
                      return <div key={`empty-${chunkIndex}`} data-empty-line="true" className="h-7 print-block block"></div>;
                    } else {
                      let currentTranscriptIndex = textChunkCounter;
                      textChunkCounter++;
                      
                      const isActive = activeTedTalk && currentTranscriptIndex === activeTranscriptIndex;

                      return (
                        <div key={`text-${chunkIndex}`} className={`print-block block relative leading-[2.4] px-4 -mx-4 transition-all duration-300 ${isActive ? 'ring-2 ring-[#ffb800] rounded-xl py-1 -my-0.5 bg-[#ffb800]/5' : 'py-0.5'}`}>
                          {activeTedTalk && (
                            <button
                              onClick={() => handleSeekVideo(chunkIndex)}
                              className="absolute -left-10 top-2 p-2 rounded-full text-[#ffb800] hover:bg-[#ffb800]/10 transition-colors opacity-60 hover:opacity-100"
                              title="Play from here"
                            >
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                            </button>
                          )}
                        {chunk.words.map((wordObj) => {
                          const isWordActive = isActive && wordObj.start !== undefined && wordObj.end !== undefined 
                            ? ((videoCurrentTime - syncOffset + manualSyncOffset) >= wordObj.start && (videoCurrentTime - syncOffset + manualSyncOffset) <= wordObj.end) 
                            : false;
                          const spaceState = spaceIntonations[wordObj.index] || 0;
                          
                          return (
                          <React.Fragment key={wordObj.index}>
                            <span
                              onClick={(e) => handleWordClick(wordObj.index, chunkIndex, e)}
                              className={`cursor-pointer inline-block text-center align-baseline mx-0 transition-colors ${isWordActive ? 'text-[#ffb800] font-bold' : ''}`}
                            >
                              {wordObj.phoneme && (
                                <span className={`block text-[11px] font-mono tracking-tighter leading-none mb-0.5 opacity-80 pointer-events-none select-none whitespace-nowrap ${isWordActive ? 'text-[#ffb800] font-normal' : 'text-gray-500 dark:text-gray-400 font-normal'}`}>
                                  {wordObj.phoneme}
                                </span>
                              )}
                              <span
                                className="relative rounded inline-block"
                                style={getWordStyle(wordObj.index)}
                              >
                                <span className="relative z-10">{wordObj.text}</span>
                                {wordIntonations[wordObj.index] === 2 && <span className={`text-[0.6em] ml-0.5 inline-block align-baseline font-normal relative z-10 ${isWordActive ? 'text-[#ffb800]' : 'text-current'}`}>↗</span>}
                                {wordIntonations[wordObj.index] === 3 && <span className={`text-[0.6em] ml-0.5 inline-block align-baseline font-normal relative z-10 ${isWordActive ? 'text-[#ffb800]' : 'text-current'}`}>↘</span>}
                              </span>
                            </span>

                            {wordObj.index < totalWords - 1 && !wordObj.isLastInChunk && (
                              spaceState === 0 ? (
                                <span
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSpaceClick(wordObj.index);
                                  }}
                                  className="cursor-pointer inline hover:bg-amber-200/50 dark:hover:bg-amber-500/25 rounded transition-colors"
                                >
                                  {' '}
                                </span>
                              ) : spaceState <= 3 ? (
                                <>
                                  {' '}
                                  <span
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSpaceClick(wordObj.index);
                                    }}
                                    className="cursor-pointer inline-flex items-center justify-center align-baseline relative"
                                  >
                                    {renderSpace(wordObj.index)}
                                  </span>
                                  {' '}
                                </>
                              ) : (
                                <span
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSpaceClick(wordObj.index);
                                  }}
                                  className="cursor-pointer inline-flex items-center justify-center align-baseline relative"
                                >
                                  {renderSpace(wordObj.index)}
                                </span>
                              )
                            )}
                          </React.Fragment>
                        )})}
                      </div>
                    );
                  }
                });
              })()}
              </div>
            </div>

          </div>
        )}
      </div>

      {isTeleprompterMode && (
        <div className="fixed inset-0 z-50 bg-white dark:bg-[#0e0e10] flex flex-col font-sans transition-colors duration-300">
          <div className="bg-white/90 dark:bg-[#18181b]/90 backdrop-blur-md border-b border-gray-200 dark:border-[#27272a] text-gray-900 dark:text-gray-100 p-4 flex flex-col sm:flex-row justify-between items-center shadow-sm gap-4 z-10 sticky top-0 transition-colors duration-300">
            <div className="flex items-center gap-4 w-full sm:w-auto">
              <button 
                onClick={() => { 
                  setIsTeleprompterMode(false); 
                  setIsPlaying(false); 
                  elapsedTimeRef.current = 0; if (timerDomRef.current) timerDomRef.current.innerText = formatTime(0); 
                  if (isRecording && mediaRecorderRef.current) {
                    mediaRecorderRef.current.stop();
                    setIsRecording(false);
                  }
                }} 
                className="px-4 py-2 bg-gray-100 dark:bg-[#27272a] hover:bg-gray-200 dark:hover:bg-[#3f3f46] text-gray-700 dark:text-gray-300 rounded-xl font-semibold transition-colors flex items-center gap-2 text-sm"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
                Studio
              </button>
              <h2 className="text-lg font-bold hidden md:block tracking-wide">Prompter</h2>
              
              <span className="text-gray-400 text-xs hidden lg:flex items-center gap-2 ml-4 pl-4 border-l border-gray-200 dark:border-[#3f3f46]">
                <kbd className="bg-gray-100 dark:bg-[#27272a] px-2 py-1 rounded border border-gray-200 dark:border-[#3f3f46] font-sans text-[10px] text-gray-500 dark:text-gray-400 shadow-sm">Space</kbd> Play/Pause
                <span className="opacity-30 px-1 text-gray-400">|</span>
                <kbd className="bg-gray-100 dark:bg-[#27272a] px-2 py-1 rounded border border-gray-200 dark:border-[#3f3f46] font-sans text-[10px] text-gray-500 dark:text-gray-400 shadow-sm">↑</kbd> 
                <kbd className="bg-gray-100 dark:bg-[#27272a] px-2 py-1 rounded border border-gray-200 dark:border-[#3f3f46] font-sans text-[10px] text-gray-500 dark:text-gray-400 shadow-sm">↓</kbd> Speed
              </span>
            </div>
            
            <div className="flex items-center gap-4 sm:gap-6 w-full sm:w-auto justify-between sm:justify-end flex-wrap">
              
              <div className="flex items-center gap-2 bg-gray-50 dark:bg-[#0e0e10] px-3 py-2 rounded-xl border border-gray-200 dark:border-[#27272a] min-w-[5rem] justify-center shadow-inner">
                <div className={`w-2 h-2 rounded-full ${isRecording ? 'bg-red-500 animate-pulse' : isPlaying ? 'bg-green-500 animate-pulse' : 'bg-gray-300 dark:bg-gray-600'}`}></div>
                <span ref={timerDomRef} className="font-mono text-sm md:text-base font-bold text-gray-800 dark:text-gray-200 tracking-wider">
                  {formatTime(elapsedTimeRef.current)}
                </span>
              </div>

              {recordedAudioUrl && !isRecording && (
                <div className="flex items-center gap-2 bg-gray-50 dark:bg-[#0e0e10] p-1.5 rounded-xl border border-gray-200 dark:border-[#27272a] shadow-inner">
                  <audio src={recordedAudioUrl} controls className="h-8 w-40 md:w-48 dark:opacity-80" />
                  <a 
                    href={recordedAudioUrl} 
                    download={`Speech_Recording.webm`}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-gray-900 rounded-lg text-xs font-bold transition-colors shadow-sm flex items-center gap-1"
                    title="Download Recording"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                    Save
                  </a>
                </div>
              )}

              <button
                onClick={toggleRecording}
                type="button"
                className={`px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 text-sm border transition-all ${isRecording ? 'bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/50 shadow-inner' : 'bg-gray-100 dark:bg-[#27272a] hover:bg-gray-200 dark:hover:bg-[#3f3f46] text-gray-700 dark:text-gray-300 border-transparent'}`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill={isRecording ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="22"></line></svg>
                {isRecording ? 'Stop Rec' : 'Record'}
              </button>

              <div className="flex items-center gap-3 bg-gray-50 dark:bg-[#0e0e10] px-4 py-2 rounded-xl border border-gray-200 dark:border-[#27272a]">
                <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Speed</span>
                <input 
                  type="range" 
                  min="0.1" max="1.0" step="0.01" 
                  value={scrollSpeed} 
                  onChange={e => setScrollSpeed(parseFloat(e.target.value))} 
                  className="w-24 md:w-32 accent-gray-900 dark:accent-gray-100 h-1.5 bg-gray-300 dark:bg-gray-600 rounded-lg appearance-none"
                />
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => setIsPlaying(!isPlaying)} 
                  className={`px-6 py-2.5 rounded-xl font-bold transition-all shadow-sm w-28 text-sm border ${isPlaying ? 'bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/50' : 'bg-amber-500 hover:bg-amber-400 text-gray-900 border-transparent'}`}
                >
                  {isPlaying ? 'Pause' : 'Start'}
                </button>
                <button 
                  onClick={() => { 
                    if(teleprompterRef.current) teleprompterRef.current.scrollTop = 0; 
                    setIsPlaying(false); 
                    elapsedTimeRef.current = 0; if (timerDomRef.current) timerDomRef.current.innerText = formatTime(0);
                    if (isRecording && mediaRecorderRef.current) {
                      mediaRecorderRef.current.stop();
                      setIsRecording(false);
                    }
                    setRecordedAudioUrl(null);
                  }} 
                  className="px-4 py-2.5 bg-gray-100 dark:bg-[#27272a] hover:bg-gray-200 dark:hover:bg-[#3f3f46] text-gray-700 dark:text-gray-300 rounded-xl font-semibold transition-colors text-sm"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

          <div 
            ref={teleprompterRef}
            className="flex-grow overflow-y-auto p-6 md:p-16 pb-[70vh] bg-white dark:bg-[#0e0e10] overflow-x-hidden min-h-0 transition-colors duration-300"
          >
            <div 
              key={prompterVersion}
              className="max-w-4xl mx-auto font-serif text-gray-800 dark:text-gray-200 transition-colors duration-300 focus:outline-none" 
              style={{ fontSize: '2.5rem', lineHeight: '1.7', overflowWrap: 'break-word' }}
              contentEditable={true}
              suppressContentEditableWarning={true}
              onBlur={handlePrompterBlur}
            >
              {(prompterChunks || parsedChunks).map((chunk, chunkIndex) => {
                if (chunk.type === 'label') {
                  return (
                    <div key={`label-${chunkIndex}`} className="font-sans font-black text-gray-400 dark:text-gray-600 mt-10 mb-4 block tracking-tight uppercase transition-colors" style={{ fontSize: '1.8rem' }} data-ignore={true}>
                      {chunk.text}
                    </div>
                  );
                } else if (chunk.type === 'empty_line') {
                  return <div key={`empty-${chunkIndex}`} className="h-10 block"></div>;
                } else {
                  return (
                    <div key={`text-${chunkIndex}`} className="mb-2 block">
                      {chunk.words.map((wordObj, wordIndex) => (
                        <React.Fragment key={`${chunkIndex}-${wordIndex}`}>
                          <span className="relative inline-block align-baseline" style={getWordStyle(wordObj.index)} data-word-index={wordObj.index}>
                            <span className="relative z-10">{wordObj.text}</span>
                            {wordIntonations[wordObj.index] === 2 && <span className="text-[0.6em] ml-0.5 inline-block align-baseline relative z-10" data-ignore={true}>↗</span>}
                            {wordIntonations[wordObj.index] === 3 && <span className="text-[0.6em] ml-0.5 inline-block align-baseline relative z-10" data-ignore={true}>↘</span>}
                          </span>
                          {wordObj.index < totalWords - 1 && !wordObj.isLastInChunk && (
                            spaceIntonations[wordObj.index] > 0 ? (
                              <span data-space-span={true} className="inline-block align-middle mx-1">
                                {renderSpace(wordObj.index)}
                              </span>
                            ) : ' '
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  );
                }
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
