# NSUT Pulse

[Open the dashboard](https://aryansahuug25-ux.github.io/ANUSUT-RESULTS/)

The dashboard covers NSUT graduating classes 2026–2029. Select a class, result type and branch to view the distribution and score rankings. Branch links include the class and term. Ties share a competition rank. The percentile includes everyone at or below the selected score.

## Live student results

Choose **Class ranks** or open a branch to see names, roll numbers, CGPA and semester results. The homepage searches across the selected class. A full roll number can also identify its graduating class. A single match opens the report directly. Select a name from multiple matches to see the report. Searches and reports stay inside NSUT Pulse.

Reports compare each available SGPA with its branch median, identify the highest semester and show the change between the last two graded terms. The comparison uses the snapshot date shown on the report. If the source branch code is ambiguous, the report omits the comparison. **Print / Save PDF** opens the browser's print dialog.

The full list appears as one scrollable table. Scroll or use **Jump to row** to move directly to any position, including the last entry. Row numbers refer to positions, so students with tied ranks still have separate rows. The browser loads live details from [ResultHub NSUT](https://www.resulthubnsut.com/result) in groups of 20 as they come into view. It keeps visited rows in memory for the current list and clears them when you navigate away or run a new search. Submitted searches go to that provider. Score analysis and private rosters show all their rows immediately.

The four-year classes map to admission batches 2022–2025. The source uses UCG for GI in the earlier two classes and UGI thereafter. In the 2028 class, BS and BT both use UBT. Their live list is shared and their statistics are separate.

The result selector changes the displayed semester, summary cards and score analysis. The live table retains the provider’s CGPA ordering. The cards and analysis use a separate ResultHub Delhi snapshot. The two sources can differ in coverage, timing and student counts. The Find student button focuses the current search box.

## Optional private roster

Choose **Open roster → Choose files & remember** on your personal device. Select one or more authorized class files in CSV, TSV or ResultHub Delhi NSUT format (Webpage, HTML only). The app reads the files locally as text. It does not run saved scripts or upload the roster. The next time you open a branch in that browser profile, names, roll numbers and grades load automatically.

**Add or update** lets you replace individual graduating classes while keeping other years. A saved roster is a snapshot. Remember a more recent copy to update its grades. **Forget all** removes every saved roster from the browser and clears the current view. Source files stay on your device.

The browser stores normalized grades and identifiers in IndexedDB using AES-GCM. The key stays in the same browser profile for automatic reopening. Anyone using that profile or code with access to the same site origin can access the data. Only use this option on a trusted private device. Browser storage can be cleared or evicted. Use **Choose files for this tab only** for temporary access. Temporary files do not change saved classes. Never put a roster in this repository.

Use [the CSV header](roster-template.csv) with a row per student. Year is the graduating class and defaults to the current selection if omitted. Supply Branch, Name, Roll No and at least one grade column. Grades are on a 0–10 scale. Leave missing values blank. The CSV reader rejects duplicate roll numbers within a class. Saved pages can contain repeated roll numbers, which remain separate and are flagged.

An imported class uses only its own grades and disables the external leaderboard for that class. Select a branch, search by name or roll number, and select any student to see all available grades. Missing scores have no rank. Other classes still use public data. Sharing a branch URL shares only the class, term and branch.

## Publishing

GitHub Actions refreshes the public summary statistics on pushes to main and Mondays at 01:17 UTC (06:47 IST). A manual run is available under Actions → Update NSUT Pulse. To use the repository snapshot during a source outage, select the snapshot checkbox. The workflow publishes the dashboard, the empty roster template and public score frequencies. Scheduled refreshes do not commit data to main or update private rosters.

The build checks the public class pages, rejects unexpected formats or drops in coverage, and validates all counts, ranges and medians. A failed build leaves the previous deployment in place. Review the workflow log if the date on the dashboard stops advancing. The source's missing value marker, withheld grades and malformed entries are ignored. Numeric zero grades count.

## Local development

Open index.html directly. The checked-in snapshot works offline. Run the following with Node 24 or later, curl and Chrome available.

```sh
node refresh.mjs
node validate.mjs
node test-roster.cjs
node test-leaderboard.cjs
npm install --no-save --ignore-scripts playwright-core
node verify.cjs
node verify-private.cjs
node verify-remember.cjs
node verify-live.cjs
```

All browser tests accept the published site URL as their first argument. The dashboard and private tests use a simulated lookup and synthetic records. The persistence test starts a temporary Chrome profile twice and checks restoration, updates and removal. The optional live test checks filters and field presence on two real ResultHub NSUT pages without recording student data.

Built by Aryan Sahu. Independent project, unaffiliated with the university or the two results providers.
