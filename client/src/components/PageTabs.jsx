import Segmented from './ui/Segmented';

/** The parts of one page, one open at a time (hooks/useView.js). */
export default function PageTabs({ views, view, onChange, label = 'Show' }) {
  if (views.length < 2) return null;
  return <div className="flex"><Segmented options={views} value={view} onChange={onChange} label={label} /></div>;
}
