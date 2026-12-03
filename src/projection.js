// The one map projection, shared by the browser and build scripts, so shapes
// pre-projected at build time line up exactly with the live map.

import { geoNaturalEarth1 } from 'd3-geo';

export const MAP_WIDTH = 960;
export const MAP_HEIGHT = 500;

export function makeProjection() {
  return geoNaturalEarth1().fitExtent([[6, 6], [MAP_WIDTH - 6, MAP_HEIGHT - 6]], { type: 'Sphere' });
}
