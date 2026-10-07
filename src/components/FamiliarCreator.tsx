import type { FamiliarSliders, RegionProfile } from '../types';

interface FamiliarCreatorProps {
  familiar: RegionProfile;
  sliders: FamiliarSliders;
  onChange: (sliders: FamiliarSliders) => void;
}

const SLIDERS: Array<{ key: keyof FamiliarSliders; label: string; left: string; right: string }> = [
  { key: 'mischief', label: 'Mischief', left: 'Mostly civil', right: 'Gremlin hours' },
  { key: 'warmth', label: 'Warmth', left: 'Dry wit', right: 'Soft landing' },
  { key: 'swamp', label: 'Swamp', left: 'Freshly showered', right: 'Raised by cattails' },
];

export function FamiliarCreator({ familiar, sliders, onChange }: FamiliarCreatorProps) {
  return (
    <section className="panel creator-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">COMPANION WORKSHOP</span>
          <h2>Make the Familiar yours.</h2>
          <p>Three sliders. No personality quiz with a 19-page PDF result.</p>
        </div>
        <span className="panel-stamp" aria-hidden="true">✳</span>
      </div>
      <div className="creator-profile">
        <div className="creator-chip" style={{ background: familiar.colors.accent, color: '#11120f' }}>
          {familiar.creature.slice(0, 1)}
        </div>
        <div><strong>{familiar.creature}</strong><span>{familiar.epithet}</span></div>
        <div className="swatch-row" aria-label="Current Familiar color palette">
          {[familiar.colors.accent, familiar.colors.secondary, familiar.colors.surface].map((color) => (
            <span key={color} className="swatch" style={{ backgroundColor: color }} title={color} />
          ))}
        </div>
      </div>
      <div className="slider-list">
        {SLIDERS.map(({ key, label, left, right }) => (
          <label className="slider-row" key={key}>
            <span className="slider-head"><strong>{label}</strong><output>{sliders[key]}%</output></span>
            <input
              type="range"
              min="0"
              max="100"
              value={sliders[key]}
              onChange={(event) => onChange({ ...sliders, [key]: Number(event.currentTarget.value) })}
              aria-label={`${label} slider`}
              style={{ accentColor: familiar.colors.accent }}
            />
            <span className="slider-endpoints"><span>{left}</span><span>{right}</span></span>
          </label>
        ))}
      </div>
      <p className="creator-footnote">Tuning stays on this device. Your Familiar is not your profile photo.</p>
    </section>
  );
}
