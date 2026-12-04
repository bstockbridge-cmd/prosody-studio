import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveTool,
  ActiveVideoData,
  AnalysisMode,
  CorrectionItem,
  GeneratedScriptBrief,
  ManualTranscriptConfig,
  MarkupSnapshot,
  ModalConfig,
  PaintBrush,
  ParsedChunk,
  PipSize,
  PracticeScriptMode,
  PracticeScriptRequestOptions,
  PracticeTake,
  PracticeTelemetryBridge,
  ProviderHealth,
  ProviderPreferences,
  SavedScriptProject,
  StageView,
  VideoDockMode,
  VideoPlayerHandle,
} from './types/prosody';
import {
  analyzeDeliveryTake,
  applySmartCorrection,
  autoAnnotateConnectedSpeech,
  autoAnnotateIntonation,
  autoAnnotateStress,
  computeScriptMetrics,
  doParse,
  extractVideoInfo,
  formatSeconds,
  groupTimedCaptionItems,
  parseManualTranscript,
  rechunkActiveScriptPreservingMarks,
} from './utils/prosodyEngine';
import {
  createBlankProject,
  deriveProjectTitle,
  inferSourceType,
  loadInitialLibrary,
  loadProviderPreferences,
  loadRecentScenarios,
  loadThemePreference,
  normalizeLegacyPayload,
  recordRecentScenario,
  saveLibraryAndSyncLegacy,
  saveProviderPreferences,
  saveThemePreference,
} from './utils/storage';
import { TopNav } from './components/TopNav';
import { LibraryDrawer } from './components/LibraryDrawer';
import { SetupView } from './components/SetupView';
import { StudioToolbar } from './components/StudioToolbar';
import { VideoShadowDock } from './components/VideoShadowDock';
import { PracticeRecorderBar } from './components/PracticeRecorderBar';
import { ProsodyCanvas } from './components/ProsodyCanvas';
import { TeleprompterModal } from './components/TeleprompterModal';
import { Modals } from './components/Modals';

const MAX_HISTORY = 50;

