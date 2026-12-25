// A cell that starts like a formula would be run by Excel, so it gets a quote in front.
const cell = (value) => {
  const text = String(value ?? '');
  return `"${(typeof value !== 'number' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

/** Saves rows as a CSV file. The mark in front makes Excel read names in any script. */
export function saveCsv(name, rows) {
  const url = URL.createObjectURL(new Blob([`\ufeff${rows.map((row) => row.map(cell).join(',')).join('\n')}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // some browsers read it a moment later
}
