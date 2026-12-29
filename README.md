# losenergy.eu

The LosEnergy website: five static pages, served by GitHub Pages at https://losenergy.eu. The wind farms come first; the company forecasts have a page of their own.

## What is here

| File | What it is |
| --- | --- |
| `index.html` | The home page, in this order: the hero, what the monthly file holds, Britain’s wind farms in 2026 with the four-day replay map, what the wind allowed, how it works, who it is for, the team, contact |
| `data/index.html` | The data page, at `/data/`: what we hold for each wind farm and what we cannot see, the monthly file column by column, the weather model and its tests, the sources, and a pointer to the company forecasts |
| `forecasts/index.html` | The company forecasts, at `/forecasts/`: the timeline, every registration, how a call is scored, the receipts, the method, the map of how closely we see each country, coverage by country and by company, the files, the sources |
| `register/index.html` | How to check the public register, at `/register/` |
| `privacy/index.html` | What we keep about people, at `/privacy/` |
| `assets/site.css` | The styles every page shares |
| `assets/site.js` | The farm’s month on the home page, the steps’ drawing, the counting numbers, and on the forecasts page the timeline, the map and the receipt. The pages read fine without it |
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

Every number on the site comes from our private record, a sealed file or a company's own report.

Each month:

1. `tools/wind/`: the year's numbers, the month chart and the replay all come from `tools/wind/groups.json`. The hero's capacity line comes from its `fleet.mw`.
2. `tools/weather/`, when the record seals new figures for weather model v1 (its check, scored on 15 February 2027, then its test): `python3 tools/weather/build.py --preview <the sealed file> --leave-out "<the farms read from Nord Pool>"` (the script says why; `none` once Nord Pool has agreed in writing), then update the side panel's dates if they have passed, and the data page's "Weather model v1" table.
3. `data/index.html`, "The file": its columns are the monthly workbook's. When the workbook gains or loses one, change it here too.

When a company estimate is scored, on `forecasts/index.html`:

1. `tools/record/calls.json`: set the call's `"status": "scored"` with its figures (ours, theirs, the error and the two baselines), move `"as_of"`, and run `python3 tools/record/build_timeline.py`. It rewrites the timeline between `<!-- record:start -->` and `<!-- record:end -->`; the newest scored call is the one shown first.
2. "Every registration": the table (add the value of the estimate that was sealed), its "As of" date, and the seal-by calendar when a company announces its date.

Never put a sealed estimate's number on the site before the company has reported.

When what we read in a country changes (a new country read plant by plant, a new farm count), update `tools/map/coverage.json`, run the map tool, and update the matching lines on the forecasts page ("Country by country", "Companies on the public record") and step 3 of its method.

## What the site shows, and what it never shows

The site shows counts and totals: how many farms we read in a country, how often, what it feeds, totals over the whole British fleet, weather model v1's totals over every farm with a weather curve or over groups of at least three farms in which no farm is more than 60% of the group's capacity or output. It never shows a single plant's output, its owners' figures, or the name of a person who owns one, and never data whose licence does not allow it to be shown. Plant-level data from Ireland's market operator and Denmark's energy agency is named only as counts until their terms are settled.
