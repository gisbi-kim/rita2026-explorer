# RiTA 2026 Paper & Programme Explorer

[Open the Explorer](https://gisbi-kim.github.io/rita2026-explorer/) · [Conference Explorers](https://gisbi-kim.github.io/conference-explorers/)

Browse 101 programme papers, 7 technical sessions and 4 plenary or invited talks in Daejeon, Republic of Korea, on 2–4 December 2026. Search titles, authors, affiliations, keywords or programme codes. Use the schedule or charts to filter papers, keep a local shortlist, or download the paper index as CSV.

## Sources and coverage

- [PaperCept programme](https://ras.papercept.net/conferences/conferences/RITA26/program/RITA26_ProgramAtAGlanceWeb.html), including three daily pages plus the author and keyword indexes. The 28 November 2026 edition is tentative.
- The organizer’s public programme gives the times for the four featured talks. The [programme overview](https://icrita.org/program-at-a-glance/), [plenary speakers](https://icrita.org/plenary-speakers/), and [invited speakers](https://icrita.org/invited-speakers/) give further details.
- The index contains 30 oral papers, 71 posters and 203 unique PaperCept author identifiers. Keyword counts use the official per-paper keywords. Each institution is counted once per paper. `build_data.py` records the reviewed affiliation aliases and preserves the original affiliation label on each author row. The snapshot describes scheduled programme entries. Conference acceptance and attendance figures are outside its coverage.
- Paper links open the public PaperCept programme entries. The full proceedings are included in [paid conference registration](https://icrita.org/registration-fee/).
- Keep the public site and its exports limited to programme metadata. Keep proceedings PDFs, full paper text, access credentials, and private download links outside the site and repository. Use the conference’s registration and distribution process for attendee access.
- Saved papers stay in browser local storage.

## Rebuild and preview

```text
python -m pip install beautifulsoup4
python build_data.py
python -m http.server 8000
```

Open `http://localhost:8000/` from the repository root. The build downloads the public HTML, cross-checks paper IDs against the author and keyword indexes, and writes `data.json` and `papers.csv`. Check the four talk entries against the organizer’s programme when refreshing the snapshot.

GitHub Pages serves the root of `main`. The explorer uses plain HTML, CSS and JavaScript with no runtime packages.
