# NSUT Pulse

[Open the dashboard](https://aryansahuug25-ux.github.io/ANUSUT-RESULTS/)

The dashboard covers NSUT graduating classes 2026–2029. Select a class, result type and branch to view the distribution and score rankings. Branch links include the class and term. Ties share a competition rank. The percentile includes everyone at or below the selected score.

The published files contain independent score frequencies for each branch and term. Each ranking expands those counts into one row per score occurrence. No names, roll numbers or linked transcripts are published. In public mode, Find student opens the individual report on [ResultHub Delhi](https://www.resulthubdtu.com/Results) using the class and roll number entered by the visitor.

## Private roster

Choose **Open roster → Choose files & remember** on your personal device. Select one or more authorized class files in CSV, TSV or ResultHub Delhi NSUT format (Webpage, HTML only). The app reads the files locally as text. It does not run saved scripts or upload the roster. The next time you open a branch in that browser profile, names, roll numbers and grades load automatically.

**Add or update** lets you replace individual graduating classes while keeping other years. A saved roster is a snapshot. Remember a more recent copy to update its grades. **Forget all** removes every saved roster from the browser and clears the current view. Source files stay on your device.

The browser stores normalized grades and identifiers in IndexedDB using AES-GCM. The key stays in the same browser profile for automatic reopening. Anyone using that profile or code with access to the same site origin can access the data. Only use this option on a trusted private device. Browser storage can be cleared or evicted. Use **Choose files for this tab only** for temporary access. Temporary files do not change saved classes. Never put a roster in this repository.

Use [the CSV header](roster-template.csv) with a row per student. Year is the graduating class and defaults to the current selection if omitted. Supply Branch, Name, Roll No and at least one grade column. Grades are on a 0–10 scale. Leave missing values blank. The CSV reader rejects duplicate roll numbers within a class. Saved pages can contain repeated roll numbers, which remain separate and are flagged.

The selected class uses only its imported grades. Select a branch, search by name or roll number, and select any student to see all available grades. Missing scores have no rank. Other classes still use public data. Sharing a branch URL shares only the class, term and branch.

## Publishing

GitHub Actions refreshes the public data on pushes to main and Mondays at 01:17 UTC (06:47 IST). A manual run is available under Actions → Update NSUT Pulse. To use the repository snapshot during a source outage, select the snapshot checkbox. The workflow publishes the dashboard, the empty roster template and public score frequencies. Scheduled refreshes do not commit data to main or update private rosters.

The build checks the public class pages, rejects unexpected formats or drops in coverage, and validates all counts, ranges and medians. A failed build leaves the previous deployment in place. Review the workflow log if the date on the dashboard stops advancing. The source's missing value marker, withheld grades and malformed entries are ignored. Numeric zero grades count.

## Local development

Open index.html directly. The checked-in snapshot works offline. Run the following with Node 24 or later, curl and Chrome available.

```sh
node refresh.mjs
node validate.mjs
node test-roster.cjs
npm install --no-save --ignore-scripts playwright-core
node verify.cjs
node verify-private.cjs
node verify-remember.cjs
```

All browser tests accept the published site URL as their first argument. They use a simulated lookup and synthetic student records. The persistence test starts a temporary Chrome profile twice and checks restoration, updates and removal.

Built by Aryan Sahu. Independent project, unaffiliated with the university or ResultHub Delhi.
