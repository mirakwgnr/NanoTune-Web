import React, { useState } from 'react';
import { RepeatMode, Track } from '../types';
import { formatMs, hexToRgb } from '../utils/textAndFormat';
import { VectorIcon } from './Icons';
import { NtSlider } from './NtSlider';

interface PlayerBarProps {
  track: Track | null;
  fallbackCover: string;
  accentColor: string;
  isPlaying: boolean;
  posMs: number;
  durationMs: number;
  shuffleEnabled: boolean;
  repeatMode: RepeatMode;
  fxOpen: boolean;
  volume: number;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSeekMs: (ms: number) => void;
  onToggleFx: () => void;
  onOpenLyrics: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  track,
  fallbackCover,
  accentColor,
  isPlaying,
  posMs,
  durationMs,
  shuffleEnabled,
  repeatMode,
  fxOpen,
  volume,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleShuffle,
  onCycleRepeat,
  onSeekMs,
  onToggleFx,
  onOpenLyrics,
  onVolumeChange,
  onToggleMute,
}) => {
  const [draggingPos, setDraggingPos] = useState<number | null>(null);
  const [ar, ag, ab] = hexToRgb(accentColor);

  const displayPos = draggingPos !== null ? draggingPos : posMs;
  const maxDur = Math.max(1, durationMs);
  const repeatTip =
    repeatMode === 'album' ? 'Repeat: Album' : repeatMode === 'one' ? 'Repeat: Track' : 'Repeat: Off';

  return (
    <div className="player-bar">
      <div className="pb-left">
        <div
          className="pb-cover"
          style={{ borderColor: `rgba(${ar}, ${ag}, ${ab}, 0.62)` }}
          onClick={onOpenLyrics}
          title="Open Now Playing & Lyrics"
        >
          <img src={track?.coverUrl || fallbackCover} alt={track?.displayTitle || 'Cover'} />
        </div>
        <div className="pb-info">
          <div className="pb-title" title={track?.displayTitle || 'No Track Selected'}>
            {track?.displayTitle || 'No Track Selected'}
          </div>
          <div className="pb-meta" title={track ? `${track.artist} • ${track.album}` : 'NanoTune'}>
            {track ? `${track.artist} • ${track.album}` : 'NanoTune'}
          </div>
        </div>
      </div>

      <div className="pb-center">
        <div className="pb-controls">
          <button
            type="button"
            className="icon-btn"
            title="Shuffle"
            onClick={onToggleShuffle}
          >
            <VectorIcon name="shuffle" color={shuffleEnabled ? accentColor : '#B4C2C0'} size={18} />
          </button>

          <button type="button" className="icon-btn" title="Previous" onClick={onPrev}>
            <VectorIcon name="prev" color="#D8E4E2" size={20} />
          </button>

          <button
            type="button"
            className="play-circle-btn"
            title="Play / Pause (Space)"
            onClick={onTogglePlay}
          >
            <VectorIcon name={isPlaying ? 'pause' : 'play'} color="#07120B" size={19} />
          </button>

          <button type="button" className="icon-btn" title="Next" onClick={onNext}>
            <VectorIcon name="next" color="#D8E4E2" size={20} />
          </button>

          <button
            type="button"
            className="icon-btn"
            title={repeatTip}
            onClick={onCycleRepeat}
          >
            <VectorIcon
              name={repeatMode === 'one' ? 'repeat_one' : 'repeat'}
              color={repeatMode === 'off' ? '#6D7E7C' : accentColor}
              size={18}
            />
          </button>
        </div>

        <div className="pb-seek-row">
          <span className="pb-time">{formatMs(displayPos)}</span>
          <NtSlider
            className="seek-slider"
            min={0}
            max={maxDur}
            value={Math.min(maxDur, displayPos)}
            disabled={!track}
            onChange={(v) => {
              setDraggingPos(v);
              onSeekMs(v);
            }}
            onDragEnd={() => setDraggingPos(null)}
          />
          <span className="pb-time pb-time-tot">{formatMs(durationMs)}</span>
        </div>
      </div>

      <div className="pb-right">
        <button
          type="button"
          className={`pill-btn ${fxOpen ? 'is-checked' : ''}`}
          onClick={onToggleFx}
        >
          <VectorIcon name="fx" color={fxOpen ? accentColor : '#EAF2F0'} size={15} />
          <span>FX</span>
        </button>

        <button type="button" className="pill-btn" onClick={onOpenLyrics}>
          <VectorIcon name="lyrics" color="#EAF2F0" size={15} />
          <span>Lyrics</span>
        </button>

        <button type="button" className="icon-btn" title="Mute / Unmute" onClick={onToggleMute}>
          <VectorIcon name={volume === 0 ? 'mute' : 'volume'} color="#B4C2C0" size={17} />
        </button>

        <NtSlider
          className="vol-slider"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          defaultValue={85}
          wheelStep={5}
          title="Volume (Scroll wheel to adjust • Double-click to reset)"
          onChange={(v) => onVolumeChange(v / 100)}
        />
      </div>
    </div>
  );
};
