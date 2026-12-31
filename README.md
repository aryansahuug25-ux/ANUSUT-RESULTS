# NSUT Pulse

[Open the dashboard](https://aryansahuug25-ux.github.io/ANUSUT-RESULTS/)

The dashboard covers NSUT graduating classes 2026–2029. Select a class, result type and branch to view the distribution and score rankings. Branch links include the class and term. Ties share a competition rank. The percentile includes everyone at or below the selected score.

The static files contain independent score frequencies for each branch and term. Each ranking expands those counts into one row per score occurrence. The site does not store names, roll numbers or linked transcripts. Find student opens the individual report on [ResultHub Delhi](https://www.resulthubdtu.com/Results) using the class and roll number entered by the visitor.

## Private roster

Choose **Open roster** and select a file you are authorized to use. You can open a saved ResultHub Delhi NSUT class page (Webpage, HTML only), CSV or TSV. The file is read as text in the browser. The dashboard does not run saved scripts, upload student records, or persist them in browser storage. A roster is available in the current tab until you clear it, replace the file, reload, close the tab or leave the page. Remove local copies separately when finished. Never put a roster in this repository.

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
```

Both browser tests accept the published site URL as their first argument. They use a simulated lookup and synthetic student records.

Built by Aryan Sahu. Independent project, unaffiliated with the university or ResultHub Delhi.
