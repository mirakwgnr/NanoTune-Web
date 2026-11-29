import { adjustHexBrightness } from './textAndFormat';

/**
 * Renders the NanoTune MarioStarIcon into a 64x64 PNG data URL
 * and updates the browser tab favicon dynamically whenever the accent color shifts.
 */
export function updateDynamicFavicon(color: string): void {
  if (typeof document === 'undefined') return;

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cx = size * 0.5;
  const cy = size * 0.52;
  const outerR = size * 0.43;
  const innerR = size * 0.24;

  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * (Math.PI / 5);
    const rad = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + rad * Math.cos(angle), cy + rad * Math.sin(angle)]);
  }

  ctx.beginPath();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const pInX = cur[0] * 0.72 + prev[0] * 0.28;
    const pInY = cur[1] * 0.72 + prev[1] * 0.28;
    const pOutX = cur[0] * 0.72 + next[0] * 0.28;
    const pOutY = cur[1] * 0.72 + next[1] * 0.28;

    if (i === 0) ctx.moveTo(pInX, pInY);
    else ctx.lineTo(pInX, pInY);
    ctx.quadraticCurveTo(cur[0], cur[1], pOutX, pOutY);
  }
  ctx.closePath();

  const light = adjustHexBrightness(color, 1.15);
  const dark = adjustHexBrightness(color, 0.88);
  const stroke = adjustHexBrightness(color, 0.6);

  const grad = ctx.createLinearGradient(0, 6, 0, 58);
  grad.addColorStop(0, light);
  grad.addColorStop(1, dark);

  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke;
  ctx.stroke();

  // Left & right pill eyes
  const drawPill = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = '#111315';
    ctx.fill();
  };

  drawPill(cx - size * 0.125, cy - size * 0.095, size * 0.082, size * 0.2, size * 0.041);
  drawPill(cx + size * 0.043, cy - size * 0.095, size * 0.082, size * 0.2, size * 0.041);

  // Eye highlights
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(cx - size * 0.095, cy - size * 0.045, size * 0.019, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + size * 0.072, cy - size * 0.045, size * 0.019, 0, Math.PI * 2);
  ctx.fill();

  const dataUrl = canvas.toDataURL('image/png');

  let link = document.getElementById('nt-favicon') as HTMLLinkElement | null;
  if (!link) {
    link = document.querySelector('link[rel*="icon"]') as HTMLLinkElement | null;
  }
  if (!link) {
    link = document.createElement('link');
    link.id = 'nt-favicon';
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.type = 'image/png';
  link.href = dataUrl;
}
