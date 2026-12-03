// Very rough world regions from lat/lon boxes. Shared by the build scripts
// (ranking, coverage report) and the browser (territory entries).
// Good enough for balancing and coverage checks, not for display.
// Continents win over culture areas: Egypt and Sudan count as Africa.

// The Mediterranean coast of North Africa, which the Europe box would
// otherwise catch (Tangier, Algiers, Carthage, Tunis all lie above 35°N).
function isNorthAfricanCoast(lat, lon) {
  if (lon < -10 || lon >= 11.5) return false;
  if (lon < -1.8) return lat < 35.95; // Morocco, south of the Strait of Gibraltar
  if (lon < 3) return lat < 37; // western Algeria (Spain's coast is further north)
  return lat < 37.4; // eastern Algeria and Tunisia
}

// West of the Red Sea and Suez is Africa (Egypt, Sudan, Eritrea).
// The line runs from Suez (30°N, 32.4°E) to Bab-el-Mandeb (12.5°N, 43.3°E).
function isWestOfRedSea(lat, lon) {
  if (lat >= 31.7) return false;
  const coast = lat >= 30 ? 32.4 : 32.5 + (30 - lat) * 0.617;
  return lon < coast;
}

export function regionOf(lat, lon) {
  if (lat < -60) return 'Antarctica'; // expeditions; would otherwise land in Africa/Oceania
  // The Pacific across the antimeridian (Samoa, Tonga, Hawaii, Fiji) before the
  // Americas box catches it. North of 30° that longitude is Alaska or Kamchatka.
  if (lat < 30 && (lon > 150 || lon < -150)) return 'Oceania';
  if (lon < -30) return 'Americas';
  if (lon > 110 && lat < -10) return 'Oceania';
  if (lon > 150) return 'Central & North Asia'; // Kamchatka, Chukotka, Magadan
  if (lon < -150) return 'Americas'; // Alaska, Aleutians
  if (isNorthAfricanCoast(lat, lon)) return 'Africa';
  if (lat >= 35 && lon >= -25 && lon < 40 && !(lat < 42 && lon >= 26)) return 'Europe';
  if (lat >= 12 && lat < 42 && lon >= 26 && lon < 63 && !isWestOfRedSea(lat, lon)) {
    // Turkmenistan and Uzbekistan, north of Iran's border with them
    return lat >= 37.4 && lon >= 53 ? 'Central & North Asia' : 'Middle East';
  }
  if (lat < 37 && lon >= -26 && lon < 52) return 'Africa'; // incl. Cape Verde
  if (lat < 0 && lon >= 52 && lon < 65) return 'Africa'; // Mauritius, Réunion, Seychelles
  if (lat < 37 && lon >= 60 && lon < 92) return 'South Asia';
  if (lat < 24 && lon >= 92 && lon <= 150) return 'Southeast Asia';
  if (lon >= 92 && lon <= 150) return 'East Asia';
  if (lat >= 37 && lon >= 40) return 'Central & North Asia';
  return 'Other'; // open ocean
}
