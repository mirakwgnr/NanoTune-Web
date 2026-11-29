import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlbumInfo,
  AppSettings,
  FONT_PRESETS,
  FXSettings,
  PageId,
  RepeatMode,
  STAR_DEFAULT_YELLOW,
  STAR_DEFAULT_YELLOW_2,
  Track,
} from './types';
import {
  albumKeyFromName,
  cleanArtistStr,
  colorLuminance,
  crc32,
  formatMs,
  hexToRgb,
  hexToRgbStr,
  normalizeText,
  primaryArtistToken,
} from './utils/textAndFormat';
import {
  buildFallbackCoverDataUrl,
  composeAlbumCoverCollage,
  coversLookSimilar,
  extractThemeColorsFromUrl,
} from './utils/colorExtractor';
import { AUDIO_EXTENSIONS, LYRIC_EXTENSIONS, parseAudioFileToTrack } from './utils/metadataParser';
import { updateDynamicFavicon } from './utils/favicon';
import { NanoTuneAudioEngine } from './audio/audioEngine';
import { MarioStarIcon, VectorIcon, VectorIconName } from './components/Icons';
import { LyricsView } from './components/LyricsView';
import { FxDrawer } from './components/FxDrawer';
import { PlayerBar } from './components/PlayerBar';
import { NtSlider } from './components/NtSlider';

const SETTINGS_STORAGE_KEY = 'nanotune_web_settings_v2';

function loadSavedSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        adaptiveColors: parsed.adaptiveColors ?? true,
        alwaysBlurBg: parsed.alwaysBlurBg ?? true,
        animateBlurBg: parsed.animateBlurBg ?? true,
        fontIndex: Number.isFinite(parsed.fontIndex) ? parsed.fontIndex : 0,
        blurRadius: Number.isFinite(parsed.blurRadius) ? parsed.blurRadius : 20,
        lyricFontSize: Number.isFinite(parsed.lyricFontSize) ? parsed.lyricFontSize : 28,
      };
    }
  } catch {
    // ignore
  }
  return {
    adaptiveColors: true,
    alwaysBlurBg: true,
    animateBlurBg: true,
    fontIndex: 0,
    blurRadius: 20,
    lyricFontSize: 28,
  };
}

