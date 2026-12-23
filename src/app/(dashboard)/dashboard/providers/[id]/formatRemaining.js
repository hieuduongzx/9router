/** "3m 12s" until `until`. The caller owns the clock, so rows tick together. */
export function formatRemaining(until, now) {
  const seconds = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}
