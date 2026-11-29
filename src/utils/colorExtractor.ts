import { STAR_DEFAULT_YELLOW, STAR_DEFAULT_YELLOW_2 } from '../types';
import { hexToRgb } from './textAndFormat';

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    else if (max === gn) h = ((bn - rn) / d + 2) / 6;
    else h = ((rn - gn) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function hsvToHex(h: number, s: number, v: number): string {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let r = 0;
  let g = 0;
  let b = 0;
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    case 5: r = v; g = p; b = q; break;
  }
  const toHex = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export async function extractThemeColorsFromUrl(imageUrl: string | null): Promise<[string, string]> {
  if (!imageUrl) {
    return [STAR_DEFAULT_YELLOW, STAR_DEFAULT_YELLOW_2];
  }
  try {
    const img = await loadImage(imageUrl);
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [STAR_DEFAULT_YELLOW, STAR_DEFAULT_YELLOW_2];

    ctx.drawImage(img, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;
    const totalPx = 48 * 48;
    const buckets = new Map<number, Array<[number, number, number]>>();
    let chromaticCount = 0;

    for (let i = 0; i < data.length; i += 4) {
      const [h, s, v] = rgbToHsv(data[i], data[i + 1], data[i + 2]);
      if (s > 0.22 && v > 0.16) {
        chromaticCount++;
        if (v < 0.96) {
          const bIdx = Math.floor(h * 24) % 24;
          let arr = buckets.get(bIdx);
          if (!arr) {
            arr = [];
            buckets.set(bIdx, arr);
          }
          arr.push([h, s, v]);
        }
      }
    }

    if (chromaticCount < totalPx * 0.08 || buckets.size === 0) {
      return ['#E4E8EC', '#B4BCC4'];
    }

    let topBucket: Array<[number, number, number]> = [];
    for (const arr of buckets.values()) {
      if (arr.length > topBucket.length) topBucket = arr;
    }

    const avgH = topBucket.reduce((acc, x) => acc + x[0], 0) / topBucket.length;
    const avgS = Math.min(0.88, Math.max(0.50, topBucket.reduce((acc, x) => acc + x[1], 0) / topBucket.length));
    const avgV = Math.min(0.94, Math.max(0.74, topBucket.reduce((acc, x) => acc + x[2], 0) / topBucket.length));

    const c1 = hsvToHex(avgH, avgS, avgV);
    const c2 = hsvToHex((avgH + 0.08) % 1.0, Math.max(0.45, avgS * 0.8), Math.min(0.96, avgV * 1.05));
    return [c1, c2];
  } catch {
    return [STAR_DEFAULT_YELLOW, STAR_DEFAULT_YELLOW_2];
  }
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

export function buildFallbackCoverDataUrl(accentHex: string = STAR_DEFAULT_YELLOW): string {
  const size = 400;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const [cr, cg, cb] = hexToRgb(accentHex);
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, `rgb(${Math.round(12 + cr * 0.18)}, ${Math.round(14 + cg * 0.18)}, ${Math.round(16 + cb * 0.18)})`);
  grad.addColorStop(1, '#0C1012');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, 0.28)`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 14, 0, Math.PI * 2);
  ctx.fill();

  return canvas.toDataURL('image/png');
}

export async function computeCoverVisualVec(url: string): Promise<number[] | null> {
  try {
    const img = await loadImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const mx = Math.max(1, Math.floor(img.width * 0.06));
    const my = Math.max(1, Math.floor(img.height * 0.06));
    ctx.drawImage(img, mx, my, Math.max(4, img.width - mx * 2), Math.max(4, img.height - my * 2), 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    const vec: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      vec.push(data[i], data[i + 1], data[i + 2]);
    }
    return vec;
  } catch {
    return null;
  }
}

export function coversLookSimilar(vecA: number[] | null, vecB: number[] | null): boolean {
  if (!vecA || !vecB || vecA.length !== vecB.length) return false;
  const n = vecA.length;
  let absSum = 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < n; i++) {
    absSum += Math.abs(vecA[i] - vecB[i]);
    sumA += vecA[i];
    sumB += vecB[i];
  }
  const mae = absSum / n;
  if (mae < 20.0) return true;
  if (mae > 38.0) return false;

  const meanA = sumA / n;
  const meanB = sumB / n;
  let num = 0;
  let da2 = 0;
  let db2 = 0;
  for (let i = 0; i < n; i++) {
    const da = vecA[i] - meanA;
    const db = vecB[i] - meanB;
    num += da * db;
    da2 += da * da;
    db2 += db * db;
  }
  const denom = Math.sqrt(da2 * db2);
  const zncc = denom > 1e-6 ? num / denom : 1.0;
  return zncc > 0.88 && mae < 34.0;
}

function drawCoverCropped(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  const dx = x + (w - dw) * 0.5;
  const dy = y + (h - dh) * 0.5;
  ctx.drawImage(img, dx, dy, dw, dh);
}

export async function composeAlbumCoverCollage(urls: string[], size: number = 220): Promise<string> {
  if (urls.length === 0) return '';
  if (urls.length === 1) return urls[0];

  try {
    const imgs = await Promise.all(urls.slice(0, 4).map(loadImage));
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return urls[0];

    ctx.fillStyle = '#0F1315';
    ctx.fillRect(0, 0, size, size);

    const n = imgs.length;
    if (n === 2) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(size, 0);
      ctx.lineTo(0, size);
      ctx.closePath();
      ctx.clip();
      drawCoverCropped(ctx, imgs[0], 0, 0, size, size);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(size, 0);
      ctx.lineTo(size, size);
      ctx.lineTo(0, size);
      ctx.closePath();
      ctx.clip();
      drawCoverCropped(ctx, imgs[1], 0, 0, size, size);
      ctx.restore();

      ctx.strokeStyle = 'rgba(12, 16, 18, 0.86)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(size, 0);
      ctx.lineTo(0, size);
      ctx.stroke();
    } else if (n === 3) {
      const w1 = size / 3;
      const w2 = (2 * size) / 3;
      const rects = [
        [0, 0, w1, size],
        [w1, 0, w2 - w1, size],
        [w2, 0, size - w2, size],
      ];
      rects.forEach(([rx, ry, rw, rh], idx) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
        drawCoverCropped(ctx, imgs[idx], rx, ry, rw, rh);
        ctx.restore();
      });
      ctx.strokeStyle = 'rgba(12, 16, 18, 0.86)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(w1, 0);
      ctx.lineTo(w1, size);
      ctx.moveTo(w2, 0);
      ctx.lineTo(w2, size);
      ctx.stroke();
    } else {
      const half = size * 0.5;
      const cells = [
        [0, 0, half, half],
        [half, 0, size - half, half],
        [0, half, half, size - half],
        [half, half, size - half, size - half],
      ];
      cells.forEach(([rx, ry, rw, rh], idx) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
        drawCoverCropped(ctx, imgs[idx], rx, ry, rw, rh);
        ctx.restore();
      });
      ctx.strokeStyle = 'rgba(12, 16, 18, 0.86)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(half, 0);
      ctx.lineTo(half, size);
      ctx.moveTo(0, half);
      ctx.lineTo(size, half);
      ctx.stroke();
    }

    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return urls[0];
  }
}
