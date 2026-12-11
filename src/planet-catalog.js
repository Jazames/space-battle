// Visual assets only; simulation radii and gravity remain in astronomy.js.
// radiusKm is equatorial radius; polar radius = radiusKm * (1 - flattening).
// NASA/NSSDCA factsheets: https://nssdc.gsfc.nasa.gov/planetary/factsheet/
const BASE = 'https://www.solarsystemscope.com/textures/download/';
const common = {
  parent: 'Sun',
  sourceName: 'Solar System Scope / INOVE',
  sourcePage: 'https://www.solarsystemscope.com/textures/',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  projection: 'equirectangular',
  textureSize: [2048, 1024],
  coverage: 'Global composite; source imagery gaps may contain reconstructed terrain. Colors are artist-adjusted.',
};

export const PLANET_CATALOG = [
  {
    id: 'Mercury', name: 'Mercury', radiusKm: 2439.7, flattening: 0,
    texture: './assets/textures/mercury.jpg', sourceUrl: `${BASE}2k_mercury.jpg`, color: '#a49b91',
    notes: 'Spacecraft-derived surface composite. Nearly spherical rendering; no elevation displacement.',
  },
  {
    id: 'Venus', name: 'Venus', radiusKm: 6051.8, flattening: 0,
    texture: './assets/textures/venus.jpg', sourceUrl: `${BASE}2k_venus_atmosphere.jpg`, color: '#d8bc83',
    notes: 'Visible atmosphere map, not a view through the clouds to the solid surface. Static cloud pattern.',
  },
  {
    id: 'Earth', name: 'Earth', radiusKm: 6378.1, flattening: 0.00335,
    texture: './assets/textures/earth.jpg', sourceUrl: `${BASE}2k_earth_daymap.jpg`, color: '#3c75c0',
    cloudTexture: './assets/textures/earth-clouds.jpg', cloudSourceUrl: `${BASE}2k_earth_clouds.jpg`,
    notes: 'NASA Blue Marble-derived day composite with bright vegetation and limited seasonal snow. Separate grayscale cloud map requires luminance-derived opacity; it is JPEG without alpha. No live weather.',
  },
  {
    id: 'Mars', name: 'Mars', radiusKm: 3396.2, flattening: 0.00589,
    texture: './assets/textures/mars.jpg', sourceUrl: `${BASE}2k_mars.jpg`, color: '#bb7152',
    notes: 'Viking-era imagery-derived surface composite; static polar caps and terrain albedo.',
  },
  {
    id: 'Jupiter', name: 'Jupiter', radiusKm: 71492, flattening: 0.06487,
    texture: './assets/textures/jupiter.jpg', sourceUrl: `${BASE}2k_jupiter.jpg`, color: '#c5a786',
    notes: 'Static cloud-top composite; atmospheric bands and storms do not evolve. Radius refers to the 1 bar level.',
  },
  {
    id: 'Saturn', name: 'Saturn', radiusKm: 60268, flattening: 0.09796,
    texture: './assets/textures/saturn.jpg', sourceUrl: `${BASE}2k_saturn.jpg`, color: '#d8c898',
    ringTexture: './assets/textures/saturn-rings.png', ringSourceUrl: `${BASE}2k_saturn_ring_alpha.png`,
    ringInnerRadiusKm: 74500, ringOuterRadiusKm: 140220,
    notes: 'Static cloud-top map at the 1 bar radius. Ring image is a 2048 x 125 radial strip with alpha, not a spherical map; map U across ring radius and repeat V azimuthally. Ring extent is a simplified display envelope.',
  },
  {
    id: 'Uranus', name: 'Uranus', radiusKm: 25559, flattening: 0.02293,
    texture: './assets/textures/uranus.jpg', sourceUrl: `${BASE}2k_uranus.jpg`, color: '#9edbdd',
    notes: 'Low-detail static atmosphere composite at the 1 bar radius. Faint rings are not included.',
  },
  {
    id: 'Neptune', name: 'Neptune', radiusKm: 24764, flattening: 0.01708,
    texture: './assets/textures/neptune.jpg', sourceUrl: `${BASE}2k_neptune.jpg`, color: '#416bcb',
    notes: 'Static enhanced-color atmosphere composite at the 1 bar radius; storms and hues are illustrative. Faint rings are not included.',
  },
].map(planet => Object.freeze({ ...common, ...planet }));
