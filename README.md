# losenergy.eu

The LosEnergy website: two static pages, served by GitHub Pages at https://losenergy.eu.

## What is here

| File | What it is |
| --- | --- |
| `index.html` | The home page, in this order: the hero, the sealed record (the timeline and the latest result), Britain’s wind farms this year with the four-day replay map, what the wind allowed, how it works, who it is for, the map of how closely we see each country, the team, contact |
| `data/index.html` | The data page, at `/data/`: the wind farm record and what it cannot see, every registration, the receipts, the method, coverage by country and by company, the delivery schema, the sources |
| `assets/site.css` | The styles both pages share |
| `assets/site.js` | The record timeline's and the map's interaction and reveal, the steps' drawing, the counting numbers, the receipt animation. The pages read fine without it |
| `assets/wind.js` | The wind section: the month chart’s tooltips, Scotland’s bars and the four-day replay map. The section reads fine without it |
| `tools/weather/` | The section “What the wind allowed”: weather model v1’s expected output against what the farms made, month by month, as fleet totals, from the record’s sealed preview (`build.py`, which writes `months.json` beside it) |
| `assets/wind.json` | The replay’s data: the fleet and groups of at least three farms, written by `tools/wind/` |
| `assets/fonts/` | Archivo and Martian Mono, served from this site so no visitor data goes to a font CDN. Both under the SIL Open Font License (the `OFL-*.txt` files) |
| `404.html` | The page GitHub Pages shows for an address that does not exist |
| `favicon.svg`, `og.png` | The browser-tab icon and the image shown when the link is shared. `og.png` is drawn from `tools/og/og.html`: edit it and run `node tools/og/render.js` (needs Playwright) |
| `CNAME` | Tells GitHub Pages the site's domain: `losenergy.eu` |
| `robots.txt`, `sitemap.xml` | For search engines |
| `.nojekyll` | Tells GitHub Pages to publish the files as they are |

No build step and no cookies. One third-party request: Cloudflare Web Analytics, which counts visits without cookies (the snippet at the end of each page).

The map's country shapes are from Natural Earth (public domain). The map is static SVG written by `tools/map/` (see its README); run it again when what we read in a country changes.

The wind section, its numbers, its month chart and its replay map, is written by `tools/wind/` (see its README) from group-level figures that our private record writes; run it each month.

## Preview on your own computer

Fonts do not load from a file opened by double-click, so serve the folder:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Keeping it true

Every number on the site comes from the ledger or a company's own report.
When a report is scored, update:

1. `tools/record/calls.json`: set the call's `"status": "scored"` with its figures (ours, theirs, the error and the two baselines), move `"as_of"`, and run `python3 tools/record/build_timeline.py`. It rewrites the timeline between `<!-- record:start -->` and `<!-- record:end -->` in `index.html`; the newest scored call is the one shown first.
2. `index.html`, the hero's "Median error, calls scored so far" line, when a call is scored: the median of every scored call's error, and how many beat the seasonal normal.
3. `data/index.html`, "The record": the registration table (add the value of the estimate that was sealed), its "As of" date, and the seal-by calendar when a company announces its date.

4. Each month, `tools/wind/`: the year's numbers, the month chart and the replay all come from `tools/wind/groups.json`. The hero's capacity line comes from its `fleet.mw`.

5. `tools/weather/`, when the record seals new figures for weather model v1 (its check, scored on 15 February 2027, then its test): `python3 tools/weather/build.py --preview <the sealed file> --leave-out "<the farms read from Nord Pool>"` (the script says why; `none` once Nord Pool has agreed in writing), then update the side panel's dates if they have passed, and the data page's "Weather model v1" table.

Never put a sealed estimate's number on the site before the company has reported.

When what we read in a country changes (a new country read plant by plant, a new farm count), update `tools/map/coverage.json`, run the map tool, and update the matching lines on the data page ("Country by country", "Company by company") and step 3 of "How it works".

## What the site shows, and what it never shows

The site shows counts and totals: how many farms we read in a country, how often, what it feeds, totals over the whole British fleet, weather model v1's totals over every farm with a weather curve or over groups of at least three farms in which no farm is more than 60% of the group's capacity or output. It never shows single plants, their owners, or any person's name, and never data whose licence does not allow it to be shown. Plant-level data from Ireland's market operator and Denmark's energy agency is named only as counts until their terms are settled.
