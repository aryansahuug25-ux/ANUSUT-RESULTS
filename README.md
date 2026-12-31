# NSUT Pulse

[Open the dashboard](https://aryansahuug25-ux.github.io/ANUSUT-RESULTS/)

The dashboard covers NSUT graduating classes 2026–2029. Select a class, result type and branch to view the distribution and score rankings. Branch links include the class and term. Ties share a competition rank. The percentile includes everyone at or below the selected score.

The static files contain independent score frequencies for each branch and term. Each ranking expands those counts into one row per score occurrence. The site does not store names, roll numbers or linked transcripts. Find student opens the individual report on [ResultHub Delhi](https://www.resulthubdtu.com/Results) using the class and roll number entered by the visitor.

Select View named list to load the class page directly from ResultHub in an on-demand frame. Choose the branch inside the viewer because the source starts on Cumulative. Its full roster can include students without published scores. Use Open in new tab if the viewer is blocked.

## Publishing

GitHub Actions refreshes the published data on pushes to main and Mondays at 01:17 UTC (06:47 IST). A manual run is available under Actions → Update NSUT Pulse. To use the repository snapshot during a source outage, select the snapshot checkbox. Only index.html, app.js, pulse.svg, stats.js and style.css are published. Scheduled refreshes do not commit data to main.

The build checks the public class pages, rejects unexpected formats or drops in coverage, and validates all counts, ranges and medians. A failed build leaves the previous deployment in place. Review the workflow log if the date on the dashboard stops advancing. The source's missing value marker, withheld grades and malformed entries are ignored. Numeric zero grades count.

## Local development

Open index.html directly. The checked-in snapshot works offline. Run the following with Node 24 or later, curl and Chrome available.

```sh
node refresh.mjs
node validate.mjs
npm install --no-save --ignore-scripts playwright-core
node verify.cjs
```

The optional browser test accepts the published site URL as its first argument. It uses a simulated student lookup to avoid sending a test identifier.

Built by Aryan Sahu. Independent project, unaffiliated with the university or ResultHub Delhi.
