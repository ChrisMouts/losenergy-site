# The wind section

The home page's section "What the farms metered this year, and what they were paid not to" (the year's numbers, the month-by-month chart, Scotland's part and the four-day replay map) is written by this tool. A visitor's browser loads `assets/wind.js` and `assets/wind.json`, never anything from here.

## The rule that keeps single farms out

The section shows the whole fleet, or groups of farms. `groups.py` builds the groups:

- every group holds at least three farms;
- no farm is more than 60% of its group's capacity, of its output over the four replayed days, or of its output from 1 January to 30 November;
- a group that breaks the rule is merged into the nearest group (offshore with offshore, onshore with onshore, unless the other kind is much nearer) until every group keeps it.

The map draws a group at the capacity-weighted geometric median of its farms, rounded to 0.05°, with one dot for every 20 MW of its capacity: offshore groups light the sea, onshore groups the land. Groups are named after places, never after farms (`LABELS` in `build.js`; the build stops if two groups would take one name).

## Run it

1. On the machine that holds the private record (the power-nowcast repository, after `scripts/gb_fleet.py` has written the lines for the period):

   ```bash
   python3 tools/wind/groups.py --root ~/Desktop/power-nowcast --out tools/wind/groups.json
   ```

   It writes only group-level series and fleet totals.

2. Then, here:

   ```bash
   cd tools/wind
   npm install
   node build.js
   ```

   It writes `../../assets/wind.json` and puts the section's static parts into `../../index.html` between `<!-- wind:start -->` and `<!-- wind:end -->`.

3. Look at the page (`python3 -m http.server 8000` from the site folder) before committing.

## When to run it

Each month, when the record's period moves on, or to replay other days (`DAYS` in `groups.py`). Keep the hero's capacity line, and the one under "Britain's wind farms, one by one", in step with `fleet.mw` in `groups.json`.

## Sources

Metered output and turn-downs: Elexon's settlement data and Balancing Mechanism acceptances (BSC Open Data Licence). Farm places: the Department for Energy Security and Net Zero's Renewable Energy Planning Database (Open Government Licence v3.0); Dogger Bank A and B are placed at their array areas from public notices, since the database gives one point for the whole Dogger Bank zone. Country shapes: Natural Earth 1:10m (public domain), via `world-atlas`.
