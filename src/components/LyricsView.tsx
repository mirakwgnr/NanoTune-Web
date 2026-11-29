import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Track } from '../types';
import { formatBytes, formatMs, hexToRgb } from '../utils/textAndFormat';
import { formatLrcStamp, hasElrcWordTags, parseLrcText } from '../utils/lyricsParser';
import { VectorIcon } from './Icons';

interface LyricsViewProps {
  track: Track | null;
  fallbackCover: string;
  accentColor: string;
  lyricFontSize: number;
  isPlaying: boolean;
  fxSpeed: number;
  getPlaybackPosMs: () => number;
  posMsSnapshot: number;
  onSeekMs: (ms: number) => void;
  onSaveLyrics: (trackId: string, newText: string, downloadFile: boolean) => void;
}

export const LyricsView: React.FC<LyricsViewProps> = ({
  track,
  fallbackCover,
  accentColor,
  lyricFontSize,
  isPlaying,
  fxSpeed,
  getPlaybackPosMs,
  posMsSnapshot,
  onSeekMs,
  onSaveLyrics,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [smoothPosMs, setSmoothPosMs] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLDivElement | null>>([]);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const manualBrowseUntilRef = useRef<number>(0);

  useEffect(() => {
    setEditing(false);
    setDraftText(track?.rawLyrics || '');
  }, [track?.id]);

  useEffect(() => {
    if (!editing && track) {
      setDraftText(track.rawLyrics || '');
    }
  }, [track?.rawLyrics, editing, track]);

  const parsed = useMemo(() => {
    return parseLrcText(track?.rawLyrics || '');
  }, [track?.rawLyrics]);

  const hasElrcWords = useMemo(() => {
    return parsed.lines.some((l) => l.words.length > 0);
  }, [parsed]);

  const getPosRef = useRef(getPlaybackPosMs);
  getPosRef.current = getPlaybackPosMs;

  // High-FPS animation loop for .ELRC word karaoke interpolation
  useEffect(() => {
    if (!isPlaying || !hasElrcWords || editing) return;
    let rafId = 0;
    let active = true;

    const tick = () => {
      if (!active) return;
      setSmoothPosMs(getPosRef.current());
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
    };
  }, [isPlaying, hasElrcWords, editing, fxSpeed]);

  useEffect(() => {
    if (!isPlaying || !hasElrcWords || editing) {
      setSmoothPosMs(posMsSnapshot);
    }
  }, [posMsSnapshot, isPlaying, hasElrcWords, editing]);

  const effectivePosMs = isPlaying && hasElrcWords ? smoothPosMs : posMsSnapshot;

  const activeIdx = useMemo(() => {
    if (!parsed.isSynced || parsed.lines.length === 0) return -1;
    let found = -1;
    for (let i = 0; i < parsed.lines.length; i++) {
      if (effectivePosMs >= parsed.lines[i].timeMs) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  }, [parsed, effectivePosMs]);

  // Auto-scroll active line into 38% viewport position unless user manually scrolled recently
  useEffect(() => {
    if (!parsed.isSynced || activeIdx < 0 || editing) return;
    if (performance.now() < manualBrowseUntilRef.current) return;
    const container = scrollContainerRef.current;
    const el = lineRefs.current[activeIdx];
    if (!container || !el) return;

    const desired = el.offsetTop - container.clientHeight * 0.36 + el.offsetHeight * 0.5;
    container.scrollTo({
      top: Math.max(0, desired),
      behavior: 'smooth',
    });
  }, [activeIdx, parsed.isSynced, editing]);

  const handleManualScroll = () => {
    manualBrowseUntilRef.current = performance.now() + 3000;
  };

  const handleStampTime = () => {
    const ta = textareaRef.current;
    const pos = Math.max(0, getPlaybackPosMs());
    const stamp = formatLrcStamp(pos);
    if (!ta) {
      setDraftText((prev) => stamp + prev);
      return;
    }

    const start = ta.selectionStart ?? 0;
    const val = draftText;
    const lineStart = val.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const nextVal = val.slice(0, lineStart) + stamp + val.slice(lineStart);
    setDraftText(nextVal);

    requestAnimationFrame(() => {
      ta.focus();
      const nextNewline = nextVal.indexOf('\n', lineStart + stamp.length);
      const nextCursor = nextNewline >= 0 ? nextNewline + 1 : nextVal.length;
      ta.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleSave = (downloadFile: boolean) => {
    if (!track) return;
    onSaveLyrics(track.id, draftText.trim(), downloadFile);
    setEditing(false);
  };

  const [ar, ag, ab] = hexToRgb(accentColor);
  const coverSrc = track?.coverUrl || fallbackCover;

  const sr = track?.sampleRate ? `${(track.sampleRate / 1000).toFixed(1)} kHz` : '—';
  const bps = track?.bitsPerSample ? `${track.bitsPerSample}-bit` : 'Lossy';
  const ch = track ? (track.channels === 2 ? 'Stereo' : `${track.channels}ch`) : '—';
  const br = track?.bitrate ? `${Math.round(track.bitrate / 1000)} kbps` : '—';
  const tn = track?.trackNo ? `#${track.trackNo.toString().padStart(2, '0')}` : '';
  const albDisplay = track ? `${track.album || 'Unknown'} ${tn}`.trim() : '—';

  return (
    <div className="lyrics-page">
      {/* Left Now Playing + File Details Card */}
      <div className="glass-card np-left-card">
        <div className="np-scroll">
          <div className="np-cover-wrap" style={{ borderColor: `rgba(${ar}, ${ag}, ${ab}, 0.62)` }}>
            <img src={coverSrc} alt={track?.displayTitle || 'Cover'} />
          </div>

          <div className="np-title">{track?.displayTitle || 'Nothing Playing'}</div>
          <div className="np-artist">
            {track ? `${track.artist}  —  ${track.album}` : 'Select a track to play'}
          </div>

          <div className="details-card">
            <div className="details-row">
              <span className="details-k">Format</span>
              <span className="details-v" title={track?.codecDetail}>{track?.codecDetail || '—'}</span>
            </div>
            <div className="details-row">
              <span className="details-k">Audio</span>
              <span className="details-v">{track ? `${sr} • ${bps} • ${ch}` : '—'}</span>
            </div>
            <div className="details-row">
              <span className="details-k">Bitrate</span>
              <span className="details-v">{br}</span>
            </div>
            <div className="details-row">
              <span className="details-k">Size</span>
              <span className="details-v">{track ? formatBytes(track.fileSize) : '—'}</span>
            </div>
            <div className="details-row">
              <span className="details-k">Album</span>
              <span className="details-v" title={albDisplay}>{albDisplay}</span>
            </div>
            <div className="details-row">
              <span className="details-k">Lyrics</span>
              <span className="details-v" title={track?.lyricsSource}>{track?.lyricsSource || '—'}</span>
            </div>
          </div>

          <button
            type="button"
            className="secondary-btn np-edit-btn"
            disabled={!track}
            onClick={() => setEditing((v) => !v)}
          >
            <VectorIcon name="edit" size={15} />
            <span>{editing ? 'Back to Lyrics View' : 'Enter / Edit Lyrics'}</span>
          </button>
        </div>
      </div>

      {/* Right High-FPS Lyrics / Editor Card */}
      <div className="glass-card lyrics-right-card">
        <div className="lyrics-header-row">
          <span className="accent-tag">
            {editing
              ? 'EDIT / ENTER LYRICS'
              : hasElrcWords
                ? 'LYRICS  •  .ELRC WORD-BY-WORD KARAOKE'
                : parsed.isSynced
                  ? 'LYRICS  •  SYNCED .LRC'
                  : 'LYRICS'}
          </span>
          {parsed.isSynced && !editing && (
            <span className="lyrics-hint">Click any line to seek</span>
          )}
        </div>

        {!editing ? (
          <div
            ref={scrollContainerRef}
            className="lyrics-viewport"
            onWheel={handleManualScroll}
            onTouchMove={handleManualScroll}
          >
            {parsed.lines.length === 0 ? (
              <div className="lyrics-empty">
                <p>No embedded FLAC, MP3, M4A, .LRC, or .ELRC lyrics found for this track.</p>
                <p className="lyrics-empty-sub">
                  Drop a .LRC / .ELRC file anywhere onto NanoTune or click &quot;Enter / Edit Lyrics&quot; on the left!
                </p>
              </div>
            ) : (
              <div className="lyrics-lines-list" style={{ fontSize: `${lyricFontSize}px` }}>
                {parsed.lines.map((line, i) => {
                  const isActive = parsed.isSynced && i === activeIdx;
                  const isPast = parsed.isSynced && activeIdx >= 0 && i < activeIdx;
                  const isClickable = parsed.isSynced && line.timeMs >= 0;

                  return (
                    <div
                      key={`${line.timeMs}_${i}`}
                      ref={(el) => {
                        lineRefs.current[i] = el;
                      }}
                      className={[
                        'lyric-line',
                        isActive ? 'is-active' : '',
                        isPast ? 'is-past' : '',
                        isClickable ? 'is-clickable' : '',
                      ].join(' ')}
                      style={
                        isActive
                          ? {
                              textShadow: `0 0 18px rgba(${ar}, ${ag}, ${ab}, 0.52)`,
                            }
                          : undefined
                      }
                      onClick={() => {
                        if (!isClickable) return;
                        manualBrowseUntilRef.current = 0;
                        const target = line.words.length > 0 ? line.words[0].startMs : line.timeMs;
                        onSeekMs(target);
                      }}
                    >
                      {isActive && line.words.length > 0 ? (
                        <span className="elrc-line">
                          {line.words.map((w, wi) => {
                            let cls = 'elrc-word is-upcoming';
                            let lift = 0;
                            if (effectivePosMs >= w.endMs) {
                              cls = 'elrc-word is-sung';
                            } else if (effectivePosMs >= w.startMs) {
                              cls = 'elrc-word is-current';
                              const prog = (effectivePosMs - w.startMs) / Math.max(1, w.endMs - w.startMs);
                              lift = -1.8 * Math.sin(prog * Math.PI);
                            }
                            return (
                              <span
                                key={wi}
                                className={cls}
                                style={
                                  cls === 'elrc-word is-current'
                                    ? {
                                        transform: `translateY(${lift.toFixed(2)}px)`,
                                        color: `rgb(${Math.round(ar + (255 - ar) * 0.45)}, ${Math.round(ag + (255 - ag) * 0.45)}, ${Math.round(ab + (255 - ab) * 0.45)})`,
                                        textShadow: `0 0 14px rgba(${ar}, ${ag}, ${ab}, 0.72)`,
                                      }
                                    : undefined
                                }
                              >
                                {w.text}
                              </span>
                            );
                          })}
                        </span>
                      ) : (
                        <span>{line.text || '♪'}</span>
                      )}
                      {isClickable && (
                        <span className="lyric-ts-hover">{formatMs(line.timeMs)}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="lyrics-editor-wrap">
            <p className="editor-tip">
              Enter plain lyrics, standard .LRC lines, or Enhanced .ELRC word timestamps (&lt;mm:ss.xxx&gt;).
              Use &quot;Stamp Current Time&quot; while playing to sync line by line.
            </p>
            <textarea
              ref={textareaRef}
              className="lyrics-editor"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Paste or type lyrics here..."
            />
            <div className="editor-actions">
              <button type="button" className="secondary-btn" onClick={handleStampTime}>
                <VectorIcon name="clock" size={15} />
                <span>Stamp Current Time</span>
              </button>
              <div className="editor-actions-right">
                <button type="button" className="primary-btn" onClick={() => handleSave(false)}>
                  <VectorIcon name="save" size={15} />
                  <span>Save to Track</span>
                </button>
                <button type="button" className="secondary-btn" onClick={() => handleSave(true)}>
                  <VectorIcon name="save" size={15} />
                  <span>{hasElrcWordTags(draftText) ? 'Export .ELRC' : 'Export .LRC'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
