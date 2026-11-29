import { Track } from '../types';
import { albumKeyFromName, cleanArtistStr } from './textAndFormat';
import { computeCoverVisualVec } from './colorExtractor';

export const AUDIO_EXTENSIONS = new Set(['.flac', '.mp3', '.wav', '.m4a', '.ogg', '.opus', '.aac']);
export const LYRIC_EXTENSIONS = new Set(['.lrc', '.elrc']);

function decodeText(bytes: Uint8Array, encodingByte?: number): string {
  if (bytes.length === 0) return '';
  let enc = 'utf-8';
  if (encodingByte === 0) enc = 'latin1';
  else if (encodingByte === 1) enc = 'utf-16';
  else if (encodingByte === 2) enc = 'utf-16be';
  else if (encodingByte === 3) enc = 'utf-8';

  try {
    return new TextDecoder(enc).decode(bytes).replace(/\0+$/g, '').trim();
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/\0+$/g, '').trim();
  }
}

function readUint24BE(buf: Uint8Array, off: number): number {
  return (buf[off] << 16) | (buf[off + 1] << 8) | buf[off + 2];
}

function readUint32BE(buf: Uint8Array, off: number): number {
  return ((buf[off] << 24) | (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3]) >>> 0;
}

function readUint32LE(buf: Uint8Array, off: number): number {
  return (buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16) | (buf[off + 3] << 24)) >>> 0;
}

function readSynchsafe32(buf: Uint8Array, off: number): number {
  return (
    ((buf[off] & 0x7f) << 21) |
    ((buf[off + 1] & 0x7f) << 14) |
    ((buf[off + 2] & 0x7f) << 7) |
    (buf[off + 3] & 0x7f)
  );
}

function bytesToBlobUrl(bytes: Uint8Array, mime: string): string {
  const safeMime = mime && mime.startsWith('image/') ? mime : 'image/jpeg';
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return URL.createObjectURL(new Blob([copy], { type: safeMime }));
}

interface ParsedTags {
  title?: string;
  artist?: string;
  albumArtist?: string;
  album?: string;
  year?: string;
  trackNo?: number;
  sampleRate?: number;
  bitsPerSample?: number;
  channels?: number;
  durationMs?: number;
  bitrate?: number;
  coverUrl?: string;
  lyrics?: string;
  lyricsSource?: string;
}

