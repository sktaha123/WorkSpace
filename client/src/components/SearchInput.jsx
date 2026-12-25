import React from 'react';
import { Search } from 'lucide-react';
import { Spinner } from './Brand';

/**
 * Reusable SearchInput component with consistent icon placement and styling.
 *
 * Props:
 *  - value: string
 *  - onChange: (val: string) => void
 *  - placeholder: string
 *  - className: additional wrapper class
 *  - inputClassName: additional input class
 *  - label: string, read aloud instead of the placeholder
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
  label,
}) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none flex items-center">
        {loading ? (
          <Spinner className="w-4 text-fg-3" />
        ) : (
          <Search className="w-4 h-4 text-fg-3" />
        )}
      </span>
      <input
        id={id}
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className={`ws-input w-full pl-9 ${inputClassName}`}
      />
    </div>
  );
}
