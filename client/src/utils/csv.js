import { saveFile } from './saveFile';

// A cell that starts like a formula would be run by Excel, so it gets a quote in front.
const cell = (value) => {
  const text = String(value ?? '');
  return `"${(typeof value !== 'number' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

/** Saves rows as a CSV file. The mark in front makes Excel read names in any script. */
export function saveCsv(name, rows) {
  saveFile(name, new Blob([`\ufeff${rows.map((row) => row.map(cell).join(',')).join('\n')}`], { type: 'text/csv;charset=utf-8' }));
}
