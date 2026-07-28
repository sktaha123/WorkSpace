import React from 'react';
import { Search } from 'lucide-react';

/**
 * Reusable SearchInput component with consistent icon placement and styling.
 *
 * Props:
 *  - value: string
 *  - onChange: (val: string) => void
 *  - placeholder: string
 *  - className: additional wrapper class
 *  - inputClassName: additional input class
 *  - loading: boolean — shows spinner instead of search icon
 */
export default function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  className = '',
  inputClassName = '',
  loading = false,
  id,
}) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none flex items-center">
        {loading ? (
          <div className="w-4 h-4 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" />
        ) : (
          <Search className="w-4 h-4 text-slate-400" />
        )}
      </span>
      <input
        id={id}
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className={`ws-input w-full pl-9 ${inputClassName}`}
      />
    </div>
  );
}
