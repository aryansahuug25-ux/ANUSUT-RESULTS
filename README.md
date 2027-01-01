# NSUT Pulse

[Open the dashboard](https://aryansahuug25-ux.github.io/ANUSUT-RESULTS/)

The dashboard covers NSUT graduating classes 2026–2029. Select a class, result type and branch to view the distribution and score rankings. Branch links include the class and term. Ties share a competition rank. The percentile includes everyone at or below the selected score.

## Gazette student results

The default opens the latest indexed semester for your selected year. The dashboard requests its university report while you browse the branches. It loads the entire list in one response, including ungraded entries. Click a branch or **Class ranks** to display all rows. Searching, jumping to a row and changing branches use the loaded class in memory. The table ranks graded rows by SGPA. Percentiles include ties. Repeated rolls remain separate and are flagged.

The [gazette reader](https://nsut-pulse-gazette-aryan.sappylapel128.chatgpt.site) checks the corresponding public page index on each request. It verifies the university PDF byte ranges against the page checksums and caches just the printed student name, roll number and SGPA cells in a private object per edition. A changed index refreshes the cached edition. The original PDFs and parent names are excluded. The dashboard decodes those cells and checks the class total and every branch's score counts. The public dashboard exposes these selected student details to anyone using it. The cache is private storage, not access control for the displayed student records.

The GitHub project stores anonymous page positions and checksums in `layouts/`. Never commit a PDF or a named roster. After publication the workflow requests each indexed edition with HEAD to prepare the cache. Select a student to view the gazette grade. **Load CGPA and semester history** uses an exact verified ResultHub match and keeps the selected gazette grade. Run `node verify-gazette.cjs --public --all` with Playwright Core and Chrome for full integration checks.

## CGPA and fallback student lists

Select **Cumulative CGPA** for ResultHub rankings. The same service is used if an edition lacks a verified text layer or the reader is unavailable. The homepage searches across the selected class. A full roll number can also identify its graduating class. A single match opens the report directly. Select a name from multiple matches to see the report. Searches and reports stay inside NSUT Pulse.

Reports compare each available SGPA with its branch median, identify the highest semester and show the change between the last two graded terms. The comparison uses the snapshot date shown on the report. If the source branch code is ambiguous, the report omits the comparison. **Print / Save PDF** opens the browser's print dialog.

Opening a branch or **Class ranks** immediately shows the anonymous score rankings from the latest snapshot. A separate progress bar tracks student details. Once the complete live list arrives it replaces the preview. The two sources may cover different students. The dashboard never matches a name to an anonymous score by position. **Jump to row** uses positions so tied students still have separate rows.

[ResultHub NSUT](https://www.resulthubnsut.com/result) serves 20 records per request. The first page gives the total. The browser then requests up to three pages at once for that selection and restores rank order before displaying them. The first visit to a full class still depends on the provider and your connection. Switching to another tab or **Score analysis** pauses new requests. Returning resumes them. If a request fails, **Retry** fetches only the missing pages. If the total changes, retrying starts a fresh list.

The browser keeps complete lists in this tab for up to five minutes, subject to the provider’s cache instructions. Opening a recent list, searching it or changing the semester works locally. Once you load **Class ranks**, its branches also open locally. The dashboard uses the class ordering and ties to calculate ranks within each branch. The live percentile follows the provider’s rounded calculation. Switching graduating years, entering a private roster or leaving the page clears these cached lists. Reload the page to request fresh data.

Searches without a complete list go directly to the provider. The dashboard never saves live student details to browser storage or GitHub Pages.

The four-year classes map to admission batches 2022–2025. The source uses UCG for GI in the earlier two classes and UGI thereafter. In the 2028 class, BS and BT both use UBT. Their live list is shared and their statistics are separate.

The result selector changes the displayed semester, summary cards and score analysis. The ResultHub table retains the provider’s CGPA ordering. An indicator under the cards identifies the source of the statistics. Counts can differ between the university reports and the live list. The Find student button focuses the current search box.

## University results

The [NSUT notice board](https://www.imsnsit.org/imsnsit/notifications.php) has an archive of gazette notices. The [odd](https://drive.google.com/drive/folders/1iKC7MmqTNtkuolF7QEgvbkmyiEa-vTtI) and [even](https://drive.google.com/drive/folders/1EyfhaXMA1ot3V3mSI205KQnv1LHBFYMK) semester folders contain the regular B.Tech reports for 2025–26. The file identifiers for classes 2026–2029 are in `gazettes.json`.

The weekly job and a normal manual run check the university notices for new gazettes, follow the B.Tech folder, and parse the SGPA column in temporary files. The parser checks the semester header, admission year, program prefix, row alignment and score range. It excludes older intakes sitting exams alongside the current cohort, lateral-entry reports and ungraded entries. It emits counts by branch and score, the source file ID and anonymous page locations for the reader. No names, roll numbers, parents’ details or individual transcripts go into the SQLite file.

The initial release uses 17 machine-readable reports. The three scanned reports for the odd semester of 2024–25 use the existing ResultHub Delhi statistics. CGPA also uses ResultHub Delhi because the gazettes report semester grades. For the 2028 class, NSUT reports BT and BS together under UBT. The dashboard keeps that grouping for the gazette terms.

The database verifies all distributions before deployment. A missing previously verified semester stops publication. Code deployments restore the latest validated anonymous counts or use the checked-in `gazette-stats.json`. The snapshot option uses only the checked-in data.

## Optional private roster

Choose **Open roster → Choose files & remember** on your personal device. Select one or more authorized class files in CSV, TSV or ResultHub Delhi NSUT format (Webpage, HTML only). The app reads the files locally as text. It does not run saved scripts or upload the roster. The next time you open a branch in that browser profile, names, roll numbers and grades load automatically.

**Add or update** lets you replace individual graduating classes while keeping other years. A saved roster is a snapshot. Remember a more recent copy to update its grades. **Forget all** removes every saved roster from the browser and clears the current view. Source files stay on your device.

The browser stores normalized grades and identifiers in IndexedDB using AES-GCM. The key stays in the same browser profile for automatic reopening. Anyone using that profile or code with access to the same site origin can access the data. Only use this option on a trusted private device. Browser storage can be cleared or evicted. Use **Choose files for this tab only** for temporary access. Temporary files do not change saved classes. Never put a roster in this repository.

Use [the CSV header](roster-template.csv) with a row per student. Year is the graduating class and defaults to the current selection if omitted. Supply Branch, Name, Roll No and at least one grade column. Grades are on a 0–10 scale. Leave missing values blank. The CSV reader rejects duplicate roll numbers within a class. Saved pages can contain repeated roll numbers, which remain separate and are flagged.

An imported class uses only its own grades and disables the external leaderboard for that class. Select a branch, search by name or roll number, and select any student to see all available grades. Missing scores have no rank. Other classes still use public data. Sharing a branch URL shares only the class, term and branch.

## Publishing

GitHub Actions refreshes the anonymous results on pushes to main and Mondays at 01:17 UTC (06:47 IST). A manual run is available under Actions → Update NSUT Pulse. The snapshot checkbox uses the checked-in statistics and skips all external feeds. Scheduled refreshes do not commit data to main or update private rosters.

The build writes the anonymous results to `results.sqlite`. The `snapshot` table records the refresh date, `summary` stores each branch's count and range, `frequency` stores counts at each score and `gazette` identifies university reports. Term zero denotes cumulative CGPA. The build reads these tables to generate the compact browser index. The dashboard never needs to download SQLite or query a server for the initial rankings.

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

All browser tests accept the published site URL as their first argument. The dashboard test checks every field before scrolling in a simulated class of 2,112 and a branch of 87. It covers out-of-order pages, concurrency, retries, instant reuse and cache expiry. The private tests use synthetic records. The persistence test starts a temporary Chrome profile twice and checks restoration, updates and removal. The optional live test measures first and repeat opens of a small multi-page branch and checks a single lookup without recording student data.

Built by Aryan Sahu. Independent project, unaffiliated with the university or the two results providers.
