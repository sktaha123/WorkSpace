import { Check } from 'lucide-react';
import { ACCENTS, setAppearance, useAppearance } from '../../utils/theme';
import Segmented from './Segmented';

/** Theme and accent choice. Used in the rail's account menu. */
export default function AppearancePanel() {
  const { theme, accent } = useAppearance();
  return (
    <div className="space-y-2.5 px-2.5 py-2">
      <Segmented
        label="Theme"
        value={theme}
        onChange={(value) => setAppearance({ theme: value })}
        options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]}
      />
      <div className="flex items-center gap-2" role="group" aria-label="Accent colour">
        {ACCENTS.map((a) => (
          <button
            key={a.key}
            type="button"
            aria-pressed={accent === a.key}
            aria-label={a.label}
            title={a.label}
            onClick={() => setAppearance({ accent: a.key })}
            className={`flex h-7 w-7 items-center justify-center rounded-full text-white transition-transform duration-200 ease-spring hover:scale-110 active:scale-95 ${accent === a.key ? 'ring-2 ring-fg ring-offset-2 ring-offset-surface' : ''}`}
            style={{ background: a.swatch }}
          >
            {accent === a.key && <Check className="h-3.5 w-3.5" />}
          </button>
        ))}
      </div>
    </div>
  );
}
