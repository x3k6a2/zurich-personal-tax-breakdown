# Zurich personal tax breakdown

Where Zurich income tax goes. Type in a gross annual salary and the page works
out the 2026 income tax owed to the Bund, the Kanton Zürich and the Stadt
Zürich, then splits each level's share across the functional areas of that
level's 2026 budget: education, social security, transport and the rest. A
worked example prices the proposals on each 2026 ballot at the same income.

**Live page:** https://x3k6a2.github.io/zurich-personal-tax-breakdown/

The page is static. It runs entirely in the browser, loads `data.json` from
this repository and makes no other request: no CDN, no web font, no analytics.

## What is here

This repository holds the built page only. It is published from a private
repository that holds the tax model, the data files with their sources, and
the test suite. Each release here names the source commit it was built from.

| file | what |
|---|---|
| `index.html` | the page |
| `model.js` | the tax model in the browser |
| `page.js` | the page's behaviour |
| `data.json` | tariffs, deductions, spending by functional area and ballots, as integers |
| `m3.css`, `style.css` | the style |
| `logos/` | the parties' logos, for the ballot section |

## Run it locally

```sh
git clone https://github.com/x3k6a2/zurich-personal-tax-breakdown.git
cd zurich-personal-tax-breakdown
python3 -m http.server 8000
```

Then open http://localhost:8000/. Opening `index.html` as a file shows only a
message that the page could not load its data, because the page fetches
`data.json` and a browser does not let a page opened from disk fetch another
file.

## Where the figures come from

- **Federal tax**: the Direct Federal Tax Act as indexed for 2026
  ([Fedlex](https://fedlex.data.admin.ch/filestore/fedlex.data.admin.ch/eli/cc/2025/579/20260101/de/pdf-a/fedlex-data-admin-ch-eli-cc-2025-579-20260101-de-pdf-a.pdf)).
- **Cantonal and municipal tax**: the Zurich Steuergesetz
  ([zh.ch](https://www.notes.zh.ch/appl/zhlex_r.nsf/WebView/A1B72A220CD6E747C1258DC4002A921E/$File/631.1_8.6.97_132.pdf))
  and the 2026 Steuerfüsse.
- **Social insurance deductions**: the federal social insurance figures for 2026
  ([BSV](https://www.bsv.admin.ch/dam/de/sd-web/GZplHByBJoFc/Internet_Masszahlenarticles_25_26_d.pdf)).
- **Federal spending**: the 2026 federal budget by function
  ([EFV open data](https://www.data.finance.admin.ch/static/assets/datasets/fs_dashboard/bund_fir_art_funk-e.xlsx)).
- **Cantonal spending**: the canton of Zurich's 2026 budget by function
  ([KEF 2027-2030](https://www.zh.ch/content/dam/zhweb/bilder-dokumente/themen/steuern-finanzen/kantonsfinanzen/konsolidierter-entwicklungs--und-finanzplan/kef/kef-2027/pdf/KEF_2027-2030.pdf)).
- **City spending**: the city of Zurich's 2026 budget by function
  ([stadt-zuerich.ch](https://www.stadt-zuerich.ch/content/dam/web/de/aktuell/publikationen/2025/budget/budget-2026-funktionale-gliederung.pdf)).
- **Ballot proposals and Parolen**: the official voting information and the
  canton's and city's open data on the parties' voting recommendations.

The page is an estimate for a single employed person resident in the city of
Zurich with no church membership and no wealth, as its assumptions section
says. It is not tax advice.

## Licence

The page, its scripts and its stylesheets are under the MIT licence
(`LICENSE`). The figures in `data.json` are public law and public budgets.

The party logos under `logos/` are not covered by that licence. Each comes
from Wikimedia Commons under the licence stated there:

- Alternative Liste: [Alternative_Linke_logo_without_text.svg](https://commons.wikimedia.org/wiki/File:Alternative_Linke_logo_without_text.svg), CC BY-SA 4.0
- Sozialdemokratische Partei: [Logo_der_Sozialdemokratischen_Partei_der_Schweiz_2009,_single.svg](https://commons.wikimedia.org/wiki/File:Logo_der_Sozialdemokratischen_Partei_der_Schweiz_2009,_single.svg), public domain
- Grüne Partei: [Green_Party_of_Switzerland_logo_(with_background).png](https://commons.wikimedia.org/wiki/File:Green_Party_of_Switzerland_logo_%28with_background%29.png), CC BY-SA 4.0
- Grünliberale Partei: [Logo_GLP.svg](https://commons.wikimedia.org/wiki/File:Logo_GLP.svg), CC0
- Evangelische Volkspartei: [EVP_Logo_Deutsch_300dpi.jpg](https://commons.wikimedia.org/wiki/File:EVP_Logo_Deutsch_300dpi.jpg), public domain
- Die Mitte: [DieMitte-logo.svg](https://commons.wikimedia.org/wiki/File:DieMitte-logo.svg), public domain
- FDP.Die Liberalen: [Logo_FDP_Die_Liberalen_de.svg](https://commons.wikimedia.org/wiki/File:Logo_FDP_Die_Liberalen_de.svg), public domain
- Schweizerische Volkspartei: [SVPS_Logo.svg](https://commons.wikimedia.org/wiki/File:SVPS_Logo.svg), public domain
- Eidgenössisch-Demokratische Union: [Logo_EDU_UDF.svg](https://commons.wikimedia.org/wiki/File:Logo_EDU_UDF.svg), public domain

The logos are the parties' marks and are shown to identify each party's
voting recommendation.
