import React, { useId } from 'react';
import { STAR_DEFAULT_YELLOW } from '../types';
import { adjustHexBrightness } from '../utils/textAndFormat';

export const MarioStarIcon: React.FC<{ color?: string; size?: number }> = ({
  color = STAR_DEFAULT_YELLOW,
  size = 30,
}) => {
  const gradId = useId();
  const s = 64;
  const cx = s * 0.5;
  const cy = s * 0.52;
  const outerR = s * 0.43;
  const innerR = s * 0.24;

  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * (Math.PI / 5);
    const rad = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + rad * Math.cos(angle), cy + rad * Math.sin(angle)]);
  }

  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const pInX = cur[0] * 0.72 + prev[0] * 0.28;
    const pInY = cur[1] * 0.72 + prev[1] * 0.28;
    const pOutX = cur[0] * 0.72 + next[0] * 0.28;
    const pOutY = cur[1] * 0.72 + next[1] * 0.28;
    d += i === 0 ? `M ${pInX.toFixed(2)} ${pInY.toFixed(2)} ` : `L ${pInX.toFixed(2)} ${pInY.toFixed(2)} `;
    d += `Q ${cur[0].toFixed(2)} ${cur[1].toFixed(2)} ${pOutX.toFixed(2)} ${pOutY.toFixed(2)} `;
  }
  d += 'Z';

  const light = adjustHexBrightness(color, 1.15);
  const dark = adjustHexBrightness(color, 0.88);
  const stroke = adjustHexBrightness(color, 0.6);

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="6" x2="0" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={light} />
          <stop offset="100%" stopColor={dark} />
        </linearGradient>
      </defs>
      <path d={d} fill={`url(#${gradId})`} stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
      <rect x={cx - s * 0.115} y={cy - s * 0.09} width={s * 0.075} height={s * 0.19} rx={s * 0.0375} fill="#111315" />
      <rect x={cx + s * 0.04} y={cy - s * 0.09} width={s * 0.075} height={s * 0.19} rx={s * 0.0375} fill="#111315" />
      <circle cx={cx - s * 0.088} cy={cy - s * 0.042} r={s * 0.017} fill="rgba(255,255,255,0.9)" />
      <circle cx={cx + s * 0.067} cy={cy - s * 0.042} r={s * 0.017} fill="rgba(255,255,255,0.9)" />
    </svg>
  );
};

export type VectorIconName =
  | 'play'
  | 'pause'
  | 'prev'
  | 'next'
  | 'shuffle'
  | 'repeat'
  | 'repeat_one'
  | 'volume'
  | 'mute'
  | 'lyrics'
  | 'fx'
  | 'edit'
  | 'refresh'
  | 'clock'
  | 'save'
  | 'music'
  | 'albums'
  | 'settings'
  | 'info'
  | 'sidebar'
  | 'fullscreen'
  | 'close'
  | 'upload'
  | 'download';

export const VectorIcon: React.FC<{
  name: VectorIconName;
  color?: string;
  size?: number;
}> = ({ name, color = 'currentColor', size = 18 }) => {
  const sw = 2;
  switch (name) {
    case 'play':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <polygon points="7,4.5 19.5,12 7,19.5" />
        </svg>
      );
    case 'pause':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <rect x="6" y="5" width="4.2" height="14" rx="1.4" />
          <rect x="13.8" y="5" width="4.2" height="14" rx="1.4" />
        </svg>
      );
    case 'prev':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <rect x="4.8" y="5.5" width="2.4" height="13" rx="1" />
          <polygon points="18.8,5.5 8.2,12 18.8,18.5" />
        </svg>
      );
    case 'next':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <rect x="16.8" y="5.5" width="2.4" height="13" rx="1" />
          <polygon points="5.2,5.5 15.8,12 5.2,18.5" />
        </svg>
      );
    case 'shuffle':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7h5l6 10h5" />
          <path d="M4 17h5l6-10h5" />
          <polyline points="17.5 4.8 20.2 7 17.5 9.2" />
          <polyline points="17.5 14.8 20.2 17 17.5 19.2" />
        </svg>
      );
    case 'repeat':
    case 'repeat_one':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 11V7h13" />
          <polyline points="16 4.8 18.5 7 16 9.2" />
          <path d="M19 13v4H6" />
          <polyline points="8 14.8 5.5 17 8 19.2" />
          {name === 'repeat_one' && (
            <text x="12" y="14.5" textAnchor="middle" fill={color} stroke="none" fontSize="8" fontWeight="800">
              1
            </text>
          )}
        </svg>
      );
    case 'volume':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <polygon points="4,9.5 8,9.5 12.5,5.5 12.5,18.5 8,14.5 4,14.5" fill={color} />
          <path d="M15.2 9.2a4.2 4.2 0 0 1 0 5.6" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <path d="M17.8 6.8a7.4 7.4 0 0 1 0 10.4" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </svg>
      );
    case 'mute':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <polygon points="4,9.5 8,9.5 12.5,5.5 12.5,18.5 8,14.5 4,14.5" fill={color} />
          <line x1="15" y1="9" x2="20" y2="15" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <line x1="20" y1="9" x2="15" y2="15" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </svg>
      );
    case 'lyrics':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="3.5" width="6" height="10" rx="3" />
          <path d="M6 10.5a6 6 0 0 0 12 0" />
          <line x1="12" y1="16.5" x2="12" y2="20.5" />
          <line x1="8.5" y1="20.5" x2="15.5" y2="20.5" />
        </svg>
      );
    case 'fx':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round">
          <line x1="6" y1="4.5" x2="6" y2="19.5" />
          <circle cx="6" cy="8.5" r="2" fill={color} />
          <line x1="12" y1="4.5" x2="12" y2="19.5" />
          <circle cx="12" cy="15.5" r="2" fill={color} />
          <line x1="18" y1="4.5" x2="18" y2="19.5" />
          <circle cx="18" cy="10" r="2" fill={color} />
        </svg>
      );
    case 'edit':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      );
    case 'refresh':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 11a8 8 0 1 0 2 5.3" />
          <polyline points="20 4 20 11 13 11" />
        </svg>
      );
    case 'clock':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8" />
          <polyline points="12 7.5 12 12 15.5 14" />
        </svg>
      );
    case 'save':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
          <polyline points="17 21 17 13 7 13 7 21" />
          <polyline points="7 3 7 8 15 8" />
        </svg>
      );
    case 'music':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
        </svg>
      );
    case 'albums':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="4" width="6.8" height="6.8" rx="1.6" />
          <rect x="13.2" y="4" width="6.8" height="6.8" rx="1.6" />
          <rect x="4" y="13.2" width="6.8" height="6.8" rx="1.6" />
          <rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.6" />
        </svg>
      );
    case 'settings':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.74 0-1.25.4-1.51 1z" />
        </svg>
      );
    case 'info':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8.5" />
          <line x1="12" y1="11.5" x2="12" y2="16.5" />
          <circle cx="12" cy="8" r="0.8" fill={color} stroke="none" />
        </svg>
      );
    case 'sidebar':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
          <line x1="9" y1="4.5" x2="9" y2="19.5" />
        </svg>
      );
    case 'fullscreen':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <polyline points="4 9 4 4 9 4" />
          <polyline points="15 4 20 4 20 9" />
          <polyline points="20 15 20 20 15 20" />
          <polyline points="9 20 4 20 4 15" />
        </svg>
      );
    case 'close':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round">
          <line x1="6" y1="6" x2="18" y2="18" />
          <line x1="18" y1="6" x2="6" y2="18" />
        </svg>
      );
    case 'upload':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
      );
    case 'download':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
      );
  }
};
