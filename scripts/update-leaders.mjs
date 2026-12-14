// Daily check: compares the leader of each EU country in data/countries.json with Wikidata.
// Countries represented by their president (France, Lithuania, Romania, Cyprus) are checked
// against the head of state, all others against the head of government.
//
// If a leader changed, the script updates the name in countries.json and writes a report that
// becomes the pull request text. Party and European family are NOT changed automatically:
// the report asks for them to be checked by hand.
//
// Usage: node scripts/update-leaders.mjs [--report path] [--fixture sparql-result.json]
import fs from 'fs';

const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const reportPath = arg('--report'), fixture = arg('--fixture');
const file = new URL('../data/countries.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
// Wikidata item of each country, e.g. FR → Q142 (stored next to the country in countries.json)
const QID = Object.fromEntries(data.countries.map(c => [c.id, c.wikidata]));
if (Object.values(QID).some(q => !/^Q\d+$/.test(q || ''))) throw new Error('Every country in countries.json needs a wikidata id like "Q142"');

// Each branch gets its own country list and filters: joined after the UNION, they make Wikidata
// scan all statements and time out.
const VALUES = `VALUES ?country { ${Object.values(QID).map(q => 'wd:' + q).join(' ')} }`;
const query = `SELECT ?country ?prop ?personLabel ?rank WHERE {
  {
    ${VALUES}
    ?country p:P6 ?st . ?st ps:P6 ?person ; wikibase:rank ?rank .
    FILTER NOT EXISTS { ?st pq:P582 ?end }
    BIND("P6" AS ?prop)
  } UNION {
    ${VALUES}
    ?country p:P35 ?st . ?st ps:P35 ?person ; wikibase:rank ?rank .
    FILTER NOT EXISTS { ?st pq:P582 ?end }
    BIND("P35" AS ?prop)
  }
  FILTER(?rank != wikibase:DeprecatedRank)
  OPTIONAL { ?person rdfs:label ?personLabel . FILTER(LANG(?personLabel) = "en") }
}`;

async function sparql() {
  if (fixture) return JSON.parse(fs.readFileSync(fixture, 'utf8'));
  const url = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query);
  for (let attempt = 1; attempt <= 3; attempt++) {
    let r;
    try {
      r = await fetch(url, { headers: { 'User-Agent': 'europe-votes-data-check/1.0 (GitHub Actions)', Accept: 'application/sparql-results+json' }, signal: AbortSignal.timeout(70000) });
      if (r.ok) return r.json();
      console.error(`Wikidata answered ${r.status}, attempt ${attempt}: ${(await r.text()).slice(0, 300)}`);
    } catch (e) {
      console.error(`Wikidata request failed, attempt ${attempt}: ${e.message}`);
    }
    await new Promise(res => setTimeout(res, 5000 * attempt));
  }
  throw new Error('Wikidata did not answer');
}

const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
// Same person if the full name matches, or the surname matches: first names are often spelled
// differently across sources (Nikos / Nicos Christodoulides).
const surname = s => norm(s.trim().split(/\s+/).pop());
const samePerson = (a, b) => norm(a) === norm(b) || surname(a) === surname(b);
const byQid = Object.fromEntries(Object.entries(QID).map(([iso, q]) => [q, iso]));

const res = await sparql();
const found = {}; // iso -> { P6: [{name, preferred}], P35: [...] }
for (const b of res.results.bindings) {
  const iso = byQid[b.country.value.split('/').pop()];
  if (!iso) continue;
  const name = b.personLabel?.value;
  if (!name || /^Q\d+$/.test(name)) continue; // no English label
  ((found[iso] ??= {})[b.prop.value] ??= []).push({ name, preferred: b.rank.value.endsWith('PreferredRank') });
}

const changes = [], unclear = [];
for (const c of data.countries) {
  const prop = /president/i.test(c.role) ? 'P35' : 'P6';
  let cands = found[c.id]?.[prop] ?? [];
  if (cands.some(x => x.preferred)) cands = cands.filter(x => x.preferred);
  const names = [...new Set(cands.map(x => x.name))];
  if (!names.length) { unclear.push(`${c.name}: Wikidata lists no current ${prop === 'P6' ? 'head of government' : 'head of state'}.`); continue; }
  if (names.some(n => samePerson(n, c.leader))) continue;
  if (names.length > 1) { unclear.push(`${c.name}: Wikidata lists several (${names.join(', ')}); site says ${c.leader}.`); continue; }
  changes.push({ country: c.name, from: c.leader, to: names[0] });
  c.leader = names[0];
}

if (changes.length) {
  data.meta.updated = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(file, JSON.stringify(data, null, 1) + '\n');
}

const lines = [];
if (changes.length) {
  lines.push('## Leaders that changed', '', '| Country | Before | Now (Wikidata) |', '| --- | --- | --- |');
  for (const x of changes) lines.push(`| ${x.country} | ${x.from} | ${x.to} |`);
  lines.push('', '**Before merging**, the weekly Claude review confirms each change in the news, then checks `role`, `party` and `family` in `data/countries.json`, and whether the calendar or an election guide needs an update.');
}
if (unclear.length) lines.push('', '## Could not check', '', ...unclear.map(u => '- ' + u));
lines.push('', '_Automatic daily check against [Wikidata](https://www.wikidata.org). Nothing goes live until this pull request is merged._');
const report = lines.join('\n');
console.log(changes.length ? `${changes.length} change(s)` : 'No leader changes', unclear.length ? `, ${unclear.length} unclear` : '');
console.log(report);
if (reportPath) fs.writeFileSync(reportPath, report + '\n');
