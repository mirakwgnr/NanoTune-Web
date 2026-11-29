import React from 'react';
import { FXSettings } from '../types';
import { NtSlider } from './NtSlider';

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

  const linkedPitch = Math.max(-6.0, Math.min(6.0, 12 * Math.log2(Math.max(0.5, fx.speed))));
  const shownPitch = fx.linkPitch ? linkedPitch : fx.pitch;
  const near = (a: number, b: number) => Math.abs(a - b) < 0.015;

  const isNormal =
    near(fx.speed, 1.0) &&
    (!fx.linkPitch ? near(fx.pitch, 0.0) : true) &&
    near(fx.bass, 0.0) &&
    near(fx.reverb, 0.0);
  const isSlowedReverb = near(fx.speed, 0.84) && near(fx.reverb, 0.70) && near(fx.bass, 0.0) && fx.linkPitch;
  const isWarmBass = near(fx.speed, 1.0) && near(fx.bass, 0.65) && near(fx.reverb, 0.0) && fx.linkPitch;
  const isNightcore = near(fx.speed, 1.18) && near(fx.reverb, 0.30) && near(fx.bass, 0.0) && fx.linkPitch;

  return (
    <div className="fx-drawer">
      <div className="fx-top-row">
        <span className="accent-tag">AUDIO FX  •  SLOWED + REVERB / SPEED / PITCH / BASS / LO-FI</span>
        <div className="fx-presets-row">
          <button
            type="button"
            className={`secondary-btn ${isNormal ? 'is-active-preset' : ''}`}
            onClick={() => applyPreset('normal')}
          >
            Normal
          </button>
          <button
            type="button"
            className={`lofi-toggle-btn ${fx.lofi ? 'is-checked' : ''}`}
            onClick={() => onChange({ ...fx, lofi: !fx.lofi })}
          >
            Lo-Fi Muffle
          </button>
          <button
            type="button"
            className={`secondary-btn ${isSlowedReverb ? 'is-active-preset' : ''}`}
            onClick={() => applyPreset('slowed_reverb')}
          >
            Slowed + Reverb
          </button>
          <button
            type="button"
            className={`secondary-btn ${isWarmBass ? 'is-active-preset' : ''}`}
            onClick={() => applyPreset('bass')}
          >
            Warm Bass
          </button>
          <button
            type="button"
            className={`secondary-btn ${isNightcore ? 'is-active-preset' : ''}`}
            onClick={() => applyPreset('nightcore')}
          >
            Sped Up
          </button>
        </div>
      </div>

      <div className="fx-sliders-grid">
        <div className="fx-slider-item">
          <label>Speed</label>
          <NtSlider
            min={60}
            max={140}
            value={Math.round(fx.speed * 100)}
            defaultValue={100}
            wheelStep={2}
            centerNotchPct={50}
            title="Speed (Scroll wheel to adjust • Double-click to reset to 1.00x)"
            onChange={(v) => onChange({ ...fx, speed: v / 100 })}
          />
          <span className="fx-val">{fx.speed.toFixed(2)}x</span>
        </div>

        <div className="fx-slider-item">
          <label>Pitch</label>
          <NtSlider
            min={-60}
            max={60}
            disabled={fx.linkPitch}
            value={Math.round(shownPitch * 10)}
            defaultValue={0}
            wheelStep={5}
            centerNotchPct={50}
            title={
              fx.linkPitch
                ? 'Pitch follows Speed while linked (uncheck below for independent pitch)'
                : 'Pitch (Scroll wheel to adjust • Double-click to reset to 0.0 st)'
            }
            onChange={(v) => onChange({ ...fx, pitch: v / 10 })}
          />
          <span className={`fx-val ${fx.linkPitch ? 'is-disabled' : ''}`}>
            {shownPitch >= 0 ? `+${shownPitch.toFixed(1)}` : shownPitch.toFixed(1)} st
          </span>
        </div>

        <div className="fx-slider-item">
          <label>Bass Boost</label>
          <NtSlider
            min={0}
            max={100}
            value={Math.round(fx.bass * 100)}
            defaultValue={0}
            wheelStep={5}
            title="Bass Boost (Scroll wheel to adjust • Double-click to reset to 0%)"
            onChange={(v) => onChange({ ...fx, bass: v / 100 })}
          />
          <span className="fx-val">{Math.round(fx.bass * 100)}%</span>
        </div>

        <div className="fx-slider-item">
          <label>Reverb</label>
          <NtSlider
            min={0}
            max={100}
            value={Math.round(fx.reverb * 100)}
            defaultValue={0}
            wheelStep={5}
            title="Hall Reverb (Scroll wheel to adjust • Double-click to reset to 0%)"
            onChange={(v) => onChange({ ...fx, reverb: v / 100 })}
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
