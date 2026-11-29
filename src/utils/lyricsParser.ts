import { LyricLine, LyricWord } from '../types';

const LRC_LINE_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const ELRC_WORD_RE = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
const VOICE_PREFIX_RE = /^\s*v\d+\s*:\s*/i;
const META_LINE_RE = /^\[(ar|ti|al|by|offset|length|re|ve):.*\]$/i;

function tsToMs(mins: string, secs: string, frac?: string): number {
  const fracStr = frac ?? '0';
  const msPart = parseInt(fracStr.padEnd(3, '0').slice(0, 3), 10);
  return (parseInt(mins, 10) * 60 + parseInt(secs, 10)) * 1000 + msPart;
}

interface RawWordToken {
  text: string;
  startMs: number;
  endMs: number | null;
}

function parseElrcWords(body: string, fallbackStartMs: number): {
  words: RawWordToken[];
  plainText: string;
  inferredStartMs: number;
} {
  const bodyClean = body.replace(VOICE_PREFIX_RE, '').trim();
  const matches = [...bodyClean.matchAll(new RegExp(ELRC_WORD_RE.source, 'g'))];
  if (matches.length === 0) {
    return { words: [], plainText: bodyClean, inferredStartMs: fallbackStartMs };
  }

  const words: RawWordToken[] = [];
  const firstTs = tsToMs(matches[0][1], matches[0][2], matches[0][3]);
  const lineStart = fallbackStartMs >= 0 ? fallbackStartMs : firstTs;

  const firstIdx = matches[0].index ?? 0;
  if (firstIdx > 0) {
    const leadTxt = bodyClean.slice(0, firstIdx).replace(VOICE_PREFIX_RE, '');
    if (leadTxt.trim()) {
      words.push({ text: leadTxt, startMs: lineStart, endMs: firstTs });
    }
  }

  for (let idx = 0; idx < matches.length; idx++) {
    const m = matches[idx];
    const tMs = tsToMs(m[1], m[2], m[3]);
    const segStart = (m.index ?? 0) + m[0].length;
    const segEnd = idx + 1 < matches.length ? (matches[idx + 1].index ?? bodyClean.length) : bodyClean.length;
    const segTxt = bodyClean.slice(segStart, segEnd);

    if (!segTxt.trim()) {
      if (words.length > 0 && words[words.length - 1].endMs === null) {
        words[words.length - 1].endMs = tMs;
      }
      continue;
    }

    if (words.length > 0 && words[words.length - 1].endMs === null) {
      words[words.length - 1].endMs = tMs;
    }
    words.push({ text: segTxt, startMs: tMs, endMs: null });
  }

  const plainJoined = words.map((w) => w.text).join('').trim() || '♪';
  return {
    words,
    plainText: plainJoined,
    inferredStartMs: fallbackStartMs >= 0 ? lineStart : firstTs,
  };
}

export function hasElrcWordTags(text: string): boolean {
  return new RegExp(ELRC_WORD_RE.source).test(text);
}

export function parseLrcText(rawText: string): { isSynced: boolean; lines: LyricLine[] } {
  if (!rawText || !rawText.trim()) {
    return { isSynced: false, lines: [] };
  }

  const syncedEntries: Array<{ timeMs: number; text: string; words: RawWordToken[] }> = [];
  const plainEntries: LyricLine[] = [];

  for (const rawLine of rawText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (META_LINE_RE.test(line)) {
      continue;
    }

    const lineMatches = [...rawLine.matchAll(new RegExp(LRC_LINE_RE.source, 'g'))];
    const wordTagsPresent = hasElrcWordTags(rawLine);

    if (lineMatches.length > 0) {
      const lyricBody = rawLine.replace(new RegExp(LRC_LINE_RE.source, 'g'), '').trim();
      for (const m of lineMatches) {
        const tMs = tsToMs(m[1], m[2], m[3]);
        const { words, plainText } = parseElrcWords(lyricBody, tMs);
        syncedEntries.push({ timeMs: tMs, text: plainText || '♪', words });
      }
    } else if (wordTagsPresent) {
      const { words, plainText, inferredStartMs } = parseElrcWords(rawLine, -1);
      if (words.length > 0) {
        syncedEntries.push({ timeMs: inferredStartMs, text: plainText || '♪', words });
      }
    } else {
      const plainClean = rawLine.replace(VOICE_PREFIX_RE, '');
      plainEntries.push({ timeMs: -1, text: plainClean, words: [] });
    }
  }

  if (syncedEntries.length > 0) {
    syncedEntries.sort((a, b) => a.timeMs - b.timeMs);
    const finalized: LyricLine[] = syncedEntries.map((entry, i) => {
      if (entry.words.length === 0) {
        return { timeMs: entry.timeMs, text: entry.text, words: [] };
      }
      const nextLineMs =
        i + 1 < syncedEntries.length
          ? syncedEntries[i + 1].timeMs
          : entry.words[entry.words.length - 1].startMs + 1200;

      const resolvedWords: LyricWord[] = entry.words.map((w, j) => {
        const rawEnd =
          w.endMs !== null
            ? w.endMs
            : j + 1 < entry.words.length
              ? entry.words[j + 1].startMs
              : Math.max(w.startMs + 250, nextLineMs);
        return {
          text: w.text,
          startMs: w.startMs,
          endMs: Math.max(w.startMs + 40, rawEnd),
        };
      });

      return {
        timeMs: entry.timeMs,
        text: entry.text,
        words: resolvedWords,
      };
    });
    return { isSynced: true, lines: finalized };
  }

  return { isSynced: false, lines: plainEntries };
}

export function formatLrcStamp(posMs: number): string {
  const safe = Math.max(0, Math.floor(posMs));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const cs = Math.floor((safe % 1000) / 10);
  return `[${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${cs.toString().padStart(2, '0')}] `;
}
