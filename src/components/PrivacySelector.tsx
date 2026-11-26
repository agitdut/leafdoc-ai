import type { PrivacyMode } from '../core/router.ts';

interface Props {
  value: PrivacyMode;
  onChange: (mode: PrivacyMode) => void;
}

const MODES: { id: PrivacyMode; label: string; desc: string }[] = [
  {
    id: 'balanced',
    label: 'Balanced',
    desc: 'Chat on-device first, cloud as fallback. Photos always need the cloud.',
  },
  {
    id: 'private',
    label: 'Private',
    desc: 'Chat never leaves your device. Photo diagnosis warns you it needs the cloud.',
  },
  {
    id: 'cloud',
    label: 'Cloud-first',
    desc: 'Prefer Gemini Flash in the cloud; on-device only when offline.',
  },
];

export default function PrivacySelector({ value, onChange }: Props) {
  return (
    <fieldset className="privacy">
      <legend>Privacy mode</legend>
      <div className="privacy-options">
        {MODES.map((m) => (
          <label key={m.id} className={`privacy-option${value === m.id ? ' selected' : ''}`}>
            <input
              type="radio"
              name="privacy-mode"
              value={m.id}
              checked={value === m.id}
              onChange={() => onChange(m.id)}
            />
            <strong>{m.label}</strong>
            <span>{m.desc}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