function parseId3v2(buf: Uint8Array): ParsedTags {
  const out: ParsedTags = {};
  if (buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) {
    return out;
  }
  const major = buf[3];
  const flags = buf[5];
  const tagSize = readSynchsafe32(buf, 6);
  let pos = 10;
  const limit = Math.min(buf.length, 10 + tagSize);

  if (flags & 0x40 && pos + 4 <= limit) {
    const extSize = major === 4 ? readSynchsafe32(buf, pos) : readUint32BE(buf, pos);
    pos += major === 4 ? extSize : extSize + 4;
  }

  while (pos + 10 <= limit) {
    if (buf[pos] === 0) break;
    const id = String.fromCharCode(buf[pos], buf[pos + 1], buf[pos + 2], buf[pos + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const frameSize = major === 4 ? readSynchsafe32(buf, pos + 4) : readUint32BE(buf, pos + 4);
    pos += 10;
    if (frameSize <= 0 || pos + frameSize > limit) break;
    const frame = buf.subarray(pos, pos + frameSize);
    pos += frameSize;

    if (id === 'TIT2') out.title = decodeText(frame.subarray(1), frame[0]);
    else if (id === 'TPE1') out.artist = decodeText(frame.subarray(1), frame[0]);
    else if (id === 'TPE2') out.albumArtist = decodeText(frame.subarray(1), frame[0]);
    else if (id === 'TALB') out.album = decodeText(frame.subarray(1), frame[0]);
    else if (id === 'TRCK') {
      const m = decodeText(frame.subarray(1), frame[0]).match(/(\d+)/);
      if (m) out.trackNo = parseInt(m[1], 10);
    } else if (id === 'TDRC' || id === 'TYER') {
      const m = decodeText(frame.subarray(1), frame[0]).match(/\b(19\d{2}|20\d{2})\b/);
      if (m) out.year = m[1];
    } else if (id === 'USLT' && frame.length > 4) {
      const enc = frame[0];
      let cur = 4; // skip encoding + 3-byte lang
      if (enc === 1 || enc === 2) {
        while (cur + 1 < frame.length && !(frame[cur] === 0 && frame[cur + 1] === 0)) cur += 2;
        cur += 2;
      } else {
        while (cur < frame.length && frame[cur] !== 0) cur++;
        cur += 1;
      }
      const txt = decodeText(frame.subarray(cur), enc);
      if (txt) {
        out.lyrics = txt;
        out.lyricsSource = 'MP3 Embedded (USLT)';
      }
    } else if (id === 'APIC' && !out.coverUrl && frame.length > 4) {
      const enc = frame[0];
      let cur = 1;
      while (cur < frame.length && frame[cur] !== 0) cur++;
      const mime = decodeText(frame.subarray(1, cur), 0) || 'image/jpeg';
      cur += 2; // null + picture type
      if (enc === 1 || enc === 2) {
        while (cur + 1 < frame.length && !(frame[cur] === 0 && frame[cur + 1] === 0)) cur += 2;
        cur += 2;
      } else {
        while (cur < frame.length && frame[cur] !== 0) cur++;
        cur += 1;
      }
      if (cur < frame.length) {
        out.coverUrl = bytesToBlobUrl(frame.subarray(cur), mime);
      }
    }
  }
  return out;
}

function parseFlac(buf: Uint8Array): ParsedTags {
  const out: ParsedTags = {};
  if (buf.length < 8 || buf[0] !== 0x66 || buf[1] !== 0x4c || buf[2] !== 0x61 || buf[3] !== 0x43) {
    return out;
  }
  let pos = 4;
  let isLast = false;

  while (!isLast && pos + 4 <= buf.length) {
    const header = buf[pos];
    isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLen = readUint24BE(buf, pos + 1);
    pos += 4;
    if (pos + blockLen > buf.length) break;
    const block = buf.subarray(pos, pos + blockLen);
    pos += blockLen;

    if (blockType === 0 && block.length >= 18) {
      // STREAMINFO
      const sr = (block[10] << 12) | (block[11] << 4) | (block[12] >> 4);
      const channels = ((block[12] >> 1) & 0x07) + 1;
      const bps = (((block[12] & 0x01) << 4) | (block[13] >> 4)) + 1;
      const totalSamplesHigh = block[13] & 0x0f;
      const totalSamplesLow = readUint32BE(block, 14);
      const totalSamples = totalSamplesHigh * 0x100000000 + totalSamplesLow;
      out.sampleRate = sr;
      out.channels = channels;
      out.bitsPerSample = bps;
      if (sr > 0 && totalSamples > 0) {
        out.durationMs = Math.round((totalSamples / sr) * 1000);
      }
    } else if (blockType === 4 && block.length >= 8) {
      // VORBIS_COMMENT
      let c = 0;
      const vendorLen = readUint32LE(block, c);
      c += 4 + vendorLen;
      if (c + 4 <= block.length) {
        const count = readUint32LE(block, c);
        c += 4;
        for (let i = 0; i < count && c + 4 <= block.length; i++) {
          const len = readUint32LE(block, c);
          c += 4;
          if (c + len > block.length) break;
          const entry = decodeText(block.subarray(c, c + len), 3);
          c += len;
          const eq = entry.indexOf('=');
          if (eq > 0) {
            const k = entry.slice(0, eq).toUpperCase();
            const v = entry.slice(eq + 1).trim();
            if (k === 'TITLE') out.title = v;
            else if (k === 'ARTIST') out.artist = out.artist ? `${out.artist}, ${v}` : v;
            else if (k === 'ALBUMARTIST' || k === 'ALBUM ARTIST') out.albumArtist = v;
            else if (k === 'ALBUM') out.album = v;
            else if (k === 'TRACKNUMBER') {
              const m = v.match(/(\d+)/);
              if (m) out.trackNo = parseInt(m[1], 10);
            } else if (k === 'DATE' || k === 'YEAR' || k === 'ORIGINALDATE') {
              const m = v.match(/\b(19\d{2}|20\d{2})\b/);
              if (m && !out.year) out.year = m[1];
            } else if (k === 'SYNCEDLYRICS' || k === 'LYRICS' || k === 'UNSYNCEDLYRICS' || k.includes('LYRIC')) {
              if (v && (!out.lyrics || k === 'SYNCEDLYRICS')) {
                out.lyrics = v;
                out.lyricsSource = `FLAC Embedded (${k})`;
              }
            }
          }
        }
      }
    } else if (blockType === 6 && !out.coverUrl && block.length >= 32) {
      // PICTURE
      let c = 4; // picture type
      const mimeLen = readUint32BE(block, c);
      c += 4;
      const mime = decodeText(block.subarray(c, c + mimeLen), 0);
      c += mimeLen;
      const descLen = readUint32BE(block, c);
      c += 4 + descLen + 16; // skip desc + width/height/depth/colors
      if (c + 4 <= block.length) {
        const dataLen = readUint32BE(block, c);
        c += 4;
        if (c + dataLen <= block.length) {
          out.coverUrl = bytesToBlobUrl(block.subarray(c, c + dataLen), mime);
        }
      }
    }
  }
  return out;
}

function parseMp4(buf: Uint8Array): ParsedTags {
  const out: ParsedTags = {};

  function walk(start: number, end: number) {
    let pos = start;
    while (pos + 8 <= end) {
      const size = readUint32BE(buf, pos);
      const type = String.fromCharCode(buf[pos + 4], buf[pos + 5], buf[pos + 6], buf[pos + 7]);
      if (size < 8 || pos + size > end) break;
      const payloadStart = pos + 8;
      const boxEnd = pos + size;

      if (type === 'moov' || type === 'udta' || type === 'ilst') {
        walk(payloadStart, boxEnd);
      } else if (type === 'meta') {
        walk(payloadStart + 4, boxEnd);
      } else if (type === '\xa9nam' || type === '\xa9ART' || type === 'aART' || type === '\xa9alb' || type === '\xa9day' || type === '\xa9lyr' || type === 'trkn' || type === 'covr') {
        // look for inner 'data' atom
        let dPos = payloadStart;
        while (dPos + 8 <= boxEnd) {
          const dSize = readUint32BE(buf, dPos);
          const dType = String.fromCharCode(buf[dPos + 4], buf[dPos + 5], buf[dPos + 6], buf[dPos + 7]);
          if (dSize < 8 || dPos + dSize > boxEnd) break;
          if (dType === 'data' && dSize > 16) {
            const valBytes = buf.subarray(dPos + 16, dPos + dSize);
            if (type === '\xa9nam') out.title = decodeText(valBytes, 3);
            else if (type === '\xa9ART') out.artist = decodeText(valBytes, 3);
            else if (type === 'aART') out.albumArtist = decodeText(valBytes, 3);
            else if (type === '\xa9alb') out.album = decodeText(valBytes, 3);
            else if (type === '\xa9day') {
              const m = decodeText(valBytes, 3).match(/\b(19\d{2}|20\d{2})\b/);
              if (m) out.year = m[1];
            } else if (type === '\xa9lyr') {
              const txt = decodeText(valBytes, 3);
              if (txt) {
                out.lyrics = txt;
                out.lyricsSource = 'M4A Embedded (©lyr)';
              }
            } else if (type === 'trkn' && valBytes.length >= 4) {
              out.trackNo = (valBytes[2] << 8) | valBytes[3];
            } else if (type === 'covr' && !out.coverUrl) {
              const dataType = readUint32BE(buf, dPos + 8);
              const mime = dataType === 14 ? 'image/png' : 'image/jpeg';
              out.coverUrl = bytesToBlobUrl(valBytes, mime);
            }
          }
          dPos += dSize;
        }
      }
      pos = boxEnd;
    }
  }

  walk(0, buf.length);
  return out;
}

function probeMediaDurationMs(audioUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    audio.preload = 'metadata';
    const done = (ms: number) => {
      audio.src = '';
      resolve(ms);
    };
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : 0;
      done(dur);
    };
    audio.onerror = () => done(0);
    setTimeout(() => done(0), 3000);
    audio.src = audioUrl;
  });
}

