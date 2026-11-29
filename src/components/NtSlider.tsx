import React, { useEffect, useRef } from 'react';

interface NtSliderProps {
  min: number;
  max: number;
  value: number;
  step?: number;
  disabled?: boolean;
  className?: string;
  title?: string;
  defaultValue?: number;
  wheelStep?: number;
  centerNotchPct?: number;
  onChange: (val: number) => void;
  onDragEnd?: () => void;
}

export const NtSlider: React.FC<NtSliderProps> = ({
  min,
  max,
  value,
  step = 1,
  disabled = false,
  className = '',
  title,
  defaultValue,
  wheelStep,
  centerNotchPct,
  onChange,
  onDragEnd,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const latestRef = useRef({ min, max, value, wheelStep, disabled, onChange });
  latestRef.current = { min, max, value, wheelStep, disabled, onChange };

  useEffect(() => {
    const el = inputRef.current;
    if (!el || !wheelStep) return;

    const handleWheel = (e: WheelEvent) => {
      const cur = latestRef.current;
      if (cur.disabled || !cur.wheelStep) return;
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      const next = Math.max(cur.min, Math.min(cur.max, cur.value + dir * cur.wheelStep));
      if (next !== cur.value) {
        cur.onChange(next);
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [wheelStep]);

  const span = Math.max(1e-6, max - min);
  const clamped = Math.max(min, Math.min(max, value));
  const pct = ((clamped - min) / span) * 100;

  return (
    <div
      className={`nt-slider-wrap ${disabled ? 'is-disabled' : ''} ${className}`}
      style={{ '--slider-pct': `${pct.toFixed(2)}%` } as React.CSSProperties}
      title={title}
    >
      {centerNotchPct !== undefined && (
        <span
          className="nt-slider-notch"
          style={{ left: `${centerNotchPct}%` }}
          aria-hidden="true"
        />
      )}
      <input
        ref={inputRef}
        type="range"
        className="nt-range"
        min={min}
        max={max}
        step={step}
        value={clamped}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => {
          if (!disabled && defaultValue !== undefined) {
            onChange(defaultValue);
          }
        }}
        onPointerUp={() => onDragEnd?.()}
        onMouseUp={() => onDragEnd?.()}
        onTouchEnd={() => onDragEnd?.()}
        onBlur={() => onDragEnd?.()}
      />
    </div>
  );
};
