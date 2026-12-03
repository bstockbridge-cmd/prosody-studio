import React from 'react';
import { motion } from 'motion/react';
import YouTube from 'react-youtube';
import {
  Maximize2,
  Minimize2,
  PanelLeft,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  X,
} from 'lucide-react';
import type { ActiveVideoData, AnalysisMode, PipSize, VideoDockMode, VideoPlayerHandle } from '../types/prosody';
import { formatSeconds } from '../utils/prosodyEngine';

interface VideoShadowDockProps {
  activeTedTalk: ActiveVideoData;
  dockMode: VideoDockMode;
  onChangeDockMode: (mode: VideoDockMode) => void;
  pipSize: PipSize;
  onChangePipSize: (size: PipSize) => void;
  playerRef: React.MutableRefObject<VideoPlayerHandle | null>;
  ytPlayerRef: React.MutableRefObject<any>;
  tedVideoRef: React.MutableRefObject<HTMLVideoElement | null>;
  videoCurrentTime: number;
  onUpdateVideoCurrentTime: (t: number) => void;
  tedSeekTime: number;
  manualSyncOffset: number;
  onChangeManualSyncOffset: (val: number) => void;
  playbackRate: number;
  onChangePlaybackRate: (rate: number) => void;
  loopSegmentIndex: number | null;
  onToggleLoopSegment: () => void;
  isTeleprompterMode: boolean;
  isAnalyzing: boolean;
  analysisMode: AnalysisMode;
  chunkStart: number | null;
  totalVideoDuration: number;
  onLoadNextChunk: (nextStart: number) => void;
  onMissingAudioError: () => void;
  onDetachVideo: () => void;
}

const SPEED_OPTIONS = [0.75, 0.85, 1, 1.15, 1.25];

