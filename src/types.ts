export interface LyricWord {
  text: string;
  startMs: number;
  endMs: number;
}

export interface LyricLine {
  timeMs: number;
  text: string;
  words: LyricWord[];
}

export interface Track {
  id: string;
  title: string;
  displayTitle: string;
  artist: string;
  albumArtist: string;
  album: string;
  year: string;
  trackNo: number;
  displayNum: number;
  durationMs: number;
  sampleRate: number;
  bitsPerSample: number;
  bitrate: number;
  channels: number;
  fileSize: number;
  codecDetail: string;
  format: string;
  coverUrl: string | null;
  coverVec: number[] | null;
  audioUrl: string;
  file?: File;
  rawLyrics: string;
  lyricsSource: string;
  hasLyrics: boolean;
  albumKey: string;
}

export interface AlbumInfo {
  albumKey: string;
  album: string;
  artist: string;
  year: string;
  count: number;
  coverUrl: string;
  tracks: Track[];
}

export interface FXSettings {
  speed: number;       // 0.60 - 1.40
  pitch: number;       // -6.0 - +6.0 semitones
  linkPitch: boolean;
  bass: number;        // 0.0 - 1.0
  reverb: number;      // 0.0 - 1.0
  lofi: boolean;
}

export interface AppSettings {
  adaptiveColors: boolean;
  alwaysBlurBg: boolean;
  animateBlurBg: boolean;
  fontIndex: number;
  blurRadius: number;    // 10 - 66
  lyricFontSize: number; // 14 - 28
}

export type PageId = 'tracks' | 'albums' | 'lyrics' | 'settings' | 'about';
export type RepeatMode = 'album' | 'one' | 'off';

export interface FontPreset {
  label: string;
  cssFamily: string;
}

export const STAR_DEFAULT_YELLOW = '#FFD83D';
export const STAR_DEFAULT_YELLOW_2 = '#FFE885';

export const FONT_PRESETS: FontPreset[] = [
  { label: 'Georgia Editorial (Default)', cssFamily: 'Georgia, "Times New Roman", serif' },
  { label: 'Segoe UI (Clean Native)', cssFamily: '"Segoe UI", system-ui, -apple-system, sans-serif' },
  { label: 'Inter / Modern Sans', cssFamily: 'Inter, "Segoe UI", system-ui, sans-serif' },
  { label: 'Bahnschrift (Modern Geometric)', cssFamily: 'Bahnschrift, "DIN Alternate", "Segoe UI", sans-serif' },
  { label: 'Calibri (Soft Sans)', cssFamily: 'Calibri, "Segoe UI", sans-serif' },
  { label: 'Cambria (Classic Serif)', cssFamily: 'Cambria, Georgia, serif' },
  { label: 'Candara (Humanist Sans)', cssFamily: 'Candara, "Segoe UI", sans-serif' },
  { label: 'Century Gothic (Wide Geometric)', cssFamily: '"Century Gothic", Futura, sans-serif' },
  { label: 'Corbel (Clean Modern)', cssFamily: 'Corbel, "Segoe UI", sans-serif' },
  { label: 'Franklin Gothic Medium', cssFamily: '"Franklin Gothic Medium", Arial, sans-serif' },
  { label: 'Lucida Sans Unicode', cssFamily: '"Lucida Sans Unicode", "Lucida Grande", sans-serif' },
  { label: 'Tahoma (Crisp UI)', cssFamily: 'Tahoma, Geneva, sans-serif' },
  { label: 'Trebuchet MS', cssFamily: '"Trebuchet MS", Helvetica, sans-serif' },
  { label: 'Verdana (Wide Legible)', cssFamily: 'Verdana, Geneva, sans-serif' },
  { label: 'Consolas (Monospace Tech)', cssFamily: 'Consolas, "Courier New", monospace' },
];
