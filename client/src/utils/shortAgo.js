/** "now", "5m", "2h", "3d", "4w": for lists where the time is a detail. */
export const shortAgo = (since) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(since)) / 60000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  const days = Math.floor(minutes / 1440);
  return days < 7 ? `${days}d` : `${Math.floor(days / 7)}w`;
};
