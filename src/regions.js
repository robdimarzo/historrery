// Very rough world regions from lat/lon boxes. Shared by the build scripts
// (ranking, coverage report) and the browser (territory entries).
// Good enough for balancing and coverage checks, not for display.

export function regionOf(lat, lon) {
  if (lon < -30) return 'Americas';
  if (lon > 110 && lat < -10) return 'Oceania';
  if (lon > 150 || lon < -150) return 'Oceania';
  if (lat >= 35 && lon >= -25 && lon < 40 && !(lat < 42 && lon >= 26)) return 'Europe';
  if (lat >= 12 && lat < 42 && lon >= 26 && lon < 63) return 'Middle East';
  if (lat < 37 && lon >= -20 && lon < 52) return 'Africa';
  if (lat < 37 && lon >= 60 && lon < 92) return 'South Asia';
  if (lat < 24 && lon >= 92 && lon <= 150) return 'Southeast Asia';
  if (lon >= 92 && lon <= 150) return 'East Asia';
  if (lat >= 37 && lon >= 40) return 'Central & North Asia';
  return 'Other';
}
