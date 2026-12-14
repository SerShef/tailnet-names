#!/usr/bin/env node
/**
 * Build the tailnet-name dataset and the explorer page.
 *
 *   node scripts/build.mjs \
 *     --raw  ~/.cache/tailnet-autopick.raw.log \
 *     --raw  ~/.cache/tailnet-autopick.raw.log.1 \
 *     --seen ~/.cache/tailnet-autopick.seen.txt
 *
 * Everything here is derived from two things the roller already writes:
 *
 *   --raw   the raw offer log. One line per round: `HH:MM:SS<TAB>name name …`.
 *           Every offer, not just the new ones. This is what makes the WORD
 *           COUNTS and the PAIR COUNTS real rather than inferred.
 *   --seen  the persisted set of every name ever offered. This is the list of
 *           names, and it is larger than what the raw log covers, because the
 *           raw log is capped and rotated.
 *
 * Both are optional-ish: --raw drives the vocabulary and pairs, --seen drives the
 * name list. Omit --raw and you get a name list with no statistics.
 *
 * Outputs, into the repository root:
 *   data/vocabulary.json   words by position, with counts
 *   data/names.txt         every observed name, one per line
 *   data/pairs.tsv         first<TAB>second<TAB>times offered
 *   index.html             the explorer, with the dataset embedded so it also
 *                          opens straight from the filesystem
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* ── args ────────────────────────────────────────────────────────────────── */
const opt = (name, dflt) => {
  const out = { value: dflt };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === name) out.value = argv[++i];
  }
  return out.value;
};
const rawPaths = process.argv.filter((a, i) => process.argv[i - 1] === '--raw');
const seenPath = opt('--seen', null);
const only = opt('--no-html', null);      // internal: skip the page

/* ── read ────────────────────────────────────────────────────────────────── */
const counts1 = new Map(), counts2 = new Map(), pairs = new Map();
let offers = 0, torn = 0, constant = 0;

for (const path of rawPaths) {
  if (!existsSync(path)) { console.error(`  skipping missing ${path}`); continue; }
  const buf = readFileSync(path, 'utf8');
  for (const line of buf.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    for (const tok of line.slice(tab + 1).split(/\s+/)) {
      if (!tok) continue;
      if (tok === 'tail213858') { constant++; continue; }
      // A torn record: two concurrent writes spliced a timestamp into a word.
      if (tok.includes(':')) { torn++; continue; }
      const a = tok.indexOf('-');
      if (a <= 0 || a === tok.length - 1) continue;
      const w1 = tok.slice(0, a), w2 = tok.slice(a + 1);
      if (!/^[a-z]+$/.test(w1) || !/^[a-z]+$/.test(w2)) continue;
      offers++;
      counts1.set(w1, (counts1.get(w1) || 0) + 1);
      counts2.set(w2, (counts2.get(w2) || 0) + 1);
      pairs.set(tok, (pairs.get(tok) || 0) + 1);
    }
  }
}

const names = seenPath && existsSync(seenPath)
  ? [...new Set(readFileSync(seenPath, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean))].sort()
  : [...pairs.keys()].sort();

const words = [...new Set([...counts1.keys(), ...counts2.keys()])].sort();
const wordIndex = new Map(words.map((w, i) => [w, i]));
const pairRows = [...pairs.entries()]
  .map(([nm, c]) => {
    const a = nm.indexOf('-');
    return [wordIndex.get(nm.slice(0, a)), wordIndex.get(nm.slice(a + 1)), c];
  })
  .filter(([a, b]) => a != null && b != null)
  .sort((x, y) => x[0] - y[0] || x[1] - y[1]);

const slot1 = [...counts1.keys()].length;
const slot2 = [...counts2.keys()].length;
const both = [...counts1.keys()].filter((w) => counts2.has(w)).length;

/* ── write the data files ─────────────────────────────────────────────────── */
mkdirSync(join(ROOT, 'data'), { recursive: true });

writeFileSync(join(ROOT, 'data/names.txt'), names.join('\n') + '\n');

writeFileSync(join(ROOT, 'data/pairs.tsv'),
  ['first\tsecond\ttimes_offered', ...pairRows.map(([a, b, c]) => `${words[a]}\t${words[b]}\t${c}`)].join('\n') + '\n');

/*
 * Key names are fixed by explorer.html.tmpl, which reads DATA.slot1, DATA.slot2,
 * DATA.both, DATA.distinctNames, DATA.offers, DATA.pairs and DATA.words.
 *
 * They were once named slot1Words / slot2Words / bothSlots here, and the page then
 * died on line 1 of the header with "Cannot read properties of undefined (reading
 * 'toLocaleString')" -- the data loaded, the list stayed empty, and the only symptom
 * was a blank page. The keys are asserted against the template below so that a rename
 * on either side fails the build instead of shipping a blank page.
 */
const vocabulary = {
  generated: new Date().toISOString(),
  source: rawPaths,
  offers, constantSlots: constant, tornRecords: torn,
  slot1, slot2, both,
  distinctNames: names.length,
  words: words.map((w) => [w, counts1.get(w) || 0, counts2.get(w) || 0]),
  pairs: pairRows,
};

// Fail the build rather than publish a page that renders nothing.
const tmplSrc = readFileSync(join(ROOT, 'explorer.html.tmpl'), 'utf8');
const needed = [...tmplSrc.matchAll(/DATA\.([a-zA-Z_][a-zA-Z0-9_]*)/g)].map((m) => m[1]);
const missing = [...new Set(needed)].filter((k) => !(k in vocabulary));
if (missing.length) {
  console.error(`  explorer.html.tmpl reads DATA.${missing.join(', DATA.')} but the build does not provide it.`);
  console.error('  Fix the key names; a mismatch here ships a blank page.');
  process.exit(1);
}
writeFileSync(join(ROOT, 'data/vocabulary.json'), JSON.stringify(vocabulary));

/* ── the explorer, with the data embedded ─────────────────────────────────── */
if (!only) {
  const tmpl = readFileSync(join(ROOT, 'explorer.html.tmpl'), 'utf8');
  writeFileSync(join(ROOT, 'index.html'),
    tmpl.replace('/*__DATA__*/null', JSON.stringify(vocabulary)));
}

/* ── report ──────────────────────────────────────────────────────────────── */
console.log(`  offers analysed : ${offers.toLocaleString()}`);
console.log(`  distinct names : ${names.length.toLocaleString()}`);
console.log(`  slot 1 words   : ${slot1}   slot 2 words: ${slot2}   both: ${both}`);
console.log(`  distinct pairs : ${pairRows.length.toLocaleString()}`);
if (constant) console.log(`  constant slots : ${constant.toLocaleString()} (tail213858, not a name)`);
if (torn) console.log(`  torn records   : ${torn} (concurrent writes spliced; dropped)`);
