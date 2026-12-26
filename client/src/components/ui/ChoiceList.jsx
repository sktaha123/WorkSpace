/** One answer out of a few, all in sight. options: [{ id, name, text }]. */
export default function ChoiceList({ name, label, value, onChange, options, disabled = false }) {
  return (
    <div role="radiogroup" aria-label={label} className="space-y-2">
      {options.map((option) => (
        <label key={option.id} className={`flex min-h-14 items-center gap-3 rounded-xl border-2 px-4 py-3 transition-colors ${value === option.id ? 'border-fg' : 'border-line'} ${disabled ? '' : 'cursor-pointer'}`}>
          <input
            type="radio" name={name} required value={option.id} checked={value === option.id} disabled={disabled}
            onChange={() => onChange(option.id)} className="h-5 w-5 shrink-0 accent-accent"
          />
          <span className="min-w-0">
            <span className={`block text-sm ${value === option.id ? 'font-medium text-fg' : 'text-fg-2'}`}>{option.name}</span>
            {option.text && <span className="block text-xs text-fg-3">{option.text}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}
