import { useState } from 'react';
import { X } from 'lucide-react';
import usePhoneTabs from '../../hooks/usePhoneTabs';
import { hasChosen, keepEnglish, language, LANGUAGES, setLanguage, tr } from '../../utils/language';
import Segmented from '../ui/Segmented';

/** The language, in the phone menu. Managers are told beforehand that most of their screens are not translated yet (docs/languages.md). */
export default function LanguageRow() {
  const { named: staff } = usePhoneTabs();
  const hint = language === 'hi' ? tr('Your work, photos and menu. Other screens are still in English.') : !staff && 'Hindi covers tasks, photos and the menu so far.';
  return (
    <li className="flex min-h-[60px] items-center justify-between gap-4 px-4 py-2 text-sm text-fg sm:px-6">
      <span className="min-w-0">
        {tr('Language')}
        {hint && <span className="block text-xs text-fg-3">{hint}</span>}
      </span>
      <Segmented label={tr('Language')} value={language} onChange={setLanguage} options={LANGUAGES} />
    </li>
  );
}

/** One line on Home until someone has chosen, because who needs it will not find it in an English menu. */
export function LanguageOffer() {
  const [open, setOpen] = useState(() => !hasChosen());
  if (!open) return null;
  return (
    <div className="-mt-1 mb-3 flex items-center justify-between border-b border-line">
      <button type="button" lang="hi" onClick={() => setLanguage('hi')} className="min-h-12 flex-1 text-left text-base font-medium text-accent-text active:opacity-60">हिन्दी में देखें</button>
      <button type="button" onClick={() => { keepEnglish(); setOpen(false); }} aria-label="Stay in English" className="flex h-12 w-12 items-center justify-center text-fg-3"><X className="h-4 w-4" /></button>
    </div>
  );
}
