import { setTheme, useTheme } from '../../utils/theme';
import Segmented from './Segmented';

/** Theme choice, used in the account menu. */
export default function AppearancePanel() {
  const theme = useTheme();
  return (
    <div className="flex items-center justify-between gap-3 px-2.5 py-2">
      <span className="text-[13px] text-fg-2">Theme</span>
      <Segmented
        label="Theme"
        value={theme}
        onChange={setTheme}
        options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]}
      />
    </div>
  );
}
