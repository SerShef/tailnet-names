# Tailscale DNS name pool

A searchable database of every observed name Tailscale offers, close to complete, but not guaranteed, as the word bank grows.

## How do I get it?
**[Open the explorer](https://sershef.github.io/tailnet-names/)** 
No download, no install, it's the full searchable database, in a browser html page.

Same page as `index.html` in this repository if you want the source.

## What was discovered?

Tailscale's "name generator" draws from a pool of a roughly calculated **158,000 names**, deduced by actual observed combinations, rather than pairing every known word, in first and second position, which would be 427,329, but is not how Tailscale assigns names, as learned over the course of 4,874,910 proposed choices.

| | |
|---|---|
| first-position words | 833 |
| second-position words | 513 |
| words assignable in either | 212 |
| possible mathematical pairs (833 × 513) | 427,329 |
| **Tailscale actually pairs** | **157,930** |
| name offers total (in my tests) | 4,874,910 |

If the pool contained every combination, 4.8 million draws would have gotten essentially
all 427,329 of them. It only came up with 157,930, after many trials of rolling the same observed names, over and over again.
So **only about 37% of the combinations in the name pool are attainable**,
and the rest are not even being served at all.

That is the useful part for anyone picking a name: the list here is as close as it gets to a complete
set of what you can actually get, rather than the much larger set of combinations that
merely look possible.

## What's included?

- **`index.html`** — Search any word, filter by position,
  click a word to see how often it was offered, in my testing, out of 4,874,910 offers of word combinations forming names, 
  and every word any individual word was paired with, in which position.
  Check whether a specific combination is even possible.
- **`data/vocabulary.json`** — every word with observed counts in each position, plus the
  observed pairs.
- **`data/names.txt`** — 157,930 names, separated by line. If you want to grep.
- **`data/pairs.tsv`** — `first`, `second`, `times_offered` format.
- **`scripts/build.mjs`** — regenerates all data from your own roll logs.

## Caveats — please read before trusting my data

**This is observation, not the definitive list.** Nothing here came from Tailscale; it is
what I was offered after millions of requests. Consequences:

- A name absent from `names.txt` has **never been offered**, not *cannot be* offered.
- Word bank is **not finished**. One new second-position word, `fitzpatrick`, appeared during rolling; 
it didn't exist up until recently. Evidence that the pool grows sometimes - perhaps Tailscale occasionally adds a new word or two.
- Position is inferred from where a word was offered. A word that has only ever been seen
  in first position could possibly be usable in second, but has never been discovered in all of my testing.
- `tail######`, the first choice in domain selection, is not a name — it is the tailnet's exclusive machine name,
present in every response, it never changes, and it is excluded from these results.

## How it was made

A client rolled the generator continuously and recorded every offer:

```
node scripts/tailnet-autopick.mjs --exact <name> --json --pace 0 \
  --raw-file raw.log --raw-max-mb 64
```

`--raw-file` is key to recording data: without it, the log records only names that were *new* to
the dataset on that run, which does not deduce the frequency of a word appearing. 
The raw log records every offer, which is what makes the counts and the pairings accurate.

To rebuild from your own logs:

```
node scripts/build.mjs --raw raw.log --raw.log.1 --seen seen.txt
```
:)

## Not affiliated

This is an independent, unofficial dataset. It is not endorsed by, affiliated with, or
reviewed (I think) by Tailscale, and it contains nothing private — only names their service
generates.
