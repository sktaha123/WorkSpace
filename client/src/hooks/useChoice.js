import { useState } from 'react';

/** A choice this device remembers, such as which chart somebody likes. An unknown or missing one is the first. */
export default function useChoice(key, values) {
  const [value, setValue] = useState(() => {
    try { const saved = localStorage.getItem(key); return values.includes(saved) ? saved : values[0]; } catch { return values[0]; }
  });
  const choose = (next) => {
    setValue(next);
    try { localStorage.setItem(key, next); } catch { /* private mode: lasts for this visit only */ }
  };
  return [values.includes(value) ? value : values[0], choose];
}
