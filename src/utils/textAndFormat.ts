export function normalizeText(text: string): string {
  let s = text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  s = s.toLowerCase().trim();
  s = s.replace(/^\d{1,2}\s*[-._)]\s*/, '');
  s = s.replace(/^\d{1,2}\s+(?=[a-z])/, '');
  s = s.replace(/[([][^)\]]*(feat|ft\.|explicit|clean|prod)[^)\]]*[)\]]/g, '');
  return s.replace(/[^a-z0-9]/g, '');
}

export function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(size: number): string {
  if (!size || size <= 0) return '—';
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function cleanArtistStr(raw: string): string {
  const trimmed = raw.trim();
  return trimmed ? trimmed.replace(/\s*;\s*/g, ', ') : 'Unknown Artist';
}

export function primaryArtistToken(raw: string): string {
  const cleaned = cleanArtistStr(raw);
  const parts = cleaned.split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bx\b)\s*/i);
  return (parts[0] || '').trim() || cleaned;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function hexToRgbStr(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  return `${r}, ${g}, ${b}`;
}

export function colorLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
}

export function adjustHexBrightness(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = clamp(r * factor);
  const ng = clamp(g * factor);
  const nb = clamp(b * factor);
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`.toUpperCase();
}

export function albumKeyFromName(albumName: string): string {
  return albumName.trim().toLowerCase() || 'unknown album';
}

export function crc32(str: string): number {
  let crc = 0xffffffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i);
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
