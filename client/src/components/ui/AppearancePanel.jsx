import { useState } from 'react';
import { previewSound, setSound, soundIsOn } from '../../services/sound';
import { setEffects, setTheme, useBackgroundEffects, useTheme } from '../../utils/theme';
import Segmented from './Segmented';

export function ThemeSwitch() {
  return (
    <Segmented
      label="Theme"
      value={useTheme()}
      onChange={setTheme}
      options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]}
    />
  );
}

/** The aurora and the see-through panels, together. */
export function EffectsSwitch() {
  return (
    <Segmented
      label="Background effects"
      value={useBackgroundEffects()}
      onChange={setEffects}
      options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]}
    />
  );
}

/** The app's own sound for new messages and notifications. Switching it on plays it. */
export function SoundSwitch() {
  const [value, setValue] = useState(() => (soundIsOn() ? 'on' : 'off'));
  const choose = (next) => { setValue(next); setSound(next === 'on'); if (next === 'on') previewSound(); };
  return <Segmented label="Sound" value={value} onChange={choose} options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />;
}

/** Theme, effects and sound choices, used in the account menu. */
export default function AppearancePanel() {
  return (
    <div className="space-y-2 px-2.5 py-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-fg-2">Theme</span>
        <ThemeSwitch />
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-fg-2">Effects</span>
        <EffectsSwitch />
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-fg-2">Sound</span>
        <SoundSwitch />
      </div>
    </div>
  );
}
