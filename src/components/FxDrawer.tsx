import React from 'react';
import { FXSettings } from '../types';

interface FxDrawerProps {
  visible: boolean;
  fx: FXSettings;
  onChange: (next: FXSettings) => void;
}

export const FxDrawer: React.FC<FxDrawerProps> = ({ visible, fx, onChange }) => {
  if (!visible) return null;

  const applyPreset = (preset: 'normal' | 'slowed_reverb' | 'bass' | 'nightcore') => {
    if (preset === 'normal') {
      onChange({ ...fx, speed: 1.0, pitch: 0.0, bass: 0.0, reverb: 0.0, linkPitch: true });
    } else if (preset === 'slowed_reverb') {
      onChange({ ...fx, speed: 0.84, pitch: 0.0, bass: 0.0, reverb: 0.70, linkPitch: true });
    } else if (preset === 'bass') {
      onChange({ ...fx, speed: 1.0, pitch: 0.0, bass: 0.65, reverb: 0.0, linkPitch: true });
    } else if (preset === 'nightcore') {
      onChange({ ...fx, speed: 1.18, pitch: 0.0, bass: 0.0, reverb: 0.30, linkPitch: true });
    }
  };

  return (
    <div className="fx-drawer">
      <div className="fx-top-row">
        <span className="accent-tag">AUDIO FX  •  SLOWED + REVERB / SPEED / PITCH / BASS / LO-FI</span>
        <div className="fx-presets-row">
          <button type="button" className="secondary-btn" onClick={() => applyPreset('normal')}>
            Normal
          </button>
          <button
            type="button"
            className={`lofi-toggle-btn ${fx.lofi ? 'is-checked' : ''}`}
            onClick={() => onChange({ ...fx, lofi: !fx.lofi })}
          >
            Lo-Fi Muffle
          </button>
          <button type="button" className="secondary-btn" onClick={() => applyPreset('slowed_reverb')}>
            Slowed + Reverb
          </button>
          <button type="button" className="secondary-btn" onClick={() => applyPreset('bass')}>
            Warm Bass
          </button>
          <button type="button" className="secondary-btn" onClick={() => applyPreset('nightcore')}>
            Sped Up
          </button>
        </div>
      </div>

      <div className="fx-sliders-grid">
        <div className="fx-slider-item">
          <label>Speed</label>
          <input
            type="range"
            min={60}
            max={140}
            value={Math.round(fx.speed * 100)}
            onChange={(e) => onChange({ ...fx, speed: Number(e.target.value) / 100 })}
          />
          <span className="fx-val">{fx.speed.toFixed(2)}x</span>
        </div>

        <div className="fx-slider-item">
          <label>Pitch</label>
          <input
            type="range"
            min={-60}
            max={60}
            disabled={fx.linkPitch}
            value={Math.round(fx.pitch * 10)}
            onChange={(e) => onChange({ ...fx, pitch: Number(e.target.value) / 10 })}
          />
          <span className={`fx-val ${fx.linkPitch ? 'is-disabled' : ''}`}>
            {fx.pitch >= 0 ? `+${fx.pitch.toFixed(1)}` : fx.pitch.toFixed(1)} st
          </span>
        </div>

        <div className="fx-slider-item">
          <label>Bass Boost</label>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(fx.bass * 100)}
            onChange={(e) => onChange({ ...fx, bass: Number(e.target.value) / 100 })}
          />
          <span className="fx-val">{Math.round(fx.bass * 100)}%</span>
        </div>

        <div className="fx-slider-item">
          <label>Reverb</label>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(fx.reverb * 100)}
            onChange={(e) => onChange({ ...fx, reverb: Number(e.target.value) / 100 })}
          />
          <span className="fx-val">{Math.round(fx.reverb * 100)}%</span>
        </div>
      </div>

      <label className="fx-checkbox-row">
        <input
          type="checkbox"
          checked={fx.linkPitch}
          onChange={(e) => onChange({ ...fx, linkPitch: e.target.checked })}
        />
        <span>Link pitch to playback speed (natural vinyl / slowed+reverb tone)</span>
      </label>
    </div>
  );
};