function resolveAlbumArtist(albumTracks: Track[]): string {
  const explicit = albumTracks.map((t) => t.albumArtist).filter(Boolean);
  if (explicit.length > 0) {
    const counts = new Map<string, number>();
    explicit.forEach((a) => counts.set(a, (counts.get(a) || 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  const primaries = albumTracks.map((t) => primaryArtistToken(t.artist)).filter(Boolean);
  if (primaries.length > 0) {
    const counts = new Map<string, number>();
    primaries.forEach((a) => counts.set(a, (counts.get(a) || 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  return 'Unknown Artist';
}

function resolveAlbumYear(albumTracks: Track[]): string {
  const years = albumTracks.map((t) => t.year).filter(Boolean);
  if (years.length === 0) return '';
  const counts = new Map<string, number>();
  years.forEach((y) => counts.set(y, (counts.get(y) || 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function fisherYatesShuffle(arr: number[]): number[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function App() {
  const engineRef = useRef<NanoTuneAudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new NanoTuneAudioEngine();
  }

  const [allTracks, setAllTracks] = useState<Track[]>([]);
  const [albumCollages, setAlbumCollages] = useState<Record<string, string>>({});
  const [activePage, setActivePage] = useState<PageId>('tracks');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeAlbumFilter, setActiveAlbumFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [albumSearchQuery, setAlbumSearchQuery] = useState('');

  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [posMs, setPosMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const preMuteVolRef = useRef(0.85);

  const [shuffleEnabled, setShuffleEnabled] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('album');
  const shuffleQueueRef = useRef<number[]>([]);
  const shufflePosRef = useRef<number>(-1);

  const [fxOpen, setFxOpen] = useState(false);
  const [fx, setFx] = useState<FXSettings>({
    speed: 1.0,
    pitch: 0.0,
    linkPitch: true,
    bass: 0.0,
    reverb: 0.0,
    lofi: false,
  });

  const [settings, setSettings] = useState<AppSettings>(loadSavedSettings);
  const [accent1, setAccent1] = useState(STAR_DEFAULT_YELLOW);
  const [accent2, setAccent2] = useState(STAR_DEFAULT_YELLOW_2);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  // Persist settings & apply CSS custom properties
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    const preset = FONT_PRESETS[settings.fontIndex] || FONT_PRESETS[0];
    root.style.setProperty('--ac1', accent1);
    root.style.setProperty('--ac2', accent2);
    root.style.setProperty('--rgb1', hexToRgbStr(accent1));
    root.style.setProperty('--btn-fg', colorLuminance(accent1) > 0.45 ? '#07100B' : '#FFFFFF');
    root.style.setProperty('--font-family', preset.cssFamily);
  }, [accent1, accent2, settings.fontIndex]);

  useEffect(() => {
    updateDynamicFavicon(accent1);
  }, [accent1]);

  const fallbackCover = useMemo(() => buildFallbackCoverDataUrl(accent1), [accent1]);
  const collageCacheRef = useRef<Map<string, { sig: string; url: string }>>(new Map());

  // Compute multi-cover collages for albums (1, 2 diagonal, 3 strips, 4 grid) with signature memoization
  useEffect(() => {
    let cancelled = false;
    const grouped = new Map<string, Track[]>();
    for (const t of allTracks) {
      const k = t.albumKey || albumKeyFromName(t.album);
      const arr = grouped.get(k) || [];
      arr.push(t);
      grouped.set(k, arr);
    }

    (async () => {
      const nextCollages: Record<string, string> = {};
      for (const [key, list] of grouped.entries()) {
        const uniqueUrls: string[] = [];
        const uniqueVecs: Array<number[] | null> = [];
        for (const tr of list) {
          if (!tr.coverUrl) continue;
          const similar = uniqueVecs.some((v) => coversLookSimilar(v, tr.coverVec));
          if (!similar) {
            uniqueUrls.push(tr.coverUrl);
            uniqueVecs.push(tr.coverVec);
          }
          if (uniqueUrls.length >= 4) break;
        }
        if (uniqueUrls.length > 0) {
          const sig = uniqueUrls.join('|');
          const cached = collageCacheRef.current.get(key);
          if (cached && cached.sig === sig) {
            nextCollages[key] = cached.url;
          } else {
            const url = await composeAlbumCoverCollage(uniqueUrls, 220);
            collageCacheRef.current.set(key, { sig, url });
            nextCollages[key] = url;
          }
        }
      }
      if (!cancelled) {
        setAlbumCollages((prev) => {
          const prevKeys = Object.keys(prev);
          const nextKeys = Object.keys(nextCollages);
          if (
            prevKeys.length === nextKeys.length &&
            nextKeys.every((k) => prev[k] === nextCollages[k])
          ) {
            return prev;
          }
          return nextCollages;
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [allTracks]);

  const albumsMap = useMemo(() => {
    const grouped = new Map<string, Track[]>();
    for (const t of allTracks) {
      const alb = t.album || 'Unknown Album';
      const list = grouped.get(alb) || [];
      list.push(t);
      grouped.set(alb, list);
    }

    const out: AlbumInfo[] = [];
    for (const [albName, list] of grouped.entries()) {
      const key = list[0].albumKey;
      out.push({
        albumKey: key,
        album: albName,
        artist: resolveAlbumArtist(list),
        year: resolveAlbumYear(list),
        count: list.length,
        coverUrl: albumCollages[key] || list.find((t) => t.coverUrl)?.coverUrl || fallbackCover,
        tracks: list,
      });
    }
    return out.sort((a, b) => a.album.toLowerCase().localeCompare(b.album.toLowerCase()));
  }, [allTracks, albumCollages, fallbackCover]);

  // Filtered + sorted track view (matching apply_library_filter_view in main.py)
  const tracks = useMemo(() => {
    if (activeAlbumFilter) {
      const filtered = allTracks
        .filter((t) => t.album === activeAlbumFilter)
        .map((t) => ({ ...t }))
        .sort((a, b) => (a.trackNo || 999) - (b.trackNo || 999) || a.displayTitle.toLowerCase().localeCompare(b.displayTitle.toLowerCase()));
      return filtered.map((t, i) => ({
        ...t,
        displayNum: t.trackNo > 0 ? t.trackNo : i + 1,
      }));
    }

    const byAlbum = new Map<string, Track[]>();
    for (const t of allTracks) {
      const list = byAlbum.get(t.album) || [];
      list.push({ ...t });
      byAlbum.set(t.album, list);
    }

    const mixed: Array<{ order: number; titleKey: string; track: Track }> = [];
    for (const [albName, albList] of byAlbum.entries()) {
      albList.sort((a, b) => (a.trackNo || 999) - (b.trackNo || 999) || a.displayTitle.toLowerCase().localeCompare(b.displayTitle.toLowerCase()));
      const m = albList.length;
      const off = (crc32(albName) % 1000) / 1000.0;
      albList.forEach((tr, k) => {
        mixed.push({ order: (k + off) / m, titleKey: tr.displayTitle.toLowerCase(), track: tr });
      });
    }
    mixed.sort((a, b) => a.order - b.order || a.titleKey.localeCompare(b.titleKey));
    return mixed.map((item, i) => ({ ...item.track, displayNum: i + 1 }));
  }, [allTracks, activeAlbumFilter]);

  const displayedTracks = useMemo(() => {
    const q = normalizeText(searchQuery);
    if (!q) return tracks;
    return tracks.filter((t) => normalizeText(t.displayTitle + t.artist + t.album).includes(q));
  }, [tracks, searchQuery]);

  const displayedAlbums = useMemo(() => {
    const q = normalizeText(albumSearchQuery);
    if (!q) return albumsMap;
    return albumsMap.filter((a) => normalizeText(a.album + a.artist).includes(q));
  }, [albumsMap, albumSearchQuery]);

  const activeTrack = useMemo(() => {
    if (!activeTrackId) return null;
    return tracks.find((t) => t.id === activeTrackId) || allTracks.find((t) => t.id === activeTrackId) || null;
  }, [activeTrackId, tracks, allTracks]);

  // Adaptive cover art theme colors
  useEffect(() => {
    let cancelled = false;
    if (!settings.adaptiveColors || !activeTrack?.coverUrl) {
      setAccent1(STAR_DEFAULT_YELLOW);
      setAccent2(STAR_DEFAULT_YELLOW_2);
      return;
    }
    extractThemeColorsFromUrl(activeTrack.coverUrl).then(([c1, c2]) => {
      if (!cancelled) {
        setAccent1(c1);
        setAccent2(c2);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTrack?.coverUrl, settings.adaptiveColors]);

  // Update browser tab title
  useEffect(() => {
    if (activeTrack) {
      document.title = `${activeTrack.displayTitle} • ${activeTrack.artist} — NanoTune`;
    } else {
      document.title = 'NanoTune — Music Player & Synced Lyrics Engine';
    }
  }, [activeTrack]);

  // Rebuild Fisher-Yates shuffle queue
  const rebuildShuffleQueue = useCallback(
    (anchorIndex: number = -1, avoidFirst: number = -1) => {
      const n = tracks.length;
      const indices = Array.from({ length: n }, (_, i) => i);
      if (anchorIndex >= 0 && anchorIndex < n) {
        const rest = fisherYatesShuffle(indices.filter((i) => i !== anchorIndex));
        shuffleQueueRef.current = [anchorIndex, ...rest];
        shufflePosRef.current = 0;
      } else {
        const shuffled = fisherYatesShuffle(indices);
        if (n > 1 && avoidFirst >= 0 && avoidFirst < n && shuffled[0] === avoidFirst) {
          const swapI = 1 + Math.floor(Math.random() * (n - 1));
          [shuffled[0], shuffled[swapI]] = [shuffled[swapI], shuffled[0]];
        }
        shuffleQueueRef.current = shuffled;
        shufflePosRef.current = -1;
      }
    },
    [tracks.length],
  );

  const loadAndPlayIndex = useCallback(
    async (index: number, autoPlay: boolean = true) => {
      if (index < 0 || index >= tracks.length) return;
      const tr = tracks[index];
      setActiveTrackId(tr.id);
      setPosMs(0);
      setDurationMs(tr.durationMs);

      if (shuffleEnabled) {
        const qIdx = shuffleQueueRef.current.indexOf(index);
        if (qIdx >= 0) shufflePosRef.current = qIdx;
        else rebuildShuffleQueue(index);
      }

      try {
        const dur = await engineRef.current!.loadAndPlay(tr.audioUrl, autoPlay);
        if (dur > 0) {
          setDurationMs(dur);
          if (Math.abs((tr.durationMs || 0) - dur) > 500) {
            setAllTracks((prev) => prev.map((item) => (item.id === tr.id ? { ...item, durationMs: dur } : item)));
          }
        }
      } catch (err) {
        showToast(`Could not decode "${tr.displayTitle}": ${(err as Error).message || 'Unsupported codec'}`);
      }
    },
    [tracks, shuffleEnabled, rebuildShuffleQueue, showToast],
  );

  const playNext = useCallback((): boolean => {
    if (tracks.length === 0) return false;
    const curIdx = tracks.findIndex((t) => t.id === activeTrackId);

    if (shuffleEnabled) {
      if (shuffleQueueRef.current.length !== tracks.length) {
        rebuildShuffleQueue(curIdx);
      }
      shufflePosRef.current += 1;
      if (shufflePosRef.current >= shuffleQueueRef.current.length) {
        if (repeatMode === 'album') {
          rebuildShuffleQueue(-1, curIdx);
          shufflePosRef.current = 0;
        } else {
          shufflePosRef.current = shuffleQueueRef.current.length - 1;
          return false;
        }
      }
      loadAndPlayIndex(shuffleQueueRef.current[shufflePosRef.current], true);
      return true;
    }

    let nxt = curIdx + 1;
    if (nxt >= tracks.length) {
      if (repeatMode === 'album') nxt = 0;
      else return false;
    }
    loadAndPlayIndex(nxt, true);
    return true;
  }, [tracks, activeTrackId, shuffleEnabled, repeatMode, rebuildShuffleQueue, loadAndPlayIndex]);

  const playPrevious = useCallback(() => {
    if (tracks.length === 0) return;
    const curPos = engineRef.current?.getPositionMs() ?? posMs;
    if (curPos > 3000) {
      engineRef.current?.seekMs(0);
      setPosMs(0);
      return;
    }
    const curIdx = tracks.findIndex((t) => t.id === activeTrackId);
    if (shuffleEnabled && shuffleQueueRef.current.length === tracks.length) {
      const prevPos = (shufflePosRef.current - 1 + shuffleQueueRef.current.length) % shuffleQueueRef.current.length;
      shufflePosRef.current = prevPos;
      loadAndPlayIndex(shuffleQueueRef.current[prevPos], true);
      return;
    }
    const prevIdx = (curIdx - 1 + tracks.length) % tracks.length;
    loadAndPlayIndex(prevIdx, true);
  }, [tracks, activeTrackId, posMs, shuffleEnabled, loadAndPlayIndex]);

  const togglePlayPause = useCallback(async () => {
    const engine = engineRef.current!;
    if (!activeTrack) {
      if (tracks.length > 0) loadAndPlayIndex(0, true);
      return;
    }
    if (engine.getIsPlaying()) {
      engine.pause();
    } else if (!engine.hasLoadedBuffer()) {
      await loadAndPlayIndex(
        Math.max(0, tracks.findIndex((t) => t.id === activeTrack.id)),
        true,
      );
    } else {
      await engine.play();
    }
  }, [activeTrack, tracks, loadAndPlayIndex]);

  // Stable refs prevent listener/MediaSession teardown during playback
  const callbacksRef = useRef({ togglePlayPause, playNext, playPrevious, repeatMode });
  callbacksRef.current = { togglePlayPause, playNext, playPrevious, repeatMode };

  // Wire audio engine callbacks once
  useEffect(() => {
    const engine = engineRef.current!;
    engine.setCallbacks({
      onPosition: (ms) => setPosMs(ms),
      onStateChange: (playing) => setIsPlaying(playing),
      onEnded: () => {
        const { repeatMode: rm, playNext: nextFn } = callbacksRef.current;
        if (rm === 'one') {
          engine.seekMs(0);
          engine.play();
        } else {
          nextFn();
        }
      },
    });
  }, []);

  // Sync FX & Volume to engine
  useEffect(() => {
    engineRef.current?.updateFx(fx);
  }, [fx]);

  useEffect(() => {
    engineRef.current?.setVolume(volume);
  }, [volume]);

  // Browser Media Session integration (web equivalent of Windows SMTC)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !activeTrack) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: activeTrack.displayTitle,
      artist: activeTrack.artist,
      album: activeTrack.album,
      artwork: activeTrack.coverUrl ? [{ src: activeTrack.coverUrl, sizes: '300x300', type: 'image/png' }] : [],
    });
    navigator.mediaSession.setActionHandler('play', () => callbacksRef.current.togglePlayPause());
    navigator.mediaSession.setActionHandler('pause', () => callbacksRef.current.togglePlayPause());
    navigator.mediaSession.setActionHandler('previoustrack', () => callbacksRef.current.playPrevious());
    navigator.mediaSession.setActionHandler('nexttrack', () => callbacksRef.current.playNext());
  }, [activeTrack]);

  // Global keyboard shortcuts (Space = Play/Pause, F11 = Fullscreen, Escape = Blur search)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.key === 'Escape' && target === searchInputRef.current) {
        searchInputRef.current?.blur();
        return;
      }

      if (e.code === 'Space' && !e.ctrlKey && !e.altKey && !e.metaKey && !isTextInput) {
        e.preventDefault();
        if (!e.repeat) callbacksRef.current.togglePlayPause();
      } else if (e.key === 'F11') {
        e.preventDefault();
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Import Audio + .LRC/.ELRC files (batched parallel parsing for fast folder imports)
  const handleImportedFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      const audioFiles: File[] = [];
      const lyricFiles: File[] = [];

      for (const f of files) {
        const extMatch = f.name.match(/\.[^.]+$/);
        const ext = (extMatch ? extMatch[0] : '').toLowerCase();
        if (AUDIO_EXTENSIONS.has(ext)) audioFiles.push(f);
        else if (LYRIC_EXTENSIONS.has(ext)) lyricFiles.push(f);
      }

      if (audioFiles.length === 0 && lyricFiles.length === 0) {
        showToast('No supported audio (.flac, .mp3, .wav, .m4a, .ogg, .opus) or lyric (.lrc, .elrc) files found.');
        return;
      }

      const newlyParsed: Track[] = [];
      const BATCH_SIZE = 6;
      for (let start = 0; start < audioFiles.length; start += BATCH_SIZE) {
        const batch = audioFiles.slice(start, start + BATCH_SIZE);
        const results = await Promise.all(
          batch.map((f, offset) =>
            parseAudioFileToTrack(f, start + offset).catch(() => null),
          ),
        );
        for (const tr of results) {
          if (tr) newlyParsed.push(tr);
        }
      }

      // Match lyric files against existing + newly parsed tracks
      const lyricPairs: Array<{ normStem: string; text: string; name: string; ext: string }> = [];
      for (const lf of lyricFiles) {
        const text = await lf.text();
        const stem = lf.name.replace(/\.[^.]+$/, '');
        const ext = lf.name.endsWith('.elrc') ? '.ELRC' : '.LRC';
        lyricPairs.push({ normStem: normalizeText(stem), text: text.trim(), name: lf.name, ext });
      }

      let matchedLyrics = 0;
      setAllTracks((prev) => {
        const combined = [...prev, ...newlyParsed];
        return combined.map((tr) => {
          const stemN = normalizeText(tr.file?.name.replace(/\.[^.]+$/, '') || tr.title);
          const titleN = normalizeText(tr.displayTitle);
          for (const lp of lyricPairs) {
            const isMatch =
              (lp.normStem && (lp.normStem === stemN || lp.normStem === titleN)) ||
              (lp.normStem.length >= 4 && (stemN.includes(lp.normStem) || titleN.includes(lp.normStem))) ||
              (lyricPairs.length === 1 && tr.id === activeTrackId);
            if (isMatch) {
              matchedLyrics++;
              return {
                ...tr,
                rawLyrics: lp.text,
                lyricsSource: `${lp.ext} (${lp.name})`,
                hasLyrics: Boolean(lp.text),
              };
            }
          }
          return tr;
        });
      });

      if (newlyParsed.length > 0) {
        const first = newlyParsed[0];
        setActiveTrackId(first.id);
        setDurationMs(first.durationMs);
        setPosMs(0);
        engineRef.current
          ?.loadAndPlay(first.audioUrl, true)
          .then((dur) => {
            if (dur > 0) {
              setDurationMs(dur);
              if (Math.abs((first.durationMs || 0) - dur) > 500) {
                setAllTracks((prev) =>
                  prev.map((item) => (item.id === first.id ? { ...item, durationMs: dur } : item)),
                );
              }
            }
          })
          .catch(() => {});
        showToast(`Loaded ${newlyParsed.length} track${newlyParsed.length > 1 ? 's' : ''}${matchedLyrics ? ` + ${matchedLyrics} lyrics` : ''}`);
      } else if (matchedLyrics > 0) {
        showToast(`Matched ${matchedLyrics} lyric file${matchedLyrics > 1 ? 's' : ''} to library`);
      } else if (lyricFiles.length > 0) {
        showToast('Could not match lyric filename to a track. Play the target song first and drop the .LRC/.ELRC.');
      }
    },
    [activeTrackId, showToast],
  );

  const handleSaveLyrics = (trackId: string, newText: string, downloadFile: boolean) => {
    const target = allTracks.find((t) => t.id === trackId);
    if (!target) return;
    const isElrc = /<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/.test(newText);
    const extLabel = isElrc ? '.ELRC' : '.LRC';

    setAllTracks((prev) =>
      prev.map((t) =>
        t.id === trackId
          ? {
              ...t,
              rawLyrics: newText,
              hasLyrics: Boolean(newText),
              lyricsSource: newText ? `${extLabel} (Edited)` : 'No Lyrics Found',
            }
          : t,
      ),
    );

    if (downloadFile && newText) {
      const blob = new Blob([newText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${target.displayTitle}${isElrc ? '.elrc' : '.lrc'}`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${a.download}`);
    } else {
      showToast('Lyrics saved to track');
    }
  };

  const clearLibrary = () => {
    engineRef.current?.clearCache();
    for (const tr of allTracks) {
      if (tr.audioUrl?.startsWith('blob:')) URL.revokeObjectURL(tr.audioUrl);
      if (tr.coverUrl?.startsWith('blob:')) URL.revokeObjectURL(tr.coverUrl);
    }
    collageCacheRef.current.clear();
    setAllTracks([]);
    setAlbumCollages({});
    setActiveAlbumFilter('');
    setActiveTrackId(null);
    setDurationMs(0);
    setPosMs(0);
    showToast('Library cleared');
  };

  // Drag & Drop handlers
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(true);
  };
  const onDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) setIsDraggingOver(false);
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleImportedFiles(e.dataTransfer.files);
    }
  };

  const navItems: Array<{ id: PageId; label: string; icon: VectorIconName }> = [
    { id: 'tracks', label: 'Tracks', icon: 'music' },
    { id: 'albums', label: 'Albums', icon: 'albums' },
    { id: 'lyrics', label: 'Now Playing & Lyrics', icon: 'lyrics' },
    { id: 'settings', label: 'Settings', icon: 'settings' },
    { id: 'about', label: 'About', icon: 'info' },
  ];

  const [ar, ag, ab] = hexToRgb(accent1);
  const darkOnBtn = colorLuminance(accent1) > 0.45 ? '#06120A' : '#FFFFFF';
  const activeAlbumObj = activeAlbumFilter
    ? albumsMap.find((a) => a.album === activeAlbumFilter)
    : null;
  const libCoverSrc = activeAlbumFilter
    ? activeAlbumObj?.coverUrl || activeTrack?.coverUrl || fallbackCover
    : activeTrack?.coverUrl || fallbackCover;

  const bgCoverUrl =
    settings.alwaysBlurBg || activePage === 'lyrics'
      ? activeTrack?.coverUrl || fallbackCover
      : null;

  return (
    <div
      className="app-shell"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Hidden File & Folder Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".flac,.mp3,.wav,.m4a,.ogg,.opus,.aac,.lrc,.elrc"
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files) handleImportedFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        // @ts-expect-error webkitdirectory is standard in Chromium/Firefox/Safari
        webkitdirectory=""
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files) handleImportedFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Dynamic Blurred Cover Background */}
      {bgCoverUrl && (
        <div
          className={[
            'bg-backdrop',
            settings.animateBlurBg ? 'is-animated' : '',
            isPlaying ? 'is-playing' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={{
            backgroundImage: `url(${bgCoverUrl})`,
            filter: `blur(${settings.blurRadius}px) saturate(1.15)`,
          }}
        />
      )}
      <div className="bg-scrim" />

      <div className="app-body">
        {/* Sidebar */}
        <aside className={`sidebar ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
          <button
            type="button"
            className="sb-toggle-btn"
            title="Collapse / Expand Sidebar"
            onClick={() => setSidebarCollapsed((c) => !c)}
          >
            <VectorIcon name="sidebar" color="#B4C2C0" size={14} />
          </button>

          <div className="brand-row">
            <div className="brand-badge">
              <MarioStarIcon color={accent1} size={28} />
            </div>
            <div className="brand-text-wrap">
              <span className="brand-title">NANOTUNE</span>
              <span className="brand-sub">MUSIC PLAYER</span>
            </div>
          </div>

          {navItems.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${active ? 'is-active' : ''}`}
                title={item.label}
                onClick={() => setActivePage(item.id)}
              >
                <VectorIcon
                  name={item.icon}
                  color={active ? accent1 : '#B4C2C0'}
                  size={18}
                />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            );
          })}

          <div className="sidebar-spacer" />

          {!sidebarCollapsed && (
            <div className="sb-status-card">
              <span className="sb-count-lbl">
                {tracks.length} track{tracks.length !== 1 ? 's' : ''} loaded
              </span>
              <span className="sb-folder-lbl">
                {allTracks.length > 0 ? 'Local files + Drop ready' : 'Drop audio / .LRC files'}
              </span>
            </div>
          )}
        </aside>

        {/* Main Content Stack */}
        <main className="main-stack">
          {activePage === 'tracks' && (
            <div className="page-wrap">
              <div className="glass-card lib-header">
                <div className="lib-cover">
                  <img src={libCoverSrc} alt="Library Cover" />
                </div>
                <div className="lib-info">
                  <span className="accent-tag">
                    {activeAlbumFilter
                      ? activeAlbumObj?.year
                        ? `ALBUM  •  ${activeAlbumObj.year}`
                        : 'ALBUM'
                      : 'LIBRARY  •  ALL TRACKS'}
                  </span>
                  <div className="lib-title">{activeAlbumFilter || 'All Tracks'}</div>
                  <div className="lib-sub">
                    {activeAlbumFilter
                      ? `${activeAlbumObj?.artist || 'Unknown Artist'}  •  ${tracks.length} tracks`
                      : `${tracks.length} tracks  •  ${albumsMap.length} albums  •  Drop audio or .LRC/.ELRC anywhere`}
                  </div>

                  <div className="lib-actions">
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => tracks.length > 0 && loadAndPlayIndex(0, true)}
                    >
                      <VectorIcon name="play" color={darkOnBtn} size={15} />
                      <span>Play</span>
                    </button>

                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => {
                        if (tracks.length === 0) return;
                        setShuffleEnabled(true);
                        rebuildShuffleQueue(-1);
                        shufflePosRef.current = 0;
                        loadAndPlayIndex(shuffleQueueRef.current[0], true);
                      }}
                    >
                      <VectorIcon name="shuffle" size={15} />
                      <span>Shuffle</span>
                    </button>

                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <VectorIcon name="upload" size={15} />
                      <span>Add Files</span>
                    </button>

                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => folderInputRef.current?.click()}
                    >
                      <span>+ Folder</span>
                    </button>

                    {activeAlbumFilter && (
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={() => setActiveAlbumFilter('')}
                      >
                        Show All Albums
                      </button>
                    )}

                    <div className="search-box">
                      <input
                        ref={searchInputRef}
                        type="text"
                        className="search-input"
                        placeholder="Search tracks, artists, albums..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          className="search-clear-btn"
                          title="Clear search"
                          onClick={() => setSearchQuery('')}
                        >
                          <VectorIcon name="close" size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="track-list-card">
                {displayedTracks.length === 0 ? (
                  tracks.length === 0 ? (
                    <div className="empty-library-state">
                      <MarioStarIcon color={accent1} size={46} />
                      <h3>No Music Loaded Yet</h3>
                      <p>
                        Drag &amp; drop local audio or lyric files anywhere into this window, or use the
                        buttons below. Supports .FLAC, .MP3, .WAV, .M4A, .OGG, .OPUS, .LRC, and .ELRC.
                      </p>
                      <span className="empty-shortcuts-hint">
                        Shortcuts: Space (Play/Pause) • F11 (Fullscreen) • Esc (Clear Search)
                      </span>
                      <div className="empty-library-actions">
                        <button
                          type="button"
                          className="primary-btn"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <VectorIcon name="upload" color={darkOnBtn} size={15} />
                          <span>+ Add Audio / .LRC Files</span>
                        </button>
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() => folderInputRef.current?.click()}
                        >
                          <span>+ Add Music Folder</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="empty-library-state">
                      <h3>No Matching Tracks</h3>
                      <p>No tracks match your search.</p>
                    </div>
                  )
                ) : (
                  displayedTracks.map((tr) => {
                    const isCurrent = tr.id === activeTrackId;
                    const origIndex = tracks.findIndex((x) => x.id === tr.id);
                    const numLabel =
                      tr.displayNum > 0 && tr.displayNum < 100
                        ? tr.displayNum.toString().padStart(2, '0')
                        : tr.displayNum >= 100
                          ? String(tr.displayNum)
                          : '•';

                    return (
                      <div
                        key={tr.id}
                        className={`track-row ${isCurrent ? 'is-current' : ''}`}
                        onClick={() => loadAndPlayIndex(origIndex, true)}
                      >
                        <div className="track-num">{isCurrent ? '▶' : numLabel}</div>
                        <div className="track-thumb">
                          <img src={tr.coverUrl || fallbackCover} alt={tr.displayTitle} />
                        </div>
                        <div className="track-text">
                          <div className="track-title">{tr.displayTitle}</div>
                          <div className="track-meta">
                            {cleanArtistStr(tr.artist)}  •  {tr.album}  •  {tr.format}
                          </div>
                        </div>
                        {tr.hasLyrics && <span className="lyrics-badge">LYRICS</span>}
                        <div className="track-dur">{formatMs(tr.durationMs)}</div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activePage === 'albums' && (
            <div className="page-wrap">
              <div className="albums-top-row">
                <h1 className="page-h1">Albums</h1>
                <div className="search-box" style={{ maxWidth: 260 }}>
                  <input
                    type="text"
                    className="search-input"
                    placeholder="Search albums or artists..."
                    value={albumSearchQuery}
                    onChange={(e) => setAlbumSearchQuery(e.target.value)}
                  />
                  {albumSearchQuery && (
                    <button
                      type="button"
                      className="search-clear-btn"
                      onClick={() => setAlbumSearchQuery('')}
                    >
                      <VectorIcon name="close" size={14} />
                    </button>
                  )}
                </div>
              </div>

              {displayedAlbums.length === 0 ? (
                albumsMap.length === 0 ? (
                  <div className="track-list-card">
                    <div className="empty-library-state">
                      <MarioStarIcon color={accent1} size={46} />
                      <h3>No Albums Yet</h3>
                      <p>
                        Add local music files or a folder to automatically group tracks and generate
                        adaptive album cover collages. Supports .FLAC, .MP3, .WAV, .M4A, .OGG, .OPUS,
                        .LRC, and .ELRC.
                      </p>
                      <span className="empty-shortcuts-hint">
                        Shortcuts: Space (Play/Pause) • F11 (Fullscreen) • Esc (Clear Search) • Click
                        Cover (Lyrics)
                      </span>
                      <div className="empty-library-actions">
                        <button
                          type="button"
                          className="primary-btn"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <VectorIcon name="upload" color={darkOnBtn} size={15} />
                          <span>+ Add Audio / .LRC Files</span>
                        </button>
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() => folderInputRef.current?.click()}
                        >
                          <span>+ Add Music Folder</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="track-list-card">
                    <div className="empty-library-state">
                      <h3>No Matching Albums</h3>
                      <p>No albums match your search.</p>
                    </div>
                  </div>
                )
              ) : (
                <div className="albums-grid">
                  {displayedAlbums.map((alb) => (
                    <div
                      key={alb.albumKey}
                      className="album-card"
                      onClick={() => {
                        setActiveAlbumFilter(alb.album);
                        setActivePage('tracks');
                      }}
                    >
                      <div className="album-card-cover">
                        <img src={alb.coverUrl} alt={alb.album} />
                      </div>
                      <div className="album-card-title">{alb.album}</div>
                      <div className="album-card-sub">
                        {alb.artist} • {alb.count} track{alb.count !== 1 ? 's' : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activePage === 'lyrics' && (
            <LyricsView
              track={activeTrack}
              fallbackCover={fallbackCover}
              accentColor={accent1}
              lyricFontSize={settings.lyricFontSize}
              isPlaying={isPlaying}
              fxSpeed={fx.speed}
              getPlaybackPosMs={() => engineRef.current?.getPositionMs() ?? posMs}
              posMsSnapshot={posMs}
              onSeekMs={(ms) => {
                engineRef.current?.seekMs(ms);
                setPosMs(ms);
              }}
              onSaveLyrics={handleSaveLyrics}
            />
          )}

          {activePage === 'settings' && (
            <div className="page-scroll">
              <div className="settings-row">
                <h1 className="page-h1">Settings</h1>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => {
                    if (document.fullscreenElement) {
                      document.exitFullscreen().catch(() => {});
                    } else {
                      document.documentElement.requestFullscreen().catch(() => {});
                    }
                  }}
                >
                  <VectorIcon name="fullscreen" size={16} />
                  <span>Fullscreen (F11)</span>
                </button>
              </div>

              <div className="glass-card settings-card">
                <div className="settings-row">
                  <span className="settings-label-strong">Local Music &amp; Lyrics Library</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => folderInputRef.current?.click()}
                    >
                      + Add Music Folder
                    </button>
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      + Add Audio / .LRC Files
                    </button>
                  </div>
                </div>

                <label className="settings-check">
                  <input
                    type="checkbox"
                    checked={settings.adaptiveColors}
                    onChange={(e) => setSettings((s) => ({ ...s, adaptiveColors: e.target.checked }))}
                  />
                  <span>
                    Adaptive UI &amp; Star Colors (auto-theme from album covers, B&amp;W → silver-grey)
                  </span>
                </label>

                <label className="settings-check">
                  <input
                    type="checkbox"
                    checked={settings.alwaysBlurBg}
                    onChange={(e) => setSettings((s) => ({ ...s, alwaysBlurBg: e.target.checked }))}
                  />
                  <span>Always keep blurred album cover background active</span>
                </label>

                <label className="settings-check">
                  <input
                    type="checkbox"
                    checked={settings.animateBlurBg}
                    onChange={(e) => setSettings((s) => ({ ...s, animateBlurBg: e.target.checked }))}
                  />
                  <span>Animate blurred album cover in the background</span>
                </label>

                <div className="settings-row">
                  <span style={{ color: '#D2DFDD', fontSize: 13, fontWeight: 600 }}>
                    App &amp; Lyrics Font (15 Built-In Presets):
                  </span>
                  <select
                    className="nt-select"
                    value={settings.fontIndex}
                    onChange={(e) => setSettings((s) => ({ ...s, fontIndex: Number(e.target.value) }))}
                  >
                    {FONT_PRESETS.map((fp, idx) => (
                      <option key={fp.label} value={idx}>
                        {fp.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="settings-slider-row">
                  <label>Background Blur Intensity:</label>
                  <NtSlider
                    min={10}
                    max={66}
                    value={settings.blurRadius}
                    defaultValue={20}
                    wheelStep={2}
                    title="Scroll wheel to adjust • Double-click to reset to 20px"
                    onChange={(v) => setSettings((s) => ({ ...s, blurRadius: v }))}
                  />
                  <span className="settings-slider-val">{settings.blurRadius}px</span>
                </div>

                <div className="settings-slider-row">
                  <label>Lyrics Font Size:</label>
                  <NtSlider
                    min={14}
                    max={28}
                    value={settings.lyricFontSize}
                    defaultValue={28}
                    wheelStep={1}
                    title="Scroll wheel to adjust • Double-click to reset to 28px"
                    onChange={(v) => setSettings((s) => ({ ...s, lyricFontSize: v }))}
                  />
                  <span className="settings-slider-val">{settings.lyricFontSize}px</span>
                </div>

                <div className="accent-tag" style={{ marginTop: 4 }}>
                  Audio Engine: Web Audio API AudioWorklet DSP  •  Storage: Browser Memory &amp; LocalStorage
                </div>

                <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                  <button type="button" className="secondary-btn" onClick={clearLibrary}>
                    Clear Library
                  </button>
                </div>
              </div>
            </div>
          )}

          {activePage === 'about' && (
            <div className="page-scroll">
              <div className="glass-card about-card">
                <div className="about-top">
                  <div className="about-star-box" style={{ borderColor: `rgba(${ar}, ${ag}, ${ab}, 0.62)` }}>
                    <MarioStarIcon color={accent1} size={64} />
                  </div>
                  <div>
                    <div className="accent-tag">LIGHTWEIGHT • WEB AUDIO PLAYER</div>
                    <h1 className="about-hdr">NanoTune</h1>
                    <div className="about-sub">
                      High-FPS music player &amp; word-by-word lyrics engine (Web Audio Port)
                    </div>
                  </div>
                </div>

                <p className="about-body">
                  NanoTune pairs adaptive album-cover theming with a real-time Web Audio FX rack and
                  high-refresh-rate word-by-word karaoke lyrics. Drag &amp; drop local FLAC, MP3, WAV,
                  M4A, OGG, OPUS, and .LRC/.ELRC files directly into the window, browse by Tracks or
                  multi-cover Albums, shape your sound with Speed, Pitch, 155 Hz Sub-Bass Boost, Hall
                  Reverb, and 1400 Hz Lo-Fi Muffle, and watch the UI &amp; Star icon adapt to every cover.
                  <br />
                  <br />
                  Original desktop app created by <strong>@mirakwgnr</strong> (GPL-2.0).
                </p>

                <div className="about-specs">
                  • <strong>Audio Formats:</strong> FLAC (16/24-bit), MP3, WAV, M4A, OGG, OPUS (Browser Decodable)
                  <br />• <strong>Audio FX Rack:</strong> Speed (0.60x–1.40x), Pitch (±6 st granular), Warm 155 Hz Sub-Bass Boost, Hall Reverb Convolver, 1400 Hz Lo-Fi Muffle
                  <br />• <strong>Lyrics Engine:</strong> High-FPS Word-by-Word .ELRC + .LRC + Embedded FLAC / ID3 / MP4 Lyrics + Live Sync Editor
                  <br />• <strong>Desktop Features Omitted in Browser:</strong> Windows Registry file associations, Windows SMTC native COM overlay, DirectX 10.1 / OpenGL 2.1 GPU probe, and system tray icon
                </div>

                <div className="about-actions">
                  <a
                    href="https://github.com/mirakwgnr/NanoTune/releases/download/setup/NanoTune.Setup.exe"
                    download="NanoTune.Setup.exe"
                    rel="noopener noreferrer"
                    className="primary-btn about-download-btn"
                  >
                    <VectorIcon name="download" color={darkOnBtn} size={16} />
                    <span>Download NanoTune</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Collapsible Audio FX Drawer */}
      <FxDrawer visible={fxOpen} fx={fx} onChange={setFx} />

      {/* Fixed Bottom Transport Bar */}
      <PlayerBar
        track={activeTrack}
        fallbackCover={fallbackCover}
        accentColor={accent1}
        isPlaying={isPlaying}
        posMs={posMs}
        durationMs={durationMs}
        shuffleEnabled={shuffleEnabled}
        repeatMode={repeatMode}
        fxOpen={fxOpen}
        volume={volume}
        onTogglePlay={togglePlayPause}
        onPrev={playPrevious}
        onNext={playNext}
        onToggleShuffle={() => {
          setShuffleEnabled((prev) => {
            const next = !prev;
            if (next) {
              const curIdx = tracks.findIndex((t) => t.id === activeTrackId);
              rebuildShuffleQueue(curIdx);
            }
            return next;
          });
        }}
        onCycleRepeat={() => {
          const order: RepeatMode[] = ['album', 'one', 'off'];
          setRepeatMode((cur) => order[(order.indexOf(cur) + 1) % order.length]);
        }}
        onSeekMs={(ms) => {
          engineRef.current?.seekMs(ms);
          setPosMs(ms);
        }}
        onToggleFx={() => setFxOpen((v) => !v)}
        onOpenLyrics={() => setActivePage('lyrics')}
        onVolumeChange={(v) => setVolume(v)}
        onToggleMute={() => {
          if (volume > 0) {
            preMuteVolRef.current = volume;
            setVolume(0);
          } else {
            setVolume(preMuteVolRef.current || 0.85);
          }
        }}
      />

      {isDraggingOver && (
        <div className="drop-overlay">
          <div className="drop-card">
            <MarioStarIcon color={accent1} size={56} />
            <h2>Drop Audio or Lyrics into NanoTune</h2>
            <p>Supports .FLAC, .MP3, .WAV, .M4A, .OGG, .OPUS, .LRC, and .ELRC</p>
          </div>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}

export default App;
