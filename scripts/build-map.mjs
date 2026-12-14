// Builds data/map.json: SVG paths of Europe in an equal-area projection.
// EU members get their own path (with a centroid for the "votes soon" star); all other land is one path.
// Run: npm install && npm run build:map
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const topo = require('topojson-client');
const d3 = require('d3-geo');
const world = require('world-atlas/countries-50m.json');
const w10 = require('world-atlas/countries-10m.json');

// ISO 3166 numeric code -> two-letter code, EU member states only
const EU = { '040':'AT','056':'BE','100':'BG','191':'HR','196':'CY','203':'CZ','208':'DK','233':'EE','246':'FI','250':'FR','276':'DE','300':'GR','348':'HU','372':'IE','380':'IT','428':'LV','440':'LT','442':'LU','470':'MT','528':'NL','616':'PL','620':'PT','642':'RO','703':'SK','705':'SI','724':'ES','752':'SE' };
const SKIP = new Set(['352', '304', '234']); // Iceland, Greenland, Faroe Islands: outside the frame

const fc = topo.feature(world, world.objects.countries);
// Malta is only a dot at 50m resolution, so take its outline from the 10m file
fc.features = fc.features.filter(f => f.id !== '470');
fc.features.push(topo.feature(w10, w10.objects.countries).features.find(f => f.id === '470'));

const W = 1000, H = 900;
const proj = d3.geoAzimuthalEqualArea().rotate([-12, -53]);
proj.fitExtent([[10, 10], [W - 10, H - 10]], { type: 'MultiPoint', coordinates: [[-10.5, 51], [-9.5, 35.6], [14, 35.2], [25, 34.6], [34.6, 34.4], [31.5, 70.1], [25, 71], [-8, 58]] });
proj.clipExtent([[0, 0], [W, H]]);
const path = d3.geoPath(proj).digits(1);

const eu = [], other = [];
for (const f of fc.features) {
  if (SKIP.has(f.id)) continue;
  const d = path(f);
  if (!d) continue;
  const id = EU[f.id];
  if (!id) { other.push(d); continue; }
  // place the marker on the largest polygon inside the frame (mainland, not overseas territories)
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let best = null, area = -1;
  for (const p of polys) {
    const g = { type: 'Polygon', coordinates: p };
    const a = d3.geoArea(g), c = proj(d3.geoCentroid(g));
    if (a > area && c && c[0] > 0 && c[0] < W && c[1] > 0 && c[1] < H) { area = a; best = c; }
  }
  eu.push({ id, d, c: best.map(Math.round) });
}
const missing = Object.values(EU).filter(x => !eu.some(e => e.id === x));
if (missing.length) throw new Error('Missing EU countries: ' + missing.join(', '));
fs.writeFileSync(new URL('../data/map.json', import.meta.url), JSON.stringify({ W, H, eu, other: other.join('') }));
console.log('Wrote data/map.json with', eu.length, 'EU countries');
