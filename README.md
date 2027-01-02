# NSUT Pulse

[Open the dashboard](https://aryansahuug25-ux.github.io/ANUSUT-RESULTS/)

The dashboard covers NSUT graduating classes 2026–2029. Select a class, result type and branch to view the distribution and score rankings. Branch links include the class and term. Ties share a competition rank. The percentile includes everyone at or below the selected score.

## Gazette student results

NSUT Pulse opens on calculated CGPA and preloads the selected graduating year in one request. Both branches and **Class ranks** show all semester grades alongside CGPA by default. Branch rank and class rank appear side by side in both views. Both use the selected score and stay fixed during searches. Switch to **Compact view** for a shorter table.

Select a student to see their CGPA branch and class ranks at the top of the report and both ranks beside each semester’s SGPA. The report uses the full graduating class already in memory, even when opened from a branch or a search. A dash indicates a missing grade or an unavailable rank.

Green ↑ and red ↓ show places gained and lost in SGPA rankings since the immediately preceding semester. Both result tables show these changes under each rank. In CGPA view the numbers are overall ranks and the arrows compare the latest two semesters, labelled in the headers. Selecting a semester compares it with the preceding one. **Same** means an unchanged rank. No comparison appears for the first semester or when either rank is missing.

The **Calculated CGPA** view divides the total credit points by the registered credits across graded regular semesters. It uses the printed totals before rounding the result to two decimals. This estimate may differ from the university's final credit selection, backlogs and later revisions. **Partial** marks a result with missing or ungraded semesters. A missing result stays blank. Published zeros remain zeros. Calculated rankings include partial averages.

A history combines the same roll number and normalized name only. Conflicting names remain separate. Repeated entries in one report stay visible in that semester but count once in a history. BT and BS share UBT in the 2028 gazettes.

## University results

The [NSUT notice archive](https://www.imsnsit.org/imsnsit/notifications.php) links to the [odd](https://drive.google.com/drive/folders/1iKC7MmqTNtkuolF7QEgvbkmyiEa-vTtI) and [even](https://drive.google.com/drive/folders/1EyfhaXMA1ot3V3mSI205KQnv1LHBFYMK) folders for 2025–26. The source file IDs for the 20 regular B.Tech reports are in `gazettes.json`.

The parser checks the intake, branch, score range and agreement with the printed credit points and credits. Seventeen reports include a text layer. In three 2024–25 reports, the PDF stores letters as paths. `outlines.py` reads the path commands and printed coordinates. The name field ends before the parent's line. Unknown student cells or inconsistent scores stop the refresh.

The [reader](https://nsut-pulse-gazette-aryan.sappylapel128.chatgpt.site) keeps a private cache of the selected public result fields. The dashboard makes the displayed records accessible to visitors. The build only writes anonymous totals, score counts, page locations and whole-cohort checksums into the GitHub Pages artifact. No PDFs or named results belong in Git, Actions artifacts or Actions caches. The weekly refresh computes the new checksums from the gazettes. `warm_history.py` skips unchanged versions and recreates changed histories from the public reports. The reader accepts only content matching the published checksum for that graduating year. The browser checks the same checksum before using a history.

If a history is unavailable, the reader can still serve supported individual gazette editions. The last fallback is the live ResultHub NSUT service, which is slower and may cover different students. Use `node verify-gazette.cjs --public --all` to test the live dashboard in Chrome with Playwright Core. The integration test records counts and timings only.

## Optional private roster

Choose **Open roster → Choose files & remember** on your personal device. Select one or more authorized class files in CSV, TSV or ResultHub Delhi NSUT format (Webpage, HTML only). The app reads the files locally as text. It does not run saved scripts or upload the roster. The next time you open a branch in that browser profile, names, roll numbers and grades load automatically.

**Add or update** lets you replace individual graduating classes while keeping other years. A saved roster is a snapshot. Remember a more recent copy to update its grades. **Forget all** removes every saved roster from the browser and clears the current view. Source files stay on your device.

The browser stores normalized grades and identifiers in IndexedDB using AES-GCM. The key stays in the same browser profile for automatic reopening. Anyone using that profile or code with access to the same site origin can access the data. Only use this option on a trusted private device. Browser storage can be cleared or evicted. Use **Choose files for this tab only** for temporary access. Temporary files do not change saved classes. Never put a roster in this repository.

Use [the CSV header](roster-template.csv) with a row per student. Year is the graduating class and defaults to the current selection if omitted. Supply Branch, Name, Roll No and at least one grade column. Grades are on a 0–10 scale. Leave missing values blank. The CSV reader rejects duplicate roll numbers within a class. Saved pages can contain repeated roll numbers, which remain separate and are flagged.

An imported class uses only its own grades and disables the external leaderboard for that class. Select a branch, search by name or roll number, and select any student to see all available grades. Missing scores have no rank. Other classes still use public data. Sharing a branch URL shares only the class, term and branch.

## Publishing

GitHub Actions refreshes the anonymous results on pushes to main and Mondays at 01:17 UTC (06:47 IST). A manual run is available under Actions → Update NSUT Pulse. The snapshot checkbox uses the checked-in statistics and skips all external feeds. Scheduled refreshes do not commit data to main or update private rosters.

The build writes the anonymous results to `results.sqlite`. The `snapshot` table records the refresh date, `summary` stores each branch's count and range, `frequency` stores counts at each score and `gazette` identifies university reports. Term zero denotes calculated CGPA. The build reads these tables to generate the compact browser index. The dashboard never needs to download SQLite or query a server for the initial rankings.

The build checks the public class pages, rejects unexpected formats or drops in coverage, and validates all counts, ranges and medians. A failed build leaves the previous deployment in place. Review the workflow log if the date on the dashboard stops advancing. The source's missing value marker, withheld grades and malformed entries are ignored. Numeric zero grades count.

### Optional authorized student feed

This importer is disabled by default. It requires permission for automated retrieval and public distribution of the individual records as downloadable class files. [ResultHub NSUT's terms](https://www.resulthubnsut.com/terms) ask for prior permission. Its [contact page](https://www.resulthubnsut.com/contact) lists the results and API maintainer.

Only for an approved source, configure the Actions secret `APPROVED_RESULTS_URL` with a complete HTTPS JSON feed and set the Actions variable `PUBLIC_RESULTS_APPROVED` to `true`. The importer expects version 1 with a `classes` array. Each class contains a graduating `year`, a `total` and the complete `data` array. See the synthetic example in `test-database.mjs`. The paginated website endpoint is not a complete feed.

The importer validates the complete feed, computes tied ranks in a separate in-memory SQLite database and exports only the display fields for each approved class. The dashboard preloads the selected class in a single same-origin request. All public branches, reports and searches for that class then work locally. No named data is added to `results.sqlite`. To remove approved files, disable the variable and run a fresh deployment. A manual snapshot run also excludes all class files.

## Local development

Open index.html directly for the offline baseline. The published version includes the university data from the database build. To refresh the gazettes locally, install PyMuPDF 1.26.7 with Python 3.12 and run `python gazette.py` before building the database. Use `python gazette.py --discover-only` to check the notice board without downloading reports. Run the following with Node 24 or later, curl and Chrome available.

```sh
node refresh.mjs
node validate.mjs
node test-database.mjs
node database.mjs
node validate.mjs dist/stats.js
node test-roster.cjs
node test-leaderboard.cjs
npm install --no-save --ignore-scripts playwright-core
node test-database.mjs --browser
node verify.cjs
node verify-private.cjs
node verify-remember.cjs
node verify-live.cjs
```

Use `node verify-gazette.cjs --public --all` for the hosted histories. The legacy browser tests accept a site URL as their first argument. The dashboard test checks every field before scrolling in a simulated class of 2,112 and a branch of 87. It covers out-of-order pages, concurrency, retries, instant reuse and cache expiry. The private tests use synthetic records. The persistence test starts a temporary Chrome profile twice and checks restoration, updates and removal. The optional live test measures first and repeat opens of a small multi-page branch and checks a single lookup without recording student data.

Built by Aryan Sahu. Independent project, unaffiliated with the university or the two results providers.