export const VideoShadowDock: React.FC<VideoShadowDockProps> = ({
  activeTedTalk,
  dockMode,
  onChangeDockMode,
  pipSize,
  onChangePipSize,
  playerRef,
  ytPlayerRef,
  tedVideoRef,
  videoCurrentTime,
  onUpdateVideoCurrentTime,
  tedSeekTime,
  manualSyncOffset,
  onChangeManualSyncOffset,
  playbackRate,
  onChangePlaybackRate,
  loopSegmentIndex,
  onToggleLoopSegment,
  isTeleprompterMode,
  isAnalyzing,
  analysisMode,
  chunkStart,
  totalVideoDuration,
  onLoadNextChunk,
  onMissingAudioError,
  onDetachVideo,
}) => {
  const isYoutube = Boolean(activeTedTalk.videoId && activeTedTalk.videoId.length === 11);
  const isTed = Boolean(activeTedTalk.videoId && activeTedTalk.videoId.includes('ted.com'));

  const handlePlayPause = () => {
    const p = playerRef.current;
    if (!p) return;
    try {
      const state = p.getPlayerState();
      if (state === 1) p.pauseVideo();
      else p.playVideo();
    } catch {
      // ignore
    }
  };

  const handleSkip = (deltaSec: number) => {
    const p = playerRef.current;
    if (!p) return;
    try {
      Promise.resolve(p.getCurrentTime()).then((t) => {
        p.seekTo(Math.max(0, (t || 0) + deltaSec), true);
      });
    } catch {
      // ignore
    }
  };

  const renderPlayerSurface = () => {
    if (!activeTedTalk.videoId) return null;
    return (
      <div className="w-full aspect-video relative bg-black overflow-hidden">
        {isYoutube ? (
          <YouTube
            key={activeTedTalk.videoId}
            videoId={activeTedTalk.videoId}
            opts={{
              width: '100%',
              height: '100%',
              playerVars: {
                autoplay: 0,
                mute: activeTedTalk.audioUrl ? 1 : 0,
                controls: activeTedTalk.audioUrl ? 0 : 1,
                disablekb: activeTedTalk.audioUrl ? 1 : 0,
              },
            }}
            onReady={(event) => {
              ytPlayerRef.current = event.target;
              if (!activeTedTalk.audioUrl) {
                playerRef.current = event.target;
                if (typeof event.target.unMute === 'function') event.target.unMute();
                if (typeof event.target.setVolume === 'function') event.target.setVolume(100);
                if (typeof event.target.setPlaybackRate === 'function') {
                  event.target.setPlaybackRate(playbackRate);
                }
              } else {
                if (typeof event.target.mute === 'function') event.target.mute();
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
              if (el) {
                el.playbackRate = playbackRate;
                if (!activeTedTalk.audioUrl) {
                  playerRef.current = {
                    getCurrentTime: () => el.currentTime,
                    seekTo: (time) => { el.currentTime = time; },
                    playVideo: () => el.play().catch(() => {}),
                    pauseVideo: () => el.pause(),
                    getPlayerState: () => (el.paused ? 2 : 1),
                    setPlaybackRate: (rate) => { el.playbackRate = rate; },
                  };
                }
              }
            }}
            src={activeTedTalk.videoUrl}
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-contain"
          />
        ) : isTed ? (
          activeTedTalk.audioUrl ? (
            <div className="absolute inset-0 w-full h-full bg-[#0e0e10] flex items-center justify-center p-4 text-center">
              <span className="text-gray-400 text-xs font-semibold">
                Video player sidelined to prevent overlapping audio.
              </span>
            </div>
          ) : (
            <iframe
              key={tedSeekTime}
              src={`${activeTedTalk.videoId.replace('www.ted.com', 'embed.ted.com')}${
                tedSeekTime > 0 ? `?start_time=${tedSeekTime}` : ''
              }`}
              className="absolute inset-0 w-full h-full border-0"
              allowFullScreen
            />
          )
        ) : null}
      </div>
    );
  };

  const renderAudioSyncBar = () => {
    if (!activeTedTalk.audioUrl) return null;
    return (
      <div className="bg-[#141418] p-3 border-t border-white/10 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
            Analyzed Audio <span className="text-blue-400 font-mono">({videoCurrentTime.toFixed(1)}s)</span>
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-gray-500 font-bold uppercase">Sync</span>
            <input
              type="range"
              min="-2"
              max="2"
              step="0.1"
              value={manualSyncOffset}
              onChange={(e) => onChangeManualSyncOffset(parseFloat(e.target.value))}
              className="w-16 h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <span className="text-[10px] text-gray-300 font-mono w-8 text-right">
              {manualSyncOffset > 0 ? '+' : ''}
              {manualSyncOffset.toFixed(1)}s
            </span>
          </div>
        </div>

        <audio
          src={activeTedTalk.audioUrl}
          controls
          className="w-full h-8"
          onError={onMissingAudioError}
          onTimeUpdate={(e) => {
            if (isTeleprompterMode) return;
            const current = e.currentTarget.currentTime;
            onUpdateVideoCurrentTime(current);
            if (isTed && tedVideoRef.current && Math.abs(tedVideoRef.current.currentTime - current) > 0.5) {
              tedVideoRef.current.currentTime = current;
            }
          }}
          onSeeked={(e) => {
            const t = e.currentTarget.currentTime;
            if (isYoutube && ytPlayerRef.current?.seekTo) ytPlayerRef.current.seekTo(t);
            if (!isYoutube && tedVideoRef.current) tedVideoRef.current.currentTime = t;
          }}
          onPlay={() => {
            if (isYoutube && ytPlayerRef.current?.playVideo) ytPlayerRef.current.playVideo();
            if (!isYoutube && tedVideoRef.current) tedVideoRef.current.play().catch(() => {});
          }}
          onPause={() => {
            if (isYoutube && ytPlayerRef.current?.pauseVideo) ytPlayerRef.current.pauseVideo();
            if (!isYoutube && tedVideoRef.current) tedVideoRef.current.pause();
          }}
          ref={(el) => {
            if (el) {
              el.playbackRate = playbackRate;
              playerRef.current = {
                getCurrentTime: () => el.currentTime,
                seekTo: (time) => {
                  el.currentTime = time;
                  if (isTed && tedVideoRef.current) tedVideoRef.current.currentTime = time;
                },
                playVideo: () => {
                  el.play().catch(() => {});
                  if (isTed && tedVideoRef.current) tedVideoRef.current.play().catch(() => {});
                },
                pauseVideo: () => {
                  el.pause();
                  if (isTed && tedVideoRef.current) tedVideoRef.current.pause();
                },
                getPlayerState: () => (el.paused ? 2 : 1),
                setPlaybackRate: (rate) => {
                  el.playbackRate = rate;
                  if (tedVideoRef.current) tedVideoRef.current.playbackRate = rate;
                },
              };
            }
          }}
        />
      </div>
    );
  };

  const renderTransport = () => (
    <div className="p-2.5 xl:p-3.5 bg-gray-50 dark:bg-[#18181f] border-t border-gray-200 dark:border-white/10 space-y-2 xl:space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleSkip(-5)}
            title="Back 5s (←)"
            className="p-1.5 rounded-lg bg-white dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-white/10 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handlePlayPause}
            title="Play / Pause (Space)"
            className="px-2.5 py-1.5 rounded-lg bg-[#ffb800] hover:bg-[#e6a600] text-gray-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <Pause className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => handleSkip(5)}
            title="Forward 5s (→)"
            className="p-1.5 rounded-lg bg-white dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-white/10 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleLoopSegment}
          title={
            loopSegmentIndex !== null
              ? `Looping paragraph #${loopSegmentIndex + 1} — click to disable`
              : 'Loop the active paragraph repeatedly for shadowing'
          }
          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors cursor-pointer ${
            loopSegmentIndex !== null
              ? 'bg-amber-500/20 text-amber-700 dark:text-[#ffb800] border-amber-500/50'
              : 'bg-white dark:bg-white/5 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Repeat className="w-3 h-3" />
          {loopSegmentIndex !== null ? `Loop #${loopSegmentIndex + 1}` : 'Loop'}
        </button>
      </div>

      {/* Speed Selector */}
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
          Speed
        </span>
        <div className="flex items-center gap-1">
          {SPEED_OPTIONS.map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => onChangePlaybackRate(rate)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                playbackRate === rate
                  ? 'bg-gray-900 text-white dark:bg-[#ffb800] dark:text-gray-950'
                  : 'bg-white dark:bg-white/5 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white border border-gray-200 dark:border-white/10'
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>

      {analysisMode === 'deep' && chunkStart !== null && totalVideoDuration > chunkStart + 180 && (
        <button
          type="button"
          onClick={() => onLoadNextChunk((chunkStart ?? 0) + 180)}
          disabled={isAnalyzing}
          className="w-full py-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
        >
          Analyze Next Part ({formatSeconds((chunkStart ?? 0) + 180)} –{' '}
          {formatSeconds(Math.min((chunkStart ?? 0) + 360, totalVideoDuration))})
        </button>
      )}
    </div>
  );

  if (dockMode === 'minimized') {
    return (
      <div className="no-print fixed bottom-5 right-5 z-40 flex items-center gap-2 bg-white dark:bg-[#18181f] border border-gray-200 dark:border-white/15 rounded-full px-3.5 py-2 shadow-2xl">
        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
        <span className="text-xs font-bold text-gray-800 dark:text-gray-100 max-w-[140px] truncate">
          {activeTedTalk.title || 'Reference Video'}
        </span>
        <button
          type="button"
          onClick={() => onChangeDockMode('docked')}
          title="Dock alongside script"
          className="p-1 rounded-full hover:bg-gray-100 dark:hover:bg-white/10 text-gray-600 dark:text-gray-300 cursor-pointer"
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onChangeDockMode('floating')}
          title="Open Floating PiP"
          className="p-1 rounded-full hover:bg-gray-100 dark:hover:bg-white/10 text-gray-600 dark:text-gray-300 cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const headerBar = (isFloating: boolean) => (
    <div
      className={`px-3 py-2 bg-gray-100 dark:bg-[#1a1a22] border-b border-gray-200 dark:border-white/10 flex items-center justify-between gap-2 ${
        isFloating ? 'cursor-move' : ''
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
        <span className="text-[11px] font-bold text-gray-800 dark:text-gray-100 truncate">
          {activeTedTalk.title || 'Reference Video'}
        </span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {isFloating && (
          <div className="flex items-center gap-0.5 mr-1 bg-white dark:bg-white/5 rounded-md p-0.5 border border-gray-200 dark:border-white/10">
            {(['sm', 'md', 'lg'] as PipSize[]).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onChangePipSize(sz)}
                className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase cursor-pointer ${
                  pipSize === sz
                    ? 'bg-amber-500 text-gray-950'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => onChangeDockMode(isFloating ? 'docked' : 'floating')}
          title={isFloating ? 'Dock alongside script' : 'Pop out as draggable PiP'}
          className="p-1 rounded-md text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-200/70 dark:hover:bg-white/10 cursor-pointer"
        >
          {isFloating ? <PanelLeft className="w-3.5 h-3.5" /> : <PictureInPicture2 className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => onChangeDockMode('minimized')}
          title="Minimize video dock"
          className="p-1 rounded-md text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-200/70 dark:hover:bg-white/10 cursor-pointer"
        >
          <Minimize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onDetachVideo}
          title="Detach video from this script"
          className="p-1 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  if (dockMode === 'floating') {
    const widthClass =
      pipSize === 'sm' ? 'w-[270px]' : pipSize === 'md' ? 'w-[340px]' : 'w-[430px]';

    return (
      <motion.div
        key={`float-${activeTedTalk.id}`}
        drag
        dragMomentum={false}
        className={`no-print fixed bottom-6 right-6 ${widthClass} max-w-[92vw] rounded-2xl overflow-hidden shadow-2xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#141418] z-40`}
      >
        {headerBar(true)}
        {renderPlayerSurface()}
        {renderAudioSyncBar()}
        {renderTransport()}
      </motion.div>
    );
  }

  return (
    <div className="no-print bg-white dark:bg-[#141418] rounded-2xl overflow-hidden shadow-lg border border-gray-200 dark:border-white/10 sticky top-36 xl:top-44">
      {headerBar(false)}
      {renderPlayerSurface()}
      {renderAudioSyncBar()}
      {renderTransport()}
    </div>
  );
};