export async function parseAudioFileToTrack(file: File, indexHint: number = 0): Promise<Track> {
  const extMatch = file.name.match(/\.[^.]+$/);
  const ext = (extMatch ? extMatch[0] : '').toLowerCase();
  const extUpper = ext.replace('.', '').toUpperCase() || 'AUDIO';
  const stem = file.name.replace(/\.[^.]+$/, '');
  const audioUrl = URL.createObjectURL(file);

  // Read up to first 6MB for tags & cover art (or full file if smaller)
  const sliceSize = Math.min(file.size, 6 * 1024 * 1024);
  const buf = new Uint8Array(await file.slice(0, sliceSize).arrayBuffer());

  let tags: ParsedTags = {};
  if (ext === '.flac') {
    tags = parseFlac(buf);
  } else if (ext === '.mp3') {
    tags = parseId3v2(buf);
  } else if (ext === '.m4a' || ext === '.mp4' || ext === '.aac') {
    tags = parseMp4(buf);
  } else {
    tags = parseId3v2(buf);
  }

  const durationMs = tags.durationMs && tags.durationMs > 0
    ? tags.durationMs
    : await probeMediaDurationMs(audioUrl);

  const sampleRate = tags.sampleRate || 44100;
  const bitsPerSample = tags.bitsPerSample || (extUpper === 'FLAC' || extUpper === 'WAV' ? 16 : 0);
  const channels = tags.channels || 2;
  const bitrate =
    tags.bitrate ||
    (durationMs > 0 ? Math.round((file.size * 8) / (durationMs / 1000)) : 0);

  let codecDetail = extUpper;
  let fmtLabel = extUpper;
  if (extUpper === 'FLAC') {
    codecDetail = 'FLAC (Lossless)';
    fmtLabel = `FLAC ${bitsPerSample || 16}-bit/${(sampleRate / 1000).toFixed(1)}kHz`;
  } else if (extUpper === 'MP3') {
    codecDetail = 'MP3 (MPEG Audio)';
    fmtLabel = bitrate ? `MP3 ${Math.round(bitrate / 1000)}kbps` : 'MP3';
  } else if (extUpper === 'M4A') {
    codecDetail = 'M4A (AAC / ALAC)';
    fmtLabel = bitrate ? `M4A ${Math.round(bitrate / 1000)}kbps` : 'M4A';
  } else if (extUpper === 'WAV') {
    codecDetail = 'WAV (Uncompressed PCM)';
    fmtLabel = `WAV ${bitsPerSample || 16}-bit`;
  } else if (extUpper === 'OGG' || extUpper === 'OPUS') {
    codecDetail = `${extUpper} Audio`;
    fmtLabel = bitrate ? `${extUpper} ${Math.round(bitrate / 1000)}kbps` : extUpper;
  }

  // Derive folder name if imported via webkitdirectory
  const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
  const parentDir = relPath.includes('/') ? relPath.split('/').slice(-2, -1)[0] : 'Local Library';

  const title = tags.title || stem;
  const artist = cleanArtistStr(tags.artist || 'Unknown Artist');
  const albumArtist = tags.albumArtist ? cleanArtistStr(tags.albumArtist) : '';
  const album = tags.album || parentDir || 'Local Library';
  const coverUrl = tags.coverUrl || null;
  const coverVec = coverUrl ? await computeCoverVisualVec(coverUrl) : null;

  return {
    id: `local_${file.name}_${file.size}_${file.lastModified}_${indexHint}`,
    title,
    displayTitle: title,
    artist,
    albumArtist,
    album,
    year: tags.year || '',
    trackNo: tags.trackNo || 0,
    displayNum: tags.trackNo || indexHint + 1,
    durationMs,
    sampleRate,
    bitsPerSample,
    bitrate,
    channels,
    fileSize: file.size,
    codecDetail,
    format: fmtLabel,
    coverUrl,
    coverVec,
    audioUrl,
    file,
    rawLyrics: tags.lyrics || '',
    lyricsSource: tags.lyricsSource || 'No Lyrics Found',
    hasLyrics: Boolean(tags.lyrics),
    albumKey: albumKeyFromName(album),
  };
}
