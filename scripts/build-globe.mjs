// Builds data/globe.json: a TopoJSON of the world for the 3D globe.
// Countries in and around Europe use detailed 1:50m outlines, the rest of the world coarse 1:110m ones.
// EU members carry their two-letter code as `iso`. Run: npm install && npm run build:globe
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const topo = require('topojson-client');
const { topology } = require('topojson-server');
const { presimplify, simplify } = require('topojson-simplify');
const d3 = require('d3-geo');

const EU = { '040':'AT','056':'BE','100':'BG','191':'HR','196':'CY','203':'CZ','208':'DK','233':'EE','246':'FI','250':'FR','276':'DE','300':'GR','348':'HU','372':'IE','380':'IT','428':'LV','440':'LT','442':'LU','470':'MT','528':'NL','616':'PL','620':'PT','642':'RO','703':'SK','705':'SI','724':'ES','752':'SE' };
const load = f => { const w = require('world-atlas/' + f); return topo.feature(w, w.objects.countries).features; };
const w110 = load('countries-110m.json'), w50 = load('countries-50m.json'), w10 = load('countries-10m.json');
const key = f => f.id ?? f.properties.name;

// "Near Europe": the country's centroid lies in this box (Atlantic to the Urals, North Africa to the Arctic)
const near = f => { const [lon, lat] = d3.geoCentroid(f); return lon > -32 && lon < 62 && lat > 27 && lat < 82; };
const detailed = new Map(w50.filter(near).map(f => [key(f), f]));
detailed.set('470', w10.find(f => f.id === '470')); // Malta is only a dot at 1:50m

const features = [];
for (const f of w110) if (!detailed.has(key(f)) && !near(f)) features.push(f);
for (const f of detailed.values()) features.push(f);
for (const f of features) f.properties = EU[f.id] ? { iso: EU[f.id] } : {};

let t = topology({ countries: { type: 'FeatureCollection', features } }, 1e5);
t = presimplify(t);
t = simplify(t, 0.002);
t = topo.quantize(t, 3e4);
const missing = Object.values(EU).filter(iso => !t.objects.countries.geometries.some(g => g.properties?.iso === iso));
if (missing.length) throw new Error('Missing EU countries: ' + missing.join(', '));
fs.writeFileSync(new URL('../data/globe.json', import.meta.url), JSON.stringify(t));
console.log('Wrote data/globe.json:', features.length, 'countries,', fs.statSync(new URL('../data/globe.json', import.meta.url)).size, 'bytes');
