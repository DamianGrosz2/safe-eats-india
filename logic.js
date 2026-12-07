// Pure functions shared by the page and test.mjs.
export const IST = 330; // minutes ahead of UTC; hours are always local to India

export function km(a, b) {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// hours: {"0":[[600,1380]], ...} Sunday = 0, minutes after midnight; end > 1440 runs past midnight.
// Returns true, false, or null when the hours are unknown.
export function openNow(hours, now = new Date()) {
  if (!hours) return null;
  const t = new Date(now.getTime() + IST * 60000), d = t.getUTCDay(), m = t.getUTCHours() * 60 + t.getUTCMinutes();
  const today = (hours[d] || []).some(([s, e]) => m >= s && m < e);
  const late = (hours[(d + 6) % 7] || []).some(([s, e]) => e > 1440 && m < e - 1440);
  return today || late;
}

export function matches(p, f, now) {
  if ((p.google?.count ?? 0) < f.minReviews) return false;
  if ((p.google?.rating ?? 0) < f.minRating) return false;
  if (f.veg === 'pure' && p.veg !== 'pure') return false;
  if (f.cuisine && !p.cuisine.includes(f.cuisine)) return false;
  if (f.price && p.price !== f.price) return false;
  if (f.open && openNow(p.hours, now) !== true) return false;
  return true;
}

// Never offers a place marked avoid. With a position, 1 km costs 2 points of the 0-100 score, capped at 30.
export function picks(places, f, { pos, skipped = [], now, n = 7 } = {}) {
  const value = p => p.score - (pos && p.lat ? Math.min(30, 2 * km(pos, [p.lat, p.lng])) : 0);
  return places.filter(p => p.verdict !== 'avoid' && !skipped.includes(p.id) && matches(p, f, now))
    .sort((a, b) => value(b) - value(a)).slice(0, n);
}