export default function App() {
  // ── INITIAL LIBRARY RESTORE ─────────────────────────────────────────────
  const initialLib = useMemo(() => loadInitialLibrary(), []);
  const initialActive = useMemo(
    () => initialLib.projects.find((p) => p.id === initialLib.activeId) || initialLib.projects[0],
    [initialLib]
  );

  const initialParsed = useMemo(() => {
    if (!initialActive.text?.trim()) return { chunks: [] as ParsedChunk[], count: 0 };
    if (
      initialActive.activeTedTalk &&
      initialActive.activeTedTalk.originalText === initialActive.text &&
      initialActive.activeTedTalk.originalChunks
    ) {
      const c = initialActive.activeTedTalk.originalChunks;
      const count = c.reduce((acc, ch) => acc + (ch.words ? ch.words.length : 0), 0);
      return { chunks: c, count };
    }
    return doParse(initialActive.text);
  }, [initialActive]);

  // ── LIBRARY & ACTIVE PROJECT STATE ──────────────────────────────────────
  const [projects, setProjects] = useState<SavedScriptProject[]>(initialLib.projects);
  const [activeProjectId, setActiveProjectId] = useState<string>(initialLib.activeId);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);

  const [stage, setStage] = useState<StageView>(
    initialLib.restoredFromStorage && initialActive.text.trim() ? 'studio' : 'setup'
  );

  const [inputText, setInputText] = useState<string>(initialActive.text || '');
  const [previousInputText, setPreviousInputText] = useState<string | null>(null);
  const [previousSetupSnapshot, setPreviousSetupSnapshot] = useState<MarkupSnapshot | null>(null);
  const [parsedChunks, setParsedChunks] = useState<ParsedChunk[]>(initialParsed.chunks);
  const [prompterChunks, setPrompterChunks] = useState<ParsedChunk[] | null>(null);
  const [prompterVersion, setPrompterVersion] = useState(0);
  const [totalWords, setTotalWords] = useState<number>(initialParsed.count);

  const [wordIntonations, setWordIntonations] = useState<number[]>(() => {
    const arr = new Array(initialParsed.count).fill(0);
    initialActive.wordIntonations.slice(0, initialParsed.count).forEach((v, i) => (arr[i] = v));
    return arr;
  });
  const [wordPacings, setWordPacings] = useState<number[]>(() => {
    const arr = new Array(initialParsed.count).fill(0);
    initialActive.wordPacings.slice(0, initialParsed.count).forEach((v, i) => (arr[i] = v));
    return arr;
  });
  const [spaceIntonations, setSpaceIntonations] = useState<number[]>(() => {
    const arr = new Array(initialParsed.count).fill(0);
    initialActive.spaceIntonations.slice(0, initialParsed.count).forEach((v, i) => (arr[i] = v));
    return arr;
  });
  const [spacePacings, setSpacePacings] = useState<number[]>(() => {
    const arr = new Array(initialParsed.count).fill(0);
    initialActive.spacePacings.slice(0, initialParsed.count).forEach((v, i) => (arr[i] = v));
    return arr;
  });

  const [customVideoId, setCustomVideoId] = useState<string>(initialActive.customVideoId || '');
  const [activeTedTalk, setActiveTedTalk] = useState<ActiveVideoData | null>(initialActive.activeTedTalk || null);
  const [chunkStart, setChunkStart] = useState<number | null>(initialActive.chunkStart ?? null);
  const [totalVideoDuration, setTotalVideoDuration] = useState<number>(initialActive.totalVideoDuration || 0);
  const [loopSegmentIndex, setLoopSegmentIndex] = useState<number | null>(null);

  // ── STUDIO TOOL & UI STATE ──────────────────────────────────────────────
  const [activeTool, setActiveTool] = useState<ActiveTool>('intonation');
  const [paintBrush, setPaintBrush] = useState<PaintBrush>({ kind: 'cycle' });
  const [isLegendVisible, setIsLegendVisible] = useState(true);
  const [isControlsVisible, setIsControlsVisible] = useState(true);
  const [canvasFontScale, setCanvasFontScale] = useState(1);
  const [saveToast, setSaveToast] = useState(false);

  // ── THEME STATE ─────────────────────────────────────────────────────────
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => loadThemePreference());

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    saveThemePreference(isDarkMode);
  }, [isDarkMode]);

  // ── UNDO / REDO HISTORY ─────────────────────────────────────────────────
  const [undoStack, setUndoStack] = useState<MarkupSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<MarkupSnapshot[]>([]);

  const pushUndoSnapshot = useCallback(
    (snapshot?: MarkupSnapshot) => {
      const snap: MarkupSnapshot = snapshot || {
        wordIntonations: [...wordIntonations],
        wordPacings: [...wordPacings],
        spaceIntonations: [...spaceIntonations],
        spacePacings: [...spacePacings],
      };
      setUndoStack((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snap]);
      setRedoStack([]);
    },
    [wordIntonations, wordPacings, spaceIntonations, spacePacings]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    const isStructural = last.inputText !== undefined;
    const currentSnapshot: MarkupSnapshot = {
      wordIntonations: [...wordIntonations],
      wordPacings: [...wordPacings],
      spaceIntonations: [...spaceIntonations],
      spacePacings: [...spacePacings],
      ...(isStructural
        ? {
            inputText,
            parsedChunks,
            totalWords,
            activeTedTalk,
          }
        : {}),
    };

    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), currentSnapshot]);
    setWordIntonations(last.wordIntonations);
    setWordPacings(last.wordPacings);
    setSpaceIntonations(last.spaceIntonations);
    setSpacePacings(last.spacePacings);

    if (isStructural && last.inputText !== undefined) {
      const fallbackParsed = last.parsedChunks
        ? { chunks: last.parsedChunks, count: last.totalWords ?? totalWords }
        : doParse(last.inputText);
      setInputText(last.inputText);
      setParsedChunks(fallbackParsed.chunks);
      setTotalWords(fallbackParsed.count);
      setPrompterChunks(null);
      setLoopSegmentIndex(null);
      if ('activeTedTalk' in last) {
        setActiveTedTalk(last.activeTedTalk ?? null);
      }
    }
  }, [
    undoStack,
    wordIntonations,
    wordPacings,
    spaceIntonations,
    spacePacings,
    inputText,
    parsedChunks,
    totalWords,
    activeTedTalk,
  ]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const isStructural = next.inputText !== undefined;
    const currentSnapshot: MarkupSnapshot = {
      wordIntonations: [...wordIntonations],
      wordPacings: [...wordPacings],
      spaceIntonations: [...spaceIntonations],
      spacePacings: [...spacePacings],
      ...(isStructural
        ? {
            inputText,
            parsedChunks,
            totalWords,
            activeTedTalk,
          }
        : {}),
    };

    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), currentSnapshot]);
    setWordIntonations(next.wordIntonations);
    setWordPacings(next.wordPacings);
    setSpaceIntonations(next.spaceIntonations);
    setSpacePacings(next.spacePacings);

    if (isStructural && next.inputText !== undefined) {
      const fallbackParsed = next.parsedChunks
        ? { chunks: next.parsedChunks, count: next.totalWords ?? totalWords }
        : doParse(next.inputText);
      setInputText(next.inputText);
      setParsedChunks(fallbackParsed.chunks);
      setTotalWords(fallbackParsed.count);
      setPrompterChunks(null);
      setLoopSegmentIndex(null);
      if ('activeTedTalk' in next) {
        setActiveTedTalk(next.activeTedTalk ?? null);
      }
    }
  }, [
    redoStack,
    wordIntonations,
    wordPacings,
    spaceIntonations,
    spacePacings,
    inputText,
    parsedChunks,
    totalWords,
    activeTedTalk,
  ]);

  // Reset paint brush to cycle when switching mode so brushes never go stale
  const handleChangeTool = (tool: ActiveTool) => {
    setActiveTool(tool);
    setPaintBrush({ kind: 'cycle' });
  };

  // ── VIDEO PLAYER & SHADOWING STATE ──────────────────────────────────────
  const playerRef = useRef<VideoPlayerHandle | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const tedVideoRef = useRef<HTMLVideoElement | null>(null);
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [syncOffset, setSyncOffset] = useState(0);
  const [tedSeekTime, setTedSeekTime] = useState(0);
  const [manualSyncOffset, setManualSyncOffset] = useState(0.5);
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('fast');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState('');
  const [dockMode, setDockMode] = useState<VideoDockMode>('docked');
  const [pipSize, setPipSize] = useState<PipSize>('md');
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  // ── TELEPROMPTER STATE ──────────────────────────────────────────────────
  const isTeleprompterMode = stage === 'prompter';
  const [isPlaying, setIsPlaying] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(0.4);
  const teleprompterRef = useRef<HTMLDivElement | null>(null);
  const exactScrollRef = useRef(0);
  const speedRef = useRef(scrollSpeed);
  const elapsedTimeRef = useRef(0);
  const timerDomRef = useRef<HTMLSpanElement | null>(null);

  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    speedRef.current = scrollSpeed;
  }, [scrollSpeed]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      elapsedTimeRef.current += 1;
      if (timerDomRef.current) {
        timerDomRef.current.innerText = formatTime(elapsedTimeRef.current);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isPlaying]);

  useEffect(() => {
    let scrollFrame = 0;
    if (isTeleprompterMode && isPlaying && teleprompterRef.current) {
      exactScrollRef.current = teleprompterRef.current.scrollTop;
      let lastTime = performance.now();
      const scroll = (time: number) => {
        if (teleprompterRef.current) {
          const currentScroll = teleprompterRef.current.scrollTop;
          const dt = time - lastTime;
          lastTime = time;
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

  // Video playback polling + paragraph loop
  useEffect(() => {
    if (!activeTedTalk || stage !== 'studio') return;
    const interval = setInterval(() => {
      try {
        if (playerRef.current && playerRef.current.getCurrentTime) {
          Promise.resolve(playerRef.current.getCurrentTime())
            .then((time) => {
              const t = time || 0;
              setVideoCurrentTime(t);

              if (
                loopSegmentIndex !== null &&
                activeTedTalk.transcript &&
                activeTedTalk.transcript[loopSegmentIndex]
              ) {
                const start = Math.max(0, activeTedTalk.transcript[loopSegmentIndex].time + syncOffset);
                const nextSeg = activeTedTalk.transcript[loopSegmentIndex + 1];
                const end = nextSeg ? Math.max(start + 1.5, nextSeg.time + syncOffset) : start + 15;
                if (t >= end - 0.15 || t < start - 1.5) {
                  playerRef.current?.seekTo(start, true);
                }
              }
            })
            .catch(() => {});
        }
      } catch {
        // ignore
      }
    }, 250);
    return () => clearInterval(interval);
  }, [activeTedTalk, stage, loopSegmentIndex, syncOffset]);

  const handleChangePlaybackRate = (rate: number) => {
    setPlaybackRate(rate);
    try {
      if (ytPlayerRef.current?.setPlaybackRate) ytPlayerRef.current.setPlaybackRate(rate);
      if (playerRef.current?.setPlaybackRate) playerRef.current.setPlaybackRate(rate);
      if (tedVideoRef.current) tedVideoRef.current.playbackRate = rate;
    } catch {
      // ignore
    }
  };

  // ── MODALS STATE ────────────────────────────────────────────────────────
  const [modalConfig, setModalConfig] = useState<ModalConfig>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    isAlert: false,
    confirmText: 'Confirm',
    confirmStyle: 'destructive',
  });
  const closeModal = () =>
    setModalConfig({
      isOpen: false,
      title: '',
      message: '',
      onConfirm: null,
      isAlert: false,
      confirmText: 'Confirm',
      confirmStyle: 'destructive',
    });

  const [manualTranscriptConfig, setManualTranscriptConfig] = useState<ManualTranscriptConfig>({
    isOpen: false,
    videoId: '',
    text: '',
  });

  // ── PDF EXPORT STATE ────────────────────────────────────────────────────
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [pdfProgress, setPdfProgress] = useState({ current: 0, total: 0 });

  // ── DICTATION & MIC DEVICE STATE ────────────────────────────────────────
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

  // ── PRACTICE RECORDING & MULTI-TAKE STATE ───────────────────────────────
  const [isRecording, setIsRecording] = useState(false);
  const [takes, setTakes] = useState<PracticeTake[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [analyzingTakeId, setAnalyzingTakeId] = useState<string | null>(null);

  const practiceRecorderRef = useRef<MediaRecorder | null>(null);
  const practiceChunksRef = useRef<Blob[]>([]);
  const practiceStreamRef = useRef<MediaStream | null>(null);
  const practiceAudioCtxRef = useRef<AudioContext | null>(null);
  const recordingStartRef = useRef<number>(0);
  const practiceMeterRafRef = useRef<number>(0);
  const lastPracticeLevelRef = useRef<number>(0);
  const telemetrySubscribersRef = useRef<Set<(level: number, elapsedSec: number) => void>>(new Set());

  const telemetryBridge = useMemo<PracticeTelemetryBridge>(
    () => ({
      subscribe: (cb) => {
        telemetrySubscribersRef.current.add(cb);
        const elapsed = recordingStartRef.current
          ? Math.max(0, Math.round((Date.now() - recordingStartRef.current) / 1000))
          : 0;
        cb(lastPracticeLevelRef.current, elapsed);
        return () => {
          telemetrySubscribersRef.current.delete(cb);
        };
      },
    }),
    []
  );

  const emitPracticeTelemetry = useCallback((level: number, elapsedSec: number) => {
    lastPracticeLevelRef.current = level;
    telemetrySubscribersRef.current.forEach((cb) => cb(level, elapsedSec));
  }, []);

  const takesRef = useRef<PracticeTake[]>([]);
  takesRef.current = takes;

  useEffect(() => {
    return () => {
      takesRef.current.forEach((t) => URL.revokeObjectURL(t.url));
    };
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => {
      const elapsed = Math.max(0, Math.round((Date.now() - recordingStartRef.current) / 1000));
      emitPracticeTelemetry(lastPracticeLevelRef.current, elapsed);
    }, 500);
    return () => clearInterval(interval);
  }, [isRecording, emitPracticeTelemetry]);

  // ── AI SCRIPT TOOLS & PROVIDER PREFS STATE ──────────────────────────────
  const [providerHealth, setProviderHealth] = useState<ProviderHealth | null>(null);
  const [providerPrefs, setProviderPrefs] = useState<ProviderPreferences>(() =>
    loadProviderPreferences()
  );
  const [polishModelUsed, setPolishModelUsed] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.groqConfigured === 'boolean') {
          setProviderHealth({
            groqConfigured: data.groqConfigured,
            geminiConfigured: Boolean(data.geminiConfigured),
            apifyConfigured: Boolean(data.apifyConfigured),
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleChangeProviderPref = <K extends keyof ProviderPreferences>(
    key: K,
    value: ProviderPreferences[K]
  ) => {
    setProviderPrefs((prev) => {
      const next = { ...prev, [key]: value };
      saveProviderPreferences(next);
      return next;
    });
  };

  const [isCheckingScript, setIsCheckingScript] = useState(false);
  const [isFormattingScript, setIsFormattingScript] = useState(false);
  const [pendingCorrections, setPendingCorrections] = useState<CorrectionItem[]>([]);
  const [showCorrectionsBanner, setShowCorrectionsBanner] = useState(false);
  const [generatingScriptMode, setGeneratingScriptMode] = useState<PracticeScriptMode | null>(null);
  const [generatedScriptBrief, setGeneratedScriptBrief] = useState<GeneratedScriptBrief | null>(null);

  // ── AUTO-SAVE TO LIBRARY & LEGACY STORAGE ───────────────────────────────
  const skipSaveRef = useRef(true);
  useEffect(() => {
    const t = setTimeout(() => {
      skipSaveRef.current = false;
    }, 350);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (skipSaveRef.current) return;

    setProjects((prev) => {
      const idx = prev.findIndex((p) => p.id === activeProjectId);
      if (idx === -1) return prev;
      const current = prev[idx];
      const nextTitle =
        current.title === 'Untitled Script' && inputText.trim()
          ? deriveProjectTitle(inputText, activeTedTalk)
          : current.title;

      const updated: SavedScriptProject = {
        ...current,
        title: nextTitle,
        sourceType:
          current.sourceType === 'drill' && !activeTedTalk
            ? 'drill'
            : inferSourceType(activeTedTalk, customVideoId),
        text: inputText,
        wordIntonations,
        wordPacings,
        spaceIntonations,
        spacePacings,
        customVideoId,
        activeTedTalk,
        chunkStart,
        totalVideoDuration,
        updatedAt: Date.now(),
      };

      const nextList = [...prev];
      nextList[idx] = updated;
      saveLibraryAndSyncLegacy(nextList, activeProjectId);
      return nextList;
    });

    if (inputText.trim()) {
      setSaveToast(true);
      const timer = setTimeout(() => setSaveToast(false), 1800);
      return () => clearTimeout(timer);
    }
  }, [
    activeProjectId,
    inputText,
    wordIntonations,
    wordPacings,
    spaceIntonations,
    spacePacings,
    customVideoId,
    activeTedTalk,
    chunkStart,
    totalVideoDuration,
  ]);

  // ── MIC DEVICE DISCOVERY ────────────────────────────────────────────────
  const loadAudioDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter((d) => d.kind === 'audioinput');
      setAudioDevices(audioInputs);
      if (audioInputs.length > 0 && !selectedAudioDevice) {
        setSelectedAudioDevice(audioInputs[0].deviceId);
      }
    } catch (err) {
      console.error('Error enumerating devices:', err);
    }
  }, [selectedAudioDevice]);

  useEffect(() => {
    loadAudioDevices();
    if (navigator.mediaDevices?.addEventListener) {
      const handleDeviceChange = () => loadAudioDevices();
      navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
      return () => navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
    }
  }, [loadAudioDevices]);

  const requestMicPermissionAndLoadDevices = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedAudioDevice ? { deviceId: { exact: selectedAudioDevice } } : true,
      });
      stream.getTracks().forEach((track) => track.stop());
      await loadAudioDevices();
    } catch (err) {
      console.error('Mic permission error:', err);
    }
  };

  // ── LIBRARY OPERATIONS ──────────────────────────────────────────────────
  const applyProjectToState = (proj: SavedScriptProject, targetStage?: StageView) => {
    setActiveProjectId(proj.id);
    setInputText(proj.text || '');
    setPreviousInputText(null);
    setPreviousSetupSnapshot(null);
    setCustomVideoId(proj.customVideoId || '');
    setActiveTedTalk(proj.activeTedTalk || null);
    setChunkStart(proj.chunkStart ?? null);
    setTotalVideoDuration(proj.totalVideoDuration || 0);
    setLoopSegmentIndex(null);
    setUndoStack([]);
    setRedoStack([]);
    setPendingCorrections([]);
    setShowCorrectionsBanner(false);
    setGeneratedScriptBrief(null);
    setPrompterChunks(null);

    let chunksToUse: ParsedChunk[] = [];
    let countToUse = 0;
    if (
      proj.activeTedTalk &&
      proj.activeTedTalk.originalText === proj.text &&
      proj.activeTedTalk.originalChunks
    ) {
      chunksToUse = proj.activeTedTalk.originalChunks;
      countToUse = chunksToUse.reduce((acc, c) => acc + (c.words ? c.words.length : 0), 0);
    } else if (proj.text?.trim()) {
      const parsed = doParse(proj.text);
      chunksToUse = parsed.chunks;
      countToUse = parsed.count;
    }

    const fill = (arr: number[]) => {
      const next = new Array(countToUse).fill(0);
      arr.slice(0, countToUse).forEach((v, i) => (next[i] = v));
      return next;
    };

    setParsedChunks(chunksToUse);
    setTotalWords(countToUse);
    setWordIntonations(fill(proj.wordIntonations || []));
    setWordPacings(fill(proj.wordPacings || []));
    setSpaceIntonations(fill(proj.spaceIntonations || []));
    setSpacePacings(fill(proj.spacePacings || []));

    if (targetStage) {
      setStage(targetStage);
    } else {
      setStage(proj.text?.trim() ? 'studio' : 'setup');
    }
  };

  const handleCreateNewProject = () => {
    const blank = createBlankProject();
    setProjects((prev) => {
      const next = [blank, ...prev];
      saveLibraryAndSyncLegacy(next, blank.id);
      return next;
    });
    applyProjectToState(blank, 'setup');
  };

  const spawnAndActivateProject = (partial: Partial<SavedScriptProject>, targetStage: StageView) => {
    const created = createBlankProject(partial);
    setProjects((prev) => {
      const currentIsEmpty =
        prev.length === 1 && !prev[0].text.trim() && !prev[0].activeTedTalk;
      const next = currentIsEmpty ? [created] : [created, ...prev];
      saveLibraryAndSyncLegacy(next, created.id);
      return next;
    });
    applyProjectToState(created, targetStage);
  };

  const handleRenameProject = (id: string, title: string) => {
    setProjects((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, title } : p));
      saveLibraryAndSyncLegacy(next, activeProjectId);
      return next;
    });
  };

  const handleDuplicateProject = (id: string) => {
    const src = projects.find((p) => p.id === id);
    if (!src) return;
    const dup = createBlankProject({
      ...src,
      title: `${src.title} (Copy)`,
      updatedAt: Date.now(),
    });
    setProjects((prev) => {
      const next = [dup, ...prev];
      saveLibraryAndSyncLegacy(next, dup.id);
      return next;
    });
    applyProjectToState(dup, dup.text.trim() ? 'studio' : 'setup');
  };

  const handleDeleteProject = (id: string) => {
    if (projects.length <= 1) {
      handleStartOver();
      return;
    }
    const remaining = projects.filter((p) => p.id !== id);
    const nextActive = id === activeProjectId ? remaining[0] : remaining.find((p) => p.id === activeProjectId) || remaining[0];
    setProjects(remaining);
    saveLibraryAndSyncLegacy(remaining, nextActive.id);
    if (id === activeProjectId) {
      applyProjectToState(nextActive);
    }
  };

  const handleExportProjectById = (id: string) => {
    const proj = projects.find((p) => p.id === id);
    if (!proj) return;
    const state = {
      title: proj.title,
      text: proj.text,
      activeTedTalk: proj.activeTedTalk,
      wordIntonations: proj.wordIntonations,
      wordPacings: proj.wordPacings,
      spaceIntonations: proj.spaceIntonations,
      spacePacings: proj.spacePacings,
      customVideoId: proj.customVideoId,
      chunkStart: proj.chunkStart,
      totalVideoDuration: proj.totalVideoDuration,
    };
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'elite-speech-studio-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const raw = JSON.parse((ev.target?.result as string) || '{}');
        if (!raw?.text?.trim()) throw new Error('Invalid file');
        const imported = normalizeLegacyPayload(raw);
        setProjects((prev) => {
          const currentIsEmpty =
            prev.length === 1 && !prev[0].text.trim() && !prev[0].activeTedTalk;
          const next = currentIsEmpty ? [imported] : [imported, ...prev];
          saveLibraryAndSyncLegacy(next, imported.id);
          return next;
        });
        applyProjectToState(imported, 'studio');
        setIsLibraryOpen(false);
      } catch {
        setModalConfig({
          isOpen: true,
          title: 'Invalid File',
          message: 'Could not load file. Please ensure it is a valid Prosody Studio backup JSON file.',
          isAlert: true,
          confirmText: 'Okay',
          confirmStyle: 'primary',
          onConfirm: closeModal,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // ── START / ENTER STUDIO PARSER ─────────────────────────────────────────
  const handleStartPractice = (overrideText?: string | React.MouseEvent) => {
    const textToParse = typeof overrideText === 'string' ? overrideText : inputText;
    if (!textToParse.trim()) return;

    let nextTalk = activeTedTalk;
    if (customVideoId && !activeTedTalk) {
      const { parsedVideoId } = extractVideoInfo(customVideoId);
      nextTalk = {
        id: 'custom-' + parsedVideoId,
        videoId: parsedVideoId,
        transcript: [],
        title: 'Custom Video',
        speaker: 'Unknown',
      };
      setActiveTedTalk(nextTalk);
    }

    let chunksToUse: ParsedChunk[];
    let countToUse: number;
    if (nextTalk && nextTalk.originalText === textToParse && nextTalk.originalChunks) {
      chunksToUse = nextTalk.originalChunks;
      countToUse = nextTalk.originalChunks.reduce((acc, c) => acc + (c.words ? c.words.length : 0), 0);
    } else {
      const parsed = doParse(textToParse);
      chunksToUse = parsed.chunks;
      countToUse = parsed.count;
    }

    setParsedChunks(chunksToUse);
    setPrompterChunks(null);
    setTotalWords(countToUse);

    const resize = (arr: number[]) => {
      const next = new Array(countToUse).fill(0);
      for (let i = 0; i < Math.min(arr.length, countToUse); i++) next[i] = arr[i];
      return next;
    };

    setWordIntonations(resize(wordIntonations));
    setWordPacings(resize(wordPacings));
    setSpaceIntonations(resize(spaceIntonations));
    setSpacePacings(resize(spacePacings));
    setStage('studio');
  };

  const handleNavigateStage = (nextStage: StageView) => {
    if (nextStage === stage) return;
    if (nextStage === 'setup') {
      setIsPlaying(false);
      setTedSeekTime(0);
      setSyncOffset(0);
      setLoopSegmentIndex(null);
      setStage('setup');
      return;
    }
    if (nextStage === 'studio') {
      setIsPlaying(false);
      handleStartPractice();
      return;
    }
    if (nextStage === 'prompter') {
      if (!inputText.trim()) return;
      if (stage === 'setup') {
        handleStartPractice();
      }
      if (playerRef.current?.pauseVideo) {
        try {
          playerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }
      setStage('prompter');
    }
  };

  // ── DICTATION LOGIC ─────────────────────────────────────────────────────
  const toggleDictation = async () => {
    if (isDictating || isDictatingRef.current) {
      isDictatingRef.current = false;
      setIsDictating(false);

      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch {
          // ignore
        }
        speechRecognitionRef.current = null;
      }

      if (dictationRecorderRef.current && dictationRecorderRef.current.state !== 'inactive') {
        setIsTranscribingAudio(true);
        setInterimTranscript('Processing spoken text...');

        dictationRecorderRef.current.onstop = async () => {
          try {
            const blob = new Blob(dictationChunksRef.current, {
              type: dictationRecorderRef.current?.mimeType || 'audio/webm',
            });

            if (audioStreamRef.current) {
              audioStreamRef.current.getTracks().forEach((t) => t.stop());
              audioStreamRef.current = null;
            }
            if (audioContextRef.current) {
              try {
                audioContextRef.current.close();
              } catch {
                // ignore
              }
              audioContextRef.current = null;
            }
            setAudioVolumeLevel(0);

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
                    body: JSON.stringify({
                      audioBase64: base64Audio,
                      mimeType: blob.type,
                      provider: providerPrefs.dictation,
                    }),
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
                  console.error('Transcribe API error:', err);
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
            console.error('Error processing recording:', err);
            setIsTranscribingAudio(false);
            setInterimTranscript('');
          }
        };

        try {
          dictationRecorderRef.current.requestData();
          dictationRecorderRef.current.stop();
        } catch {
          // ignore
        }
      } else {
        if (audioStreamRef.current) {
          audioStreamRef.current.getTracks().forEach((t) => t.stop());
          audioStreamRef.current = null;
        }
        if (audioContextRef.current) {
          try {
            audioContextRef.current.close();
          } catch {
            // ignore
          }
          audioContextRef.current = null;
        }
        setAudioVolumeLevel(0);
        setIsTranscribingAudio(false);
        setInterimTranscript('');
      }
      return;
    }

    // Start dictation
    initialDictationTextRef.current = inputText;
    baselineTextRef.current = inputText;
    isDictatingRef.current = true;
    setIsDictating(true);
    setIsTranscribingAudio(false);
    setInterimTranscript('Listening... speak now');

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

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
          console.warn('Speech recognition notice:', err?.error || err);
        };

        recognition.onend = () => {
          if (isDictatingRef.current) {
            try {
              recognition.start();
            } catch {
              // ignore
            }
          }
        };

        recognition.start();
        speechRecognitionRef.current = recognition;
      } catch (e) {
        console.warn('WebSpeech init notice:', e);
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedAudioDevice
          ? { deviceId: { exact: selectedAudioDevice }, echoCancellation: true, noiseSuppression: true }
          : { echoCancellation: true, noiseSuppression: true },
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
        if (e.data && e.data.size > 0) dictationChunksRef.current.push(e.data);
      };
      mediaRecorder.start(250);
    } catch (e) {
      console.warn('Mic MediaRecorder notice:', e);
    }
  };

  // ── PRACTICE RECORDING & MULTI-TAKE DELIVERY CHECK ──────────────────────
  const stopPracticeStream = () => {
    if (practiceMeterRafRef.current) {
      cancelAnimationFrame(practiceMeterRafRef.current);
      practiceMeterRafRef.current = 0;
    }
    if (practiceStreamRef.current) {
      practiceStreamRef.current.getTracks().forEach((t) => t.stop());
      practiceStreamRef.current = null;
    }
    if (practiceAudioCtxRef.current) {
      try {
        practiceAudioCtxRef.current.close();
      } catch {
        // ignore
      }
      practiceAudioCtxRef.current = null;
    }
    emitPracticeTelemetry(0, 0);
  };

  const startActualRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedAudioDevice
          ? { deviceId: { exact: selectedAudioDevice }, echoCancellation: true, noiseSuppression: true }
          : true,
      });
      practiceStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        practiceAudioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        let lastMeterUpdate = 0;
        const tickMeter = (now: number) => {
          if (!practiceStreamRef.current) return;
          if (now - lastMeterUpdate >= 66) {
            lastMeterUpdate = now;
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
            const level = Math.min(100, Math.round((sum / dataArray.length / 128) * 100));
            const elapsed = Math.max(0, Math.round((Date.now() - recordingStartRef.current) / 1000));
            emitPracticeTelemetry(level, elapsed);
          }
          practiceMeterRafRef.current = requestAnimationFrame(tickMeter);
        };
        practiceMeterRafRef.current = requestAnimationFrame(tickMeter);
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      practiceRecorderRef.current = mediaRecorder;
      practiceChunksRef.current = [];
      recordingStartRef.current = Date.now();
      emitPracticeTelemetry(0, 0);

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) practiceChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const durationSec = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
        const audioBlob = new Blob(practiceChunksRef.current, {
          type: mediaRecorder.mimeType || 'audio/webm',
        });
        const audioUrl = URL.createObjectURL(audioBlob);
        stopPracticeStream();

        setTakes((prev) => {
          const takeNum = prev.length + 1;
          const nextTake: PracticeTake = {
            id: `take_${Date.now()}`,
            label: `Take ${takeNum}`,
            url: audioUrl,
            blob: audioBlob,
            durationSec,
            createdAt: Date.now(),
          };
          setActiveTakeId(nextTake.id);
          return [...prev, nextTake];
        });
      };

      mediaRecorder.start(1000);
      setIsRecording(true);
      if (isTeleprompterMode && !isPlaying) setIsPlaying(true);
    } catch (err) {
      console.error('Error accessing microphone:', err);
      stopPracticeStream();
      setModalConfig({
        isOpen: true,
        title: 'Microphone Error',
        message: 'Could not access the microphone. Please check your browser permissions.',
        isAlert: true,
        confirmText: 'Okay',
        confirmStyle: 'primary',
        onConfirm: closeModal,
      });
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      if (practiceRecorderRef.current && practiceRecorderRef.current.state !== 'inactive') {
        practiceRecorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    const hasSeenWarning = localStorage.getItem('elite-speech-mic-warning');
    if (!hasSeenWarning) {
      setModalConfig({
        isOpen: true,
        title: 'First-time Mic Setup',
        message:
          'If this is your first time granting microphone access, your browser may prompt or refresh. Make sure you have exported a backup if needed before proceeding.',
        isAlert: false,
        confirmText: 'Proceed to Record',
        confirmStyle: 'primary',
        onConfirm: () => {
          localStorage.setItem('elite-speech-mic-warning', 'true');
          closeModal();
          setTimeout(() => startActualRecording(), 250);
        },
      });
    } else {
      startActualRecording();
    }
  };

  const handleDeleteTake = (id: string) => {
    setTakes((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target) URL.revokeObjectURL(target.url);
      const next = prev.filter((t) => t.id !== id);
      if (activeTakeId === id) {
        setActiveTakeId(next.length > 0 ? next[next.length - 1].id : null);
      }
      return next;
    });
  };

  const handleAnalyzeTake = (takeId: string) => {
    const take = takes.find((t) => t.id === takeId);
    if (!take || analyzingTakeId) return;
    setAnalyzingTakeId(takeId);

    const reader = new FileReader();
    reader.readAsDataURL(take.blob);
    reader.onloadend = async () => {
      try {
        const base64Audio = reader.result as string;
        const res = await fetch('/api/transcribe-audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: base64Audio,
            mimeType: take.blob.type,
            includeTimestamps: true,
            provider: providerPrefs.delivery,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Failed to analyze spoken delivery');
        }
        const data = await res.json();
        const analysis = {
          ...analyzeDeliveryTake(inputText, data, take.durationSec),
          modelUsed: data.modelUsed,
        };
        setTakes((prev) => prev.map((t) => (t.id === takeId ? { ...t, analysis } : t)));
      } catch (err: any) {
        setModalConfig({
          isOpen: true,
          title: 'Delivery Check Failed',
          message: err.message || 'Could not analyze take with Whisper STT.',
          isAlert: true,
          confirmText: 'Okay',
          confirmStyle: 'primary',
          onConfirm: closeModal,
        });
      } finally {
        setAnalyzingTakeId(null);
      }
    };
  };

  // ── AI SCRIPT PREP HANDLERS ─────────────────────────────────────────────
  const handleFormatScript = async () => {
    if (!inputText.trim() || isFormattingScript) return;
    setIsFormattingScript(true);
    try {
      const res = await fetch('/api/format-transcript', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: inputText, provider: providerPrefs.polish }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to format transcript');
      }
      const data = await res.json();
      if (data.formattedText?.trim()) {
        setPreviousInputText(inputText);
        setInputText(data.formattedText.trim());
        setPolishModelUsed(data.modelUsed || null);
      }
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        title: 'Format Error',
        message: err.message || 'Could not format script punctuation.',
        isAlert: true,
        confirmText: 'Okay',
        confirmStyle: 'primary',
        onConfirm: closeModal,
      });
    } finally {
      setIsFormattingScript(false);
    }
  };

  const handleCheckScript = async () => {
    if (!inputText.trim() || isCheckingScript) return;
    setIsCheckingScript(true);
    try {
      const res = await fetch('/api/check-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: inputText, provider: providerPrefs.polish }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to check script');
      }
      const data = await res.json();
      setPendingCorrections(Array.isArray(data.corrections) ? data.corrections : []);
      setPolishModelUsed(data.modelUsed || null);
      setShowCorrectionsBanner(true);
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        title: 'Script Check Issue',
        message: err.message || 'Could not check script with AI. Please try again.',
        isAlert: true,
        confirmText: 'Okay',
        confirmStyle: 'primary',
        onConfirm: closeModal,
      });
    } finally {
      setIsCheckingScript(false);
    }
  };

  const handleAcceptCorrection = (corr: CorrectionItem, index: number) => {
    if (corr.original) {
      setPreviousInputText(inputText);
      setInputText((prev) => applySmartCorrection(prev, corr.original, corr.replacement));
    }
    setPendingCorrections((prev) => prev.filter((_, i) => i !== index));
  };

  const handleIgnoreCorrection = (index: number) => {
    setPendingCorrections((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAcceptAllCorrections = () => {
    if (pendingCorrections.length === 0) return;
    setPreviousInputText(inputText);
    let updated = inputText;
    pendingCorrections.forEach((corr) => {
      if (corr.original) {
        updated = applySmartCorrection(updated, corr.original, corr.replacement);
      }
    });
    setInputText(updated);
    setPendingCorrections([]);
  };

  const handleGeneratePracticeScript = async (options: PracticeScriptRequestOptions) => {
    setGeneratingScriptMode(options.mode);
    try {
      const recentScenarios = loadRecentScenarios();
      const res = await fetch('/api/generate-connected-speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: options.mode,
          focus: options.focus,
          length: options.length,
          topic: options.topic,
          recentScenarios,
          provider: providerPrefs.drill,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to generate practice script.');
      }
      const data = await res.json();
      if (data.text) {
        const parsed = doParse(data.text);
        const resolvedTitle =
          typeof data.title === 'string' && data.title.trim()
            ? data.title.trim()
            : data.scenario
              ? `${data.isProfessional ? 'Business' : 'Casual'}: ${String(data.scenario).slice(0, 40)}`
              : deriveProjectTitle(data.text);

        if (typeof data.scenario === 'string' && data.scenario.trim()) {
          recordRecentScenario(data.scenario.trim());
        } else if (resolvedTitle) {
          recordRecentScenario(resolvedTitle);
        }

        spawnAndActivateProject(
          {
            title: resolvedTitle,
            sourceType: 'drill',
            text: data.text,
            wordIntonations: new Array(parsed.count).fill(0),
            wordPacings: new Array(parsed.count).fill(0),
            spaceIntonations: new Array(parsed.count).fill(0),
            spacePacings: new Array(parsed.count).fill(0),
            customVideoId: '',
            activeTedTalk: null,
          },
          'setup'
        );

        // Pre-select the matching Studio tool so clicking "Open in Prosody Studio" lands on the right mode
        const nextTool: ActiveTool =
          options.focus === 'connected'
            ? 'connected'
            : options.focus === 'stress'
              ? 'persuasion'
              : 'intonation';
        setActiveTool(nextTool);
        setPaintBrush({ kind: 'cycle' });

        setGeneratedScriptBrief({
          title: resolvedTitle,
          scenario:
            typeof data.scenario === 'string' && data.scenario.trim()
              ? data.scenario.trim()
              : options.topic || resolvedTitle,
          coachingTip:
            typeof data.coachingTip === 'string' ? data.coachingTip.trim() : '',
          mode: options.mode,
          focus: options.focus,
          length: options.length,
          topic: options.topic,
          modelUsed: typeof data.modelUsed === 'string' ? data.modelUsed : undefined,
        });
      }
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        title: 'Script Generator Error',
        message: err.message || 'Could not generate practice script.',
        isAlert: true,
        confirmText: 'Okay',
        confirmStyle: 'primary',
        onConfirm: closeModal,
      });
    } finally {
      setGeneratingScriptMode(null);
    }
  };

  // ── VIDEO TRANSCRIPT & DEEP AI IMPORT ───────────────────────────────────
  const handleCustomVideoSubmit = async (nextStartTime?: number) => {
    if (!customVideoId.trim()) return;
    const { parsedVideoId, urlForAudio, isTed } = extractVideoInfo(customVideoId);

    const isAppend = typeof nextStartTime === 'number';
    const activeStart = isAppend ? (nextStartTime as number) : 0;
    const videoProvider = providerPrefs.video;
    const useDeepAudioPipeline = videoProvider === 'groq' || (videoProvider === 'auto' && analysisMode === 'deep');
    const transcriptProviderParam = videoProvider === 'groq' ? 'auto' : videoProvider;

    setIsAnalyzing(true);
    setAnalysisProgress(
      isAppend
        ? `Preparing chunk analysis from ${formatSeconds(activeStart)}...`
        : !useDeepAudioPipeline
          ? videoProvider === 'gemini'
            ? 'Transcribing YouTube video via Gemini 3.x...'
            : videoProvider === 'apify'
              ? 'Extracting transcript via Apify...'
              : 'Extracting instant transcript...'
          : 'Initializing Groq Whisper audio analysis...'
    );

    try {
      let data: any;
      if (!useDeepAudioPipeline) {
        const res = await fetch(
          `/api/transcript?videoId=${encodeURIComponent(parsedVideoId)}&provider=${encodeURIComponent(transcriptProviderParam)}`
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Failed to fetch transcript');
        }
        data = await res.json();
      } else {
        const analyzeRes = await fetch('/api/analyze-audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: urlForAudio, startTime: activeStart, duration: 180 }),
        });

        if (analyzeRes.ok) {
          const { jobId } = await analyzeRes.json();
          setAnalysisProgress(isAppend ? 'Queueing next chunk...' : 'Queueing analysis...');
          let attempts = 0;
          while (attempts < 120) {
            await new Promise((r) => setTimeout(r, 3000));
            const statusRes = await fetch(`/api/analyze-audio/status/${jobId}`);
            if (!statusRes.ok) throw new Error('Failed to check analysis status.');
            const jobStatus = await statusRes.json();
            if (jobStatus.progress) setAnalysisProgress(jobStatus.progress);
            if (jobStatus.status === 'completed') {
              data = jobStatus.result;
              break;
            }
            if (jobStatus.status === 'failed') {
              if (videoProvider === 'groq') {
                throw new Error(jobStatus.error || 'Groq audio analysis failed.');
              }
              setAnalysisProgress('Groq analysis failed. Extracting plain transcript instead...');
              const res = await fetch(`/api/transcript?videoId=${encodeURIComponent(parsedVideoId)}&provider=auto`);
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Failed to fetch transcript');
              }
              data = await res.json();
              break;
            }
            attempts++;
          }
          if (!data) throw new Error('Analysis timed out. Please try again.');
        } else {
          if (isAppend) throw new Error('Groq analysis initialization failed for next chunk.');
          if (videoProvider === 'groq') {
            const err = await analyzeRes.json().catch(() => ({}));
            throw new Error(err.error || 'Groq audio analysis initialization failed.');
          }
          setAnalysisProgress('Falling back to plain transcript...');
          const res = await fetch(`/api/transcript?videoId=${encodeURIComponent(parsedVideoId)}&provider=auto`);
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to fetch transcript');
          }
          data = await res.json();
        }
      }

      const groupedTranscript = isAppend && activeTedTalk ? [...activeTedTalk.transcript] : [];
      let combinedText = isAppend && activeTedTalk ? activeTedTalk.originalText || '' : '';

      if (data.isGroqAnalyzed) {
        let globalWordIndex = isAppend ? totalWords : 0;
        const chunks: ParsedChunk[] =
          isAppend && activeTedTalk?.originalChunks ? [...activeTedTalk.originalChunks] : [];

        let currentText = '';
        let currentStartTime: number | null = null;
        let currentSegmentWords: any[] = [];

        data.transcript.forEach((segment: any, segmentIndex: number) => {
          if (currentStartTime === null) currentStartTime = segment.time;
          const cleanedText = segment.text.replace(/\s+/g, ' ');
          currentText += (currentText ? ' ' : '') + cleanedText;
          if (segment.words) segment.words.forEach((w: any) => currentSegmentWords.push(w));

          const isSentenceEnd = /[.?!]["']?\s*$/.test(currentText);
          const isClauseEnd = /[,;:—]\s*$/.test(currentText);
          const isLastSegment = segmentIndex === data.transcript.length - 1;

          if (
            (currentText.length >= 110 && isSentenceEnd) ||
            (currentText.length >= 155 && isClauseEnd) ||
            currentText.length >= 220 ||
            isLastSegment
          ) {
            const mappedWords = currentSegmentWords.map((w: any, idx: number) => {
              const obj = {
                text: w.text,
                phoneme: w.phoneme,
                start: w.start,
                end: w.end,
                index: globalWordIndex,
                isLastInChunk: idx === currentSegmentWords.length - 1,
              };
              globalWordIndex++;
              return obj;
            });

            if (mappedWords.length > 0) {
              chunks.push({ type: 'text', words: mappedWords, time: currentStartTime ?? 0 });
              chunks.push({ type: 'empty_line' });
              const finalText = currentText
                .replace(/&amp;/g, '&')
                .replace(/&#39;/g, "'")
                .replace(/&quot;/g, '"')
                .trim();
              combinedText += (combinedText ? '\n\n' : '') + finalText;
              groupedTranscript.push({ time: currentStartTime ?? 0, text: finalText });
            }

            currentText = '';
            currentStartTime = null;
            currentSegmentWords = [];
          }
        });

        const customTalk: ActiveVideoData = {
          id: 'custom-' + parsedVideoId,
          videoId: parsedVideoId,
          transcript: groupedTranscript,
          title: isTed ? 'TED Talk (Analyzed)' : 'YouTube Video (Analyzed)',
          speaker: 'Unknown',
          audioUrl: data.audioUrl,
          videoUrl: data.videoUrl,
          originalChunks: chunks,
          originalText: combinedText,
        };

        if (isAppend) {
          const additionalWordsCount = globalWordIndex - totalWords;
          setActiveTedTalk(customTalk);
          setInputText(combinedText);
          setParsedChunks(chunks);
          setPrompterChunks(null);
          setTotalWords(globalWordIndex);
          setWordIntonations((prev) => [...prev, ...new Array(additionalWordsCount).fill(0)]);
          setWordPacings((prev) => [...prev, ...new Array(additionalWordsCount).fill(0)]);
          setSpaceIntonations((prev) => [...prev, ...new Array(additionalWordsCount).fill(0)]);
          setSpacePacings((prev) => [...prev, ...new Array(additionalWordsCount).fill(0)]);
          setChunkStart(data.startTime ?? 0);
          setTotalVideoDuration(data.totalDuration ?? 0);
        } else {
          const shouldCreateNew = Boolean(inputText.trim() && activeTedTalk?.videoId !== parsedVideoId);
          if (shouldCreateNew) {
            spawnAndActivateProject(
              {
                title: deriveProjectTitle(combinedText, customTalk),
                sourceType: isTed ? 'ted' : 'youtube',
                text: combinedText,
                wordIntonations: new Array(globalWordIndex).fill(0),
                wordPacings: new Array(globalWordIndex).fill(0),
                spaceIntonations: new Array(globalWordIndex).fill(0),
                spacePacings: new Array(globalWordIndex).fill(0),
                customVideoId,
                activeTedTalk: customTalk,
                chunkStart: data.startTime ?? 0,
                totalVideoDuration: data.totalDuration ?? 0,
              },
              'studio'
            );
          } else {
            setActiveTedTalk(customTalk);
            setTedSeekTime(0);
            setSyncOffset(0);
            setInputText(combinedText);
            setParsedChunks(chunks);
            setPrompterChunks(null);
            setTotalWords(globalWordIndex);
            setWordIntonations(new Array(globalWordIndex).fill(0));
            setWordPacings(new Array(globalWordIndex).fill(0));
            setSpaceIntonations(new Array(globalWordIndex).fill(0));
            setSpacePacings(new Array(globalWordIndex).fill(0));
            setChunkStart(data.startTime ?? 0);
            setTotalVideoDuration(data.totalDuration ?? 0);
            setStage('studio');
          }
        }
      } else {
        const nextSegments = groupTimedCaptionItems(
          Array.isArray(data.transcript) ? data.transcript : [],
          Boolean(data.isPreformatted)
        );
        groupedTranscript.push(...nextSegments);

        const customTalk: ActiveVideoData = {
          id: 'custom-' + parsedVideoId,
          videoId: parsedVideoId,
          transcript: groupedTranscript,
          title: isTed ? 'TED Talk' : 'YouTube Video',
          speaker: 'Unknown',
          isFastMode: analysisMode === 'fast',
        };
        combinedText = customTalk.transcript.map((t) => t.text).join('\n\n');
        const parsed = doParse(combinedText);

        const shouldCreateNew = Boolean(inputText.trim() && activeTedTalk?.videoId !== parsedVideoId);
        if (shouldCreateNew) {
          spawnAndActivateProject(
            {
              title: deriveProjectTitle(combinedText, customTalk),
              sourceType: isTed ? 'ted' : 'youtube',
              text: combinedText,
              wordIntonations: new Array(parsed.count).fill(0),
              wordPacings: new Array(parsed.count).fill(0),
              spaceIntonations: new Array(parsed.count).fill(0),
              spacePacings: new Array(parsed.count).fill(0),
              customVideoId,
              activeTedTalk: customTalk,
              chunkStart: null,
              totalVideoDuration: 0,
            },
            'studio'
          );
        } else {
          setActiveTedTalk(customTalk);
          setTedSeekTime(0);
          setSyncOffset(0);
          setInputText(combinedText);
          setParsedChunks(parsed.chunks);
          setPrompterChunks(null);
          setTotalWords(parsed.count);
          setWordIntonations(new Array(parsed.count).fill(0));
          setWordPacings(new Array(parsed.count).fill(0));
          setSpaceIntonations(new Array(parsed.count).fill(0));
          setSpacePacings(new Array(parsed.count).fill(0));
          setChunkStart(null);
          setTotalVideoDuration(0);
          setStage('studio');
        }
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
          onConfirm: closeModal,
        });
        return;
      }
      if (
        providerPrefs.video !== 'auto' &&
        typeof e?.message === 'string' &&
        (e.message.includes('configured') || e.message.includes('supports YouTube'))
      ) {
        setModalConfig({
          isOpen: true,
          title: 'Provider Not Ready',
          message: e.message,
          isAlert: true,
          confirmText: 'Okay',
          confirmStyle: 'primary',
          onConfirm: closeModal,
        });
        return;
      }
      setManualTranscriptConfig({ isOpen: true, videoId: parsedVideoId, text: '' });
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress('');
    }
  };

  const handleManualTranscriptSubmit = () => {
    const text = manualTranscriptConfig.text;
    const videoId = manualTranscriptConfig.videoId;
    if (!text.trim()) {
      setManualTranscriptConfig((prev) => ({ ...prev, isOpen: false }));
      return;
    }

    const { talk, combinedText } = parseManualTranscript(text, videoId);
    const parsed = doParse(combinedText);
    setManualTranscriptConfig({ isOpen: false, videoId: '', text: '' });

    if (inputText.trim() && (!activeTedTalk || activeTedTalk.videoId !== videoId)) {
      spawnAndActivateProject(
        {
          title: deriveProjectTitle(combinedText, talk),
          sourceType: inferSourceType(talk, videoId),
          text: combinedText,
          wordIntonations: new Array(parsed.count).fill(0),
          wordPacings: new Array(parsed.count).fill(0),
          spaceIntonations: new Array(parsed.count).fill(0),
          spacePacings: new Array(parsed.count).fill(0),
          customVideoId: videoId,
          activeTedTalk: talk,
        },
        'studio'
      );
    } else {
      setActiveTedTalk(talk);
      setTedSeekTime(0);
      setSyncOffset(0);
      setInputText(combinedText);
      setParsedChunks(parsed.chunks);
      setPrompterChunks(null);
      setTotalWords(parsed.count);
      setWordIntonations(new Array(parsed.count).fill(0));
      setWordPacings(new Array(parsed.count).fill(0));
      setSpaceIntonations(new Array(parsed.count).fill(0));
      setSpacePacings(new Array(parsed.count).fill(0));
      setStage('studio');
    }
  };

  // ── WORD / SPACE ANNOTATION HANDLERS ────────────────────────────────────
  const handleWordClick = (index: number, _chunkIndex: number, _e: React.MouseEvent) => {
    pushUndoSnapshot();

    if (paintBrush.kind === 'eraser') {
      setWordIntonations((prev) => {
        const next = [...prev];
        next[index] = 0;
        return next;
      });
      setWordPacings((prev) => {
        const next = [...prev];
        next[index] = 0;
        return next;
      });
      return;
    }

    if (paintBrush.kind === 'wordIntonation') {
      setWordIntonations((prev) => {
        const next = [...prev];
        next[index] = next[index] === paintBrush.value ? 0 : paintBrush.value;
        return next;
      });
      return;
    }

    if (paintBrush.kind === 'wordPacing') {
      setWordPacings((prev) => {
        const next = [...prev];
        next[index] = next[index] === paintBrush.value ? 0 : paintBrush.value;
        return next;
      });
      return;
    }

    if (paintBrush.kind === 'spaceIntonation') {
      setSpaceIntonations((prev) => {
        const next = [...prev];
        next[index] = next[index] === paintBrush.value ? 0 : paintBrush.value;
        return next;
      });
      return;
    }

    // Default cycle mode
    if (activeTool === 'intonation') {
      setWordIntonations((prev) => {
        const next = [...prev];
        next[index] = (next[index] + 1) % 4;
        return next;
      });
    } else if (activeTool === 'persuasion') {
      setWordPacings((prev) => {
        const next = [...prev];
        next[index] = (next[index] + 1) % 5;
        return next;
      });
    } else if (activeTool === 'connected') {
      setSpaceIntonations((prev) => {
        const next = [...prev];
        const curr = next[index] || 0;
        if (curr === 0) next[index] = 4;
        else if (curr === 4) next[index] = 5;
        else if (curr === 5) next[index] = 6;
        else next[index] = 0;
        return next;
      });
    }
  };

  const handleSpaceClick = (index: number, _e?: React.MouseEvent) => {
    pushUndoSnapshot();

    if (paintBrush.kind === 'eraser') {
      setSpaceIntonations((prev) => {
        const next = [...prev];
        next[index] = 0;
        return next;
      });
      return;
    }

    if (paintBrush.kind === 'spaceIntonation') {
      setSpaceIntonations((prev) => {
        const next = [...prev];
        next[index] = next[index] === paintBrush.value ? 0 : paintBrush.value;
        return next;
      });
      return;
    }

    setSpaceIntonations((prev) => {
      const next = [...prev];
      const current = next[index] || 0;
      if (activeTool === 'connected') {
        if (current === 0) next[index] = 4;
        else if (current === 4) next[index] = 5;
        else if (current === 5) next[index] = 6;
        else next[index] = 0;
      } else if (activeTool === 'intonation') {
        if (current === 0) next[index] = 1;
        else if (current === 1) next[index] = 2;
        else next[index] = 0;
      } else if (activeTool === 'persuasion') {
        next[index] = current === 0 ? 3 : 0;
      } else {
        next[index] = (current + 1) % 4;
      }
      return next;
    });
  };

  const handleClearWordOrSpace = (
    index: number,
    target: 'word' | 'space',
    _e: React.MouseEvent
  ) => {
    pushUndoSnapshot();
    if (target === 'word') {
      setWordIntonations((prev) => {
        const next = [...prev];
        next[index] = 0;
        return next;
      });
      setWordPacings((prev) => {
        const next = [...prev];
        next[index] = 0;
        return next;
      });
    } else {
      setSpaceIntonations((prev) => {
        const next = [...prev];
        next[index] = 0;
        return next;
      });
    }
  };

  const handleApplyConnectedSpeechMarks = () => {
    if (!parsedChunks.length || totalWords === 0) return;
    pushUndoSnapshot();
    const autoSpaces = autoAnnotateConnectedSpeech(inputText, parsedChunks);
    setSpaceIntonations(autoSpaces);
  };

  const handleApplyStressMarks = () => {
    if (!parsedChunks.length || totalWords === 0) return;
    pushUndoSnapshot();
    const autoStress = autoAnnotateStress(inputText, parsedChunks);
    setWordIntonations((prev) => {
      const next = [...prev];
      autoStress.forEach((val, idx) => {
        if (val === 1) next[idx] = 1;
      });
      return next;
    });
  };

  const handleApplyIntonationMarks = () => {
    if (!parsedChunks.length || totalWords === 0) return;
    pushUndoSnapshot();
    const autoInto = autoAnnotateIntonation(inputText, parsedChunks);
    setWordIntonations((prev) => {
      const next = [...prev];
      autoInto.forEach((val, idx) => {
        if (val !== 0) next[idx] = val;
      });
      return next;
    });
  };

  const handleSplitIntoShortChunks = () => {
    if (!inputText.trim()) return;
    const { nextText, nextTalk, nextChunks, nextCount, nextSpaceIntonations } =
      rechunkActiveScriptPreservingMarks(inputText, activeTedTalk, spaceIntonations);
    if (nextText === inputText) return;

    const structuralSnapshot: MarkupSnapshot = {
      wordIntonations: [...wordIntonations],
      wordPacings: [...wordPacings],
      spaceIntonations: [...spaceIntonations],
      spacePacings: [...spacePacings],
      inputText,
      parsedChunks,
      totalWords,
      activeTedTalk,
    };

    if (stage === 'studio') {
      pushUndoSnapshot(structuralSnapshot);
    } else {
      setPreviousInputText(inputText);
      setPreviousSetupSnapshot(structuralSnapshot);
    }

    setInputText(nextText);
    if (nextTalk) setActiveTedTalk(nextTalk);
    setParsedChunks(nextChunks);
    setPrompterChunks(null);
    setTotalWords(nextCount);
    setSpaceIntonations(nextSpaceIntonations);
    setLoopSegmentIndex(null);
  };

  const handleClearActiveModeMarks = () => {
    pushUndoSnapshot();
    if (activeTool === 'intonation') {
      setWordIntonations(new Array(totalWords).fill(0));
      setSpaceIntonations((prev) => prev.map((v) => (v === 1 || v === 2 ? 0 : v)));
    } else if (activeTool === 'connected') {
      setSpaceIntonations((prev) => prev.map((v) => (v >= 4 ? 0 : v)));
    } else {
      setWordPacings(new Array(totalWords).fill(0));
      setSpaceIntonations((prev) => prev.map((v) => (v === 3 ? 0 : v)));
    }
  };

  const handleClearAllMarks = () => {
    setModalConfig({
      isOpen: true,
      title: 'Clear All Formatting',
      message:
        'Remove all highlights, linking arcs, and pauses from this script? Your text stays intact and you can Undo.',
      isAlert: false,
      confirmText: 'Clear Marks',
      confirmStyle: 'destructive',
      onConfirm: () => {
        pushUndoSnapshot();
        setWordIntonations(new Array(totalWords).fill(0));
        setWordPacings(new Array(totalWords).fill(0));
        setSpaceIntonations(new Array(totalWords).fill(0));
        setSpacePacings(new Array(totalWords).fill(0));
        closeModal();
      },
    });
  };

  const handleStartOver = () => {
    setModalConfig({
      isOpen: true,
      title: 'Reset Current Script?',
      message: 'This will clear the text and all markup in this active project. You cannot undo this action.',
      isAlert: false,
      confirmText: 'Reset Script',
      confirmStyle: 'destructive',
      onConfirm: () => {
        setInputText('');
        setPreviousInputText(null);
        setPreviousSetupSnapshot(null);
        setParsedChunks([]);
        setPrompterChunks(null);
        setTotalWords(0);
        setWordIntonations([]);
        setWordPacings([]);
        setSpaceIntonations([]);
        setSpacePacings([]);
        setActiveTedTalk(null);
        setCustomVideoId('');
        setChunkStart(null);
        setTotalVideoDuration(0);
        setLoopSegmentIndex(null);
        setUndoStack([]);
        setRedoStack([]);
        setGeneratedScriptBrief(null);
        setStage('setup');
        closeModal();
      },
    });
  };

  // ── VIDEO SEEK & LOOP HELPERS ───────────────────────────────────────────
  const handleSeekVideo = (chunkIndex: number) => {
    if (!activeTedTalk) return;
    let textChunkCount = 0;
    for (let i = 0; i <= chunkIndex; i++) {
      if (parsedChunks[i]?.type === 'text') textChunkCount++;
    }
    const transcriptIndex = textChunkCount - 1;
    const segment = activeTedTalk.transcript[transcriptIndex];
    if (!segment) return;

    const time = segment.time;
    if (playerRef.current?.seekTo) {
      playerRef.current.seekTo(Math.max(0, time + syncOffset), true);
      playerRef.current.playVideo();
    } else {
      setTedSeekTime(Math.max(0, time + syncOffset));
      setSyncOffset(-time + videoCurrentTime);
    }
  };

  const handleToggleLoopParagraph = (transcriptIndex: number) => {
    setLoopSegmentIndex((prev) => {
      const next = prev === transcriptIndex ? null : transcriptIndex;
      if (next !== null && activeTedTalk?.transcript[next] && playerRef.current?.seekTo) {
        playerRef.current.seekTo(Math.max(0, activeTedTalk.transcript[next].time + syncOffset), true);
        playerRef.current.playVideo();
      }
      return next;
    });
  };

  const handleToggleGlobalLoop = () => {
    if (loopSegmentIndex !== null) {
      setLoopSegmentIndex(null);
      return;
    }
    if (!activeTedTalk?.transcript?.length) return;
    let activeIdx = 0;
    for (let i = 0; i < activeTedTalk.transcript.length; i++) {
      if (videoCurrentTime - syncOffset + manualSyncOffset >= activeTedTalk.transcript[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }
    setLoopSegmentIndex(activeIdx);
  };

  const handlePlayReferenceSegment = () => {
    if (!playerRef.current) return;
    if (loopSegmentIndex !== null && activeTedTalk?.transcript[loopSegmentIndex]) {
      playerRef.current.seekTo(
        Math.max(0, activeTedTalk.transcript[loopSegmentIndex].time + syncOffset),
        true
      );
    }
    playerRef.current.playVideo();
  };

  // ── PROMPTER CONTENT-EDITABLE BLUR HANDLER ──────────────────────────────
  const handlePrompterBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const root = e.currentTarget;
    const newChunks: ParsedChunk[] = [];
    let currentWords: Array<{ index: number; text: string }> = [];

    const pushParagraph = () => {
      if (currentWords.length > 0) {
        newChunks.push({ type: 'text', words: currentWords });
        currentWords = [];
      }
    };

    const walk = (node: Node) => {
      if (node.nodeName === 'DIV' || node.nodeName === 'P') {
        pushParagraph();
        if (
          node.textContent?.trim() === '' ||
          (node.childNodes.length === 1 && node.childNodes[0].nodeName === 'BR')
        ) {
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
          let text = '';
          el.childNodes.forEach((c) => {
            if (c.nodeType === Node.TEXT_NODE) text += c.textContent;
            else if (c.nodeType === Node.ELEMENT_NODE && !(c as HTMLElement).hasAttribute('data-ignore')) {
              text += c.textContent;
            }
          });
          text = text.trim();
          if (text) {
            text.split(/\s+/).forEach((p, i) => currentWords.push({ index: i === 0 ? index : -1, text: p }));
          }
          return;
        }
        if (el.hasAttribute('data-space-span') || el.hasAttribute('data-ignore')) return;
      }
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.trim();
        if (text) {
          text.split(/\s+/).forEach((p) => currentWords.push({ index: -1, text: p }));
        }
        return;
      }
      if (node.childNodes) node.childNodes.forEach(walk);
    };

    root.childNodes.forEach(walk);
    pushParagraph();

    const cleanChunks: ParsedChunk[] = [];
    let lastWasEmpty = true;
    for (const c of newChunks) {
      if (c.type === 'empty_line') {
        if (!lastWasEmpty) {
          cleanChunks.push(c);
          lastWasEmpty = true;
        }
      } else if (c.type === 'text' && c.words && c.words.length > 0) {
        cleanChunks.push(c);
        lastWasEmpty = false;
      }
    }
    if (cleanChunks.length > 0 && cleanChunks[cleanChunks.length - 1].type === 'empty_line') {
      cleanChunks.pop();
    }

    if (cleanChunks.length > 0) {
      setPrompterChunks(cleanChunks);
      setPrompterVersion((v) => v + 1);
    } else {
      setPrompterChunks(null);
    }
  };

  // ── KEYBOARD SHORTCUTS ──────────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable) return;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT') {
        return;
      }

      if (stage === 'studio' && (e.metaKey || e.ctrlKey)) {
        if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
      }

      if (stage === 'studio' && activeTedTalk) {
        if (e.code === 'Space') {
          e.preventDefault();
          if (playerRef.current?.getPlayerState) {
            try {
              const s = playerRef.current.getPlayerState();
              if (s === 1) playerRef.current.pauseVideo();
              else playerRef.current.playVideo();
            } catch {
              // ignore
            }
          }
        } else if (e.code === 'ArrowLeft') {
          e.preventDefault();
          if (playerRef.current?.seekTo) {
            Promise.resolve(playerRef.current.getCurrentTime()).then((t) => {
              playerRef.current?.seekTo(Math.max(0, (t || 0) - 5), true);
            });
          }
        } else if (e.code === 'ArrowRight') {
          e.preventDefault();
          if (playerRef.current?.seekTo) {
            Promise.resolve(playerRef.current.getCurrentTime()).then((t) => {
              playerRef.current?.seekTo((t || 0) + 5, true);
            });
          }
        }
      }

      if (stage === 'prompter') {
        if (e.code === 'Escape') {
          e.preventDefault();
          setIsPlaying(false);
          setStage('studio');
        } else if (e.code === 'Space') {
          e.preventDefault();
          setIsPlaying((prev) => !prev);
        } else if (e.code === 'ArrowUp') {
          e.preventDefault();
          setScrollSpeed((prev) => Math.min(1.0, parseFloat((prev + 0.05).toFixed(2))));
        } else if (e.code === 'ArrowDown') {
          e.preventDefault();
          setScrollSpeed((prev) => Math.max(0.1, parseFloat((prev - 0.05).toFixed(2))));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stage, activeTedTalk, handleUndo, handleRedo]);

  // ── WYSIWYG PDF GENERATION ──────────────────────────────────────────────
  const executePrint = async () => {
    setIsGeneratingPDF(true);
    setPdfProgress({ current: 0, total: 0 });

    const wasDark = document.documentElement.classList.contains('dark');
    if (wasDark) document.documentElement.classList.remove('dark');
    await new Promise((resolve) => setTimeout(resolve, 300));

    try {
      const element = document.getElementById('pdf-content');
      if (!element) return;
      const blocks = Array.from(element.querySelectorAll('.print-block'));

      if (blocks.length === 0) return;

      const marginIn = 0.75;
      const pageWIn = 8.5;
      const pageHIn = 11;
      const contentWIn = pageWIn - 2 * marginIn;
      const scale = 2;

      const { jsPDF } = (window as any).jspdf;
      const pdf = new jsPDF({ unit: 'in', format: 'letter', orientation: 'portrait' });
      const html2canvasFn = (window as any).html2canvas;

      let cursorY = marginIn;
      let firstPage = true;
      let currentBlockIndex = 0;
      setPdfProgress({ current: 0, total: blocks.length });

      for (const block of blocks) {
        currentBlockIndex++;
        setPdfProgress({ current: currentBlockIndex, total: blocks.length });
        setModalConfig((prev) => ({
          ...prev,
          confirmText: `Generating (${currentBlockIndex}/${blocks.length})...`,
          message: `Saving a full script to PDF can take a moment.\n\nProcessing segment ${currentBlockIndex} of ${blocks.length}... Please leave this tab open.`,
        }));
        await new Promise((resolve) => setTimeout(resolve, 10));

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

        const canvas = await html2canvasFn(block, {
          scale,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          onclone: (clonedDoc: Document) => {
            clonedDoc.documentElement.classList.remove('dark');
          },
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
        onConfirm: closeModal,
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
      message:
        'Saving a full video script with multiple pages to PDF can take a moment. Please leave this tab open while it generates.',
      isAlert: false,
      confirmText: 'Generate PDF',
      confirmStyle: 'primary',
      onConfirm: () => {
        setModalConfig((prev) => ({
          ...prev,
          confirmText: 'Generating... Please wait.',
          onConfirm: null,
        }));
        setTimeout(() => executePrint(), 100);
      },
    });
  };

  // ── DERIVED METRICS & STICKY VIDEO MEASUREMENTS ─────────────────────────
  const topNavRef = useRef<HTMLElement | null>(null);
  const studioToolbarRef = useRef<HTMLDivElement | null>(null);
  const [topNavHeight, setTopNavHeight] = useState<number>(60);
  const [videoStickyTop, setVideoStickyTop] = useState<number>(180);

  useEffect(() => {
    const measureStickyOffsets = () => {
      const navH = topNavRef.current?.offsetHeight || 60;
      const barH = stage === 'studio' ? studioToolbarRef.current?.offsetHeight || 0 : 0;
      setTopNavHeight(navH);
      setVideoStickyTop(navH + barH + 16);
    };

    measureStickyOffsets();
    window.addEventListener('resize', measureStickyOffsets);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measureStickyOffsets);
      if (topNavRef.current) observer.observe(topNavRef.current);
      if (studioToolbarRef.current) observer.observe(studioToolbarRef.current);
    }

    return () => {
      window.removeEventListener('resize', measureStickyOffsets);
      observer?.disconnect();
    };
  }, [stage, isControlsVisible, isLegendVisible, activeTool]);

  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const metrics = computeScriptMetrics(inputText);
  const showDockedSplit = Boolean(activeTedTalk && dockMode === 'docked');

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav
        headerRef={topNavRef}
        stage={stage}
        onNavigateStage={handleNavigateStage}
        hasScript={Boolean(inputText.trim())}
        activeTitle={activeProject?.title || 'Untitled Script'}
        onRenameTitle={(t) => handleRenameProject(activeProjectId, t)}
        libraryCount={projects.length}
        onOpenLibrary={() => setIsLibraryOpen(true)}
        onNewScript={handleCreateNewProject}
        wordCount={stage === 'studio' ? totalWords : metrics.wordCount}
        formattedDuration={metrics.formattedDuration}
        saveToast={saveToast}
        isDarkMode={isDarkMode}
        onToggleTheme={() => setIsDarkMode((d) => !d)}
        onExportBackup={() => handleExportProjectById(activeProjectId)}
        onImportBackup={handleImportBackup}
        onPrintPdf={handlePrint}
        isGeneratingPDF={isGeneratingPDF}
        pdfProgress={pdfProgress}
      />

      <LibraryDrawer
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={(id) => {
          const proj = projects.find((p) => p.id === id);
          if (proj) applyProjectToState(proj);
        }}
        onNewProject={handleCreateNewProject}
        onDuplicateProject={handleDuplicateProject}
        onDeleteProject={handleDeleteProject}
        onExportProject={handleExportProjectById}
        onImportBackup={handleImportBackup}
        onRenameProject={handleRenameProject}
      />

      <Modals
        modalConfig={modalConfig}
        closeModal={closeModal}
        manualTranscriptConfig={manualTranscriptConfig}
        setManualTranscriptConfig={setManualTranscriptConfig}
        onManualTranscriptSubmit={handleManualTranscriptSubmit}
        isAnalyzing={isAnalyzing}
        analysisProgress={analysisProgress}
      />

      {stage === 'setup' && (
        <main className="flex-1">
          <SetupView
            inputText={inputText}
            onChangeInputText={(val) => setInputText(val)}
            previousInputText={previousInputText}
            onUndoInputAiEdit={() => {
              if (previousInputText !== null) {
                setInputText(previousInputText);
                if (previousSetupSnapshot) {
                  if (previousSetupSnapshot.parsedChunks) {
                    setParsedChunks(previousSetupSnapshot.parsedChunks);
                  }
                  if (typeof previousSetupSnapshot.totalWords === 'number') {
                    setTotalWords(previousSetupSnapshot.totalWords);
                  }
                  setSpaceIntonations(previousSetupSnapshot.spaceIntonations);
                  if ('activeTedTalk' in previousSetupSnapshot) {
                    setActiveTedTalk(previousSetupSnapshot.activeTedTalk ?? null);
                  }
                  setPrompterChunks(null);
                  setLoopSegmentIndex(null);
                }
                setPreviousInputText(null);
                setPreviousSetupSnapshot(null);
              }
            }}
            customVideoId={customVideoId}
            onChangeCustomVideoId={setCustomVideoId}
            onLoadVideo={() => handleCustomVideoSubmit()}
            onOpenManualTranscript={() =>
              setManualTranscriptConfig({
                isOpen: true,
                videoId: customVideoId.trim(),
                text: '',
              })
            }
            activeTedTalk={activeTedTalk}
            onDetachVideo={() => {
              setActiveTedTalk(null);
              setCustomVideoId('');
              setLoopSegmentIndex(null);
            }}
            analysisMode={analysisMode}
            onChangeAnalysisMode={setAnalysisMode}
            isAnalyzing={isAnalyzing}
            audioDevices={audioDevices}
            selectedAudioDevice={selectedAudioDevice}
            onSelectAudioDevice={setSelectedAudioDevice}
            onLoadAudioDevices={loadAudioDevices}
            onRefreshMicDevices={requestMicPermissionAndLoadDevices}
            isDictating={isDictating}
            isTranscribingAudio={isTranscribingAudio}
            interimTranscript={interimTranscript}
            audioVolumeLevel={audioVolumeLevel}
            onToggleDictation={toggleDictation}
            isCheckingScript={isCheckingScript}
            onCheckScript={handleCheckScript}
            isFormattingScript={isFormattingScript}
            onFormatScript={handleFormatScript}
            generatingScriptMode={generatingScriptMode}
            onGeneratePracticeScript={handleGeneratePracticeScript}
            generatedScriptBrief={generatedScriptBrief}
            onDismissScriptBrief={() => setGeneratedScriptBrief(null)}
            pendingCorrections={pendingCorrections}
            showCorrectionsBanner={showCorrectionsBanner}
            onCloseCorrectionsBanner={() => setShowCorrectionsBanner(false)}
            onAcceptCorrection={handleAcceptCorrection}
            onIgnoreCorrection={handleIgnoreCorrection}
            onAcceptAllCorrections={handleAcceptAllCorrections}
            onDismissAllCorrections={() => setPendingCorrections([])}
            onClearWorkspace={handleStartOver}
            onStartStudio={() => handleStartPractice()}
            providerHealth={providerHealth}
            providerPrefs={providerPrefs}
            onChangeProviderPref={handleChangeProviderPref}
            polishModelUsed={polishModelUsed}
            onSplitIntoShortChunks={handleSplitIntoShortChunks}
          />
        </main>
      )}

      {stage === 'studio' && (
        <main className="flex-1 flex flex-col">
          <StudioToolbar
            toolbarRef={studioToolbarRef}
            topOffsetPx={topNavHeight}
            activeTool={activeTool}
            onChangeTool={handleChangeTool}
            paintBrush={paintBrush}
            onChangePaintBrush={setPaintBrush}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onApplyStressMarks={handleApplyStressMarks}
            onApplyIntonationMarks={handleApplyIntonationMarks}
            onApplyConnectedSpeechMarks={handleApplyConnectedSpeechMarks}
            onClearActiveModeMarks={handleClearActiveModeMarks}
            onClearAllMarks={handleClearAllMarks}
            onStartOver={handleStartOver}
            isLegendVisible={isLegendVisible}
            onToggleLegend={() => setIsLegendVisible((v) => !v)}
            isControlsVisible={isControlsVisible}
            onToggleControls={() => setIsControlsVisible((v) => !v)}
            canvasFontScale={canvasFontScale}
            onChangeCanvasFontScale={setCanvasFontScale}
            onSplitIntoShortChunks={handleSplitIntoShortChunks}
            isDarkMode={isDarkMode}
          />

          <div className="max-w-[1760px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 py-5 xl:py-8 space-y-5 xl:space-y-7 flex-1">
            {/* Multi-Take Recorder & Delivery Check */}
            <PracticeRecorderBar
              isRecording={isRecording}
              telemetryBridge={telemetryBridge}
              takes={takes}
              activeTakeId={activeTakeId}
              onSelectTake={setActiveTakeId}
              onToggleRecording={toggleRecording}
              onDeleteTake={handleDeleteTake}
              onAnalyzeTake={handleAnalyzeTake}
              analyzingTakeId={analyzingTakeId}
              hasReferenceVideo={Boolean(activeTedTalk)}
              onPlayReferenceSegment={handlePlayReferenceSegment}
              deliveryProvider={providerPrefs.delivery}
              onChangeDeliveryProvider={(val) => handleChangeProviderPref('delivery', val)}
              providerHealth={providerHealth}
            />

            <div
              className={
                showDockedSplit
                  ? 'flex flex-col lg:grid lg:grid-cols-12 gap-6 xl:gap-10 2xl:gap-12 lg:items-start'
                  : 'space-y-6'
              }
            >
              {activeTedTalk && dockMode === 'docked' && (
                <div
                  className="w-full lg:col-span-4 sticky self-start z-20"
                  style={{ top: `${videoStickyTop}px` }}
                >
                  <VideoShadowDock
                    activeTedTalk={activeTedTalk}
                    dockMode={dockMode}
                    onChangeDockMode={setDockMode}
                    pipSize={pipSize}
                    onChangePipSize={setPipSize}
                    playerRef={playerRef}
                    ytPlayerRef={ytPlayerRef}
                    tedVideoRef={tedVideoRef}
                    videoCurrentTime={videoCurrentTime}
                    onUpdateVideoCurrentTime={setVideoCurrentTime}
                    tedSeekTime={tedSeekTime}
                    manualSyncOffset={manualSyncOffset}
                    onChangeManualSyncOffset={setManualSyncOffset}
                    playbackRate={playbackRate}
                    onChangePlaybackRate={handleChangePlaybackRate}
                    loopSegmentIndex={loopSegmentIndex}
                    onToggleLoopSegment={handleToggleGlobalLoop}
                    isTeleprompterMode={isTeleprompterMode}
                    isAnalyzing={isAnalyzing}
                    analysisMode={analysisMode}
                    chunkStart={chunkStart}
                    totalVideoDuration={totalVideoDuration}
                    onLoadNextChunk={(s) => handleCustomVideoSubmit(s)}
                    onMissingAudioError={() =>
                      setModalConfig({
                        isOpen: true,
                        title: 'Audio File Missing',
                        message:
                          'The cached audio file has expired (server restarted). Re-run Deep AI Mode from Setup to restore it.',
                        isAlert: true,
                        confirmText: 'Okay',
                        confirmStyle: 'primary',
                        onConfirm: closeModal,
                      })
                    }
                    onDetachVideo={() => {
                      setActiveTedTalk(null);
                      setLoopSegmentIndex(null);
                    }}
                  />
                </div>
              )}

              <div className={showDockedSplit ? 'lg:col-span-8' : 'w-full xl:max-w-[1400px] xl:mx-auto'}>
                <ProsodyCanvas
                  parsedChunks={parsedChunks}
                  totalWords={totalWords}
                  wordIntonations={wordIntonations}
                  wordPacings={wordPacings}
                  spaceIntonations={spaceIntonations}
                  activeTedTalk={activeTedTalk}
                  videoCurrentTime={videoCurrentTime}
                  syncOffset={syncOffset}
                  manualSyncOffset={manualSyncOffset}
                  loopSegmentIndex={loopSegmentIndex}
                  isDarkMode={isDarkMode}
                  isGeneratingPDF={isGeneratingPDF}
                  canvasFontScale={canvasFontScale}
                  onWordClick={handleWordClick}
                  onSpaceClick={handleSpaceClick}
                  onClearWordOrSpace={handleClearWordOrSpace}
                  onSeekVideo={handleSeekVideo}
                  onToggleLoopParagraph={handleToggleLoopParagraph}
                />
              </div>
            </div>

            {activeTedTalk && dockMode !== 'docked' && (
              <VideoShadowDock
                activeTedTalk={activeTedTalk}
                dockMode={dockMode}
                onChangeDockMode={setDockMode}
                pipSize={pipSize}
                onChangePipSize={setPipSize}
                playerRef={playerRef}
                ytPlayerRef={ytPlayerRef}
                tedVideoRef={tedVideoRef}
                videoCurrentTime={videoCurrentTime}
                onUpdateVideoCurrentTime={setVideoCurrentTime}
                tedSeekTime={tedSeekTime}
                manualSyncOffset={manualSyncOffset}
                onChangeManualSyncOffset={setManualSyncOffset}
                playbackRate={playbackRate}
                onChangePlaybackRate={handleChangePlaybackRate}
                loopSegmentIndex={loopSegmentIndex}
                onToggleLoopSegment={handleToggleGlobalLoop}
                isTeleprompterMode={isTeleprompterMode}
                isAnalyzing={isAnalyzing}
                analysisMode={analysisMode}
                chunkStart={chunkStart}
                totalVideoDuration={totalVideoDuration}
                onLoadNextChunk={(s) => handleCustomVideoSubmit(s)}
                onMissingAudioError={() =>
                  setModalConfig({
                    isOpen: true,
                    title: 'Audio File Missing',
                    message:
                      'The cached audio file has expired (server restarted). Re-run Deep AI Mode from Setup to restore it.',
                    isAlert: true,
                    confirmText: 'Okay',
                    confirmStyle: 'primary',
                    onConfirm: closeModal,
                  })
                }
                onDetachVideo={() => {
                  setActiveTedTalk(null);
                  setLoopSegmentIndex(null);
                }}
              />
            )}
          </div>
        </main>
      )}

      <TeleprompterModal
        isOpen={isTeleprompterMode}
        onExit={() => {
          setStage('studio');
          setIsPlaying(false);
          elapsedTimeRef.current = 0;
          if (timerDomRef.current) timerDomRef.current.innerText = formatTime(0);
          if (isRecording && practiceRecorderRef.current && practiceRecorderRef.current.state !== 'inactive') {
            practiceRecorderRef.current.stop();
            setIsRecording(false);
          }
        }}
        prompterVersion={prompterVersion}
        chunksToRender={prompterChunks || parsedChunks}
        totalWords={totalWords}
        wordIntonations={wordIntonations}
        wordPacings={wordPacings}
        spaceIntonations={spaceIntonations}
        isDarkMode={isDarkMode}
        isPlaying={isPlaying}
        onTogglePlaying={() => setIsPlaying((p) => !p)}
        onResetScroll={() => {
          if (teleprompterRef.current) teleprompterRef.current.scrollTop = 0;
          setIsPlaying(false);
          elapsedTimeRef.current = 0;
          if (timerDomRef.current) timerDomRef.current.innerText = formatTime(0);
          if (isRecording && practiceRecorderRef.current && practiceRecorderRef.current.state !== 'inactive') {
            practiceRecorderRef.current.stop();
            setIsRecording(false);
          }
        }}
        scrollSpeed={scrollSpeed}
        onChangeScrollSpeed={setScrollSpeed}
        teleprompterRef={teleprompterRef}
        timerDomRef={timerDomRef}
        elapsedSeconds={elapsedTimeRef.current}
        formatTime={formatTime}
        onPrompterBlur={handlePrompterBlur}
        isRecording={isRecording}
        telemetryBridge={telemetryBridge}
        takes={takes}
        activeTakeId={activeTakeId}
        onSelectTake={setActiveTakeId}
        onToggleRecording={toggleRecording}
        onDeleteTake={handleDeleteTake}
        onAnalyzeTake={handleAnalyzeTake}
        analyzingTakeId={analyzingTakeId}
        deliveryProvider={providerPrefs.delivery}
        onChangeDeliveryProvider={(val) => handleChangeProviderPref('delivery', val)}
        providerHealth={providerHealth}
      />
    </div>
  );
}
