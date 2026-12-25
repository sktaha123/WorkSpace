import { useState } from 'react';
import { previewSound, setSound, soundFile, soundIsOn } from '../../services/sound';
import SwitchRow from './SwitchRow';
import { tr } from '../../utils/language';

const isAndroid = /android/i.test(navigator.userAgent);

/** The app's sound while it is open. When it is closed the phone picks the sound; on Android people can choose this file. */
export default function SoundRow() {
  const [on, setOn] = useState(soundIsOn);
  const toggle = () => { setSound(!on); setOn(!on); if (!on) previewSound(); };
  return (
    <SwitchRow label={tr('Goalstrand sound')} hint={tr('While the app is open.')} on={on} onToggle={toggle}>
      <span className="-mb-1 mt-0.5 flex gap-5 text-xs text-accent-text">
        <button type="button" onClick={previewSound} className="py-2">{tr('Play it')}</button>
        {isAndroid && <a href={soundFile} download="Goalstrand.mp3" className="py-2">{tr('Save it to this phone')}</a>}
      </span>
    </SwitchRow>
  );
}
