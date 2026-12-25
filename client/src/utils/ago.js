/** "just now", "5 minutes ago", "2 days ago". */
export const ago = (since) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(since)) / 60000));
  if (minutes < 1) return 'just now';
  const [n, unit] = minutes < 60 ? [minutes, 'minute'] : minutes < 1440 ? [Math.floor(minutes / 60), 'hour'] : [Math.floor(minutes / 1440), 'day'];
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
};
