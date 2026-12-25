import { Check } from 'lucide-react';

/** Photos to choose from. `picked`: ids. */
export default function PhotoPicks({ photos, picked, onToggle }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {photos.map((p) => {
        const on = picked.includes(p.id);
        return (
          <button key={p.id} type="button" aria-pressed={on} aria-label={`${p.kind === 'BEFORE' ? 'Before' : 'After'} photo`} onClick={() => onToggle(p.id)} className={`relative overflow-hidden rounded-lg bg-surface-2 ${on ? 'outline-2 outline-offset-2 outline-accent' : ''}`}>
            <img src={p.url} alt="" className={`aspect-square w-full object-cover ${on ? '' : 'opacity-40'}`} />
            <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-2xs text-white">{p.kind === 'BEFORE' ? 'Before' : 'After'}</span>
            {on && <span className="absolute right-1 top-1 rounded-full bg-accent p-0.5 text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
          </button>
        );
      })}
    </div>
  );
}
