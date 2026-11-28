"""Rebuild the RiTA 2026 explorer from the public PaperCept programme."""

import csv
import json
import re
from collections import Counter
from datetime import date
from pathlib import Path
from urllib.parse import urljoin
from urllib.request import urlopen

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent
BASE = "https://ras.papercept.net/conferences/conferences/RITA26/program/"
GLANCE = BASE + "RITA26_ProgramAtAGlanceWeb.html"
AUTHOR_INDEX = BASE + "RITA26_AuthorIndexWeb.html"
KEYWORD_INDEX = BASE + "RITA26_KeywordIndexWeb.html"
ORGANIZER_PROGRAMME = "https://icrita.org/program-at-a-glance/"
SPEAKER_SOURCES = {"Plenary": "https://icrita.org/plenary-speakers/",
                   "Invited": "https://icrita.org/invited-speakers/"}
DATES = [f"2026-12-0{day}" for day in (2, 3, 4)]
SPEAKER_PAGES = [
    ("2026-12-02", "13:40", "14:40", "Plenary", "Aaron Young", "Georgia Tech",
     "Towards Task and Device Agnostic Controllers for Wearable Robotic Systems by Leveraging Foundational Movement Models"),
    ("2026-12-03", "09:30", "10:00", "Invited", "Chen Lyu", "Nanyang Technological University",
     "Human-Centric Physical AI and Robotics"),
    ("2026-12-03", "13:00", "14:00", "Plenary", "Hae-Won Park", "KAIST",
     "Dynamics and Contact in the Age of Data: From Model-Based Control to Learning for Legged Robots"),
    ("2026-12-04", "09:30", "10:00", "Invited", "Giseop Kim", "DGIST",
     "Toward Efficient, Scalable, and Human-Like Robot Navigation Intelligence"),
]
ALIASES = {
    "korea advanced institute of science and technology": "KAIST",
    "korea advanced institute of science and technology (kaist)": "KAIST",
    "korea advanced institute of science and technology, kaist": "KAIST",
    "kaist (korea advanced institute of science and technology)": "KAIST",
    "school of electrical engineering, kaist": "KAIST",
    "department of ai systems, kaist": "KAIST",
    "gwangju institute of science and technology (gist)": "GIST",
    "gwangju institute of science and technology(gist)": "GIST",
    "gwangju institute of science and technology": "GIST",
    "gwaungju institute of science and technology(gist)": "GIST",
    "gwang-ju institute of science and technology": "GIST",
    "gist(gwangju institute of science and technology)": "GIST",
    "daegu gyeongbuk institute of science and technology (dgist)": "DGIST",
    "daegu gyeongbuk institute of science and technology": "DGIST",
    "seoul national university (snu)": "Seoul National University",
    "korea institute of science and technology (kist)": "KIST",
    "korea institute of science and technology": "KIST",
    "electronics and telecommunications research institute": "ETRI",
    "korea institute of machinery and materials (kimm)": "KIMM",
    "korea institute of machinery & materials": "KIMM",
    "korea institue of machinery & materials": "KIMM",
    "kitech(korea institute of industrial technology)": "KITECH",
    "korea institute of industrial technology": "KITECH",
    "ulsan national institute of science and technology (unist)": "UNIST",
    "ulsan national institute of science and technology": "UNIST",
    "ulsan national institute of science & technology": "UNIST",
    "pohang university of science and technology (postech)": "POSTECH",
    "pohang university of science and technology": "POSTECH",
    "nus": "National University of Singapore",
    "california state university, northridge, ca, us": "California State University, Northridge",
    "rutgers, the state university of new jersey": "Rutgers University",
    "luleå tekniska universitet": "Luleå University of Technology",
    "instituto superior técnico - institute for systems and robotics": "Instituto Superior Técnico",
}


def read(url):
    with urlopen(url, timeout=30) as response:
        return BeautifulSoup(response.read(), "html.parser")


def text(node):
    return " ".join(node.get_text(" ", strip=True).split())


def parse_day(day, day_url):
    day_page = read(day_url)
    sessions, papers = [], []
    for table in day_page.select("table.trk"):
        heads = table.select("tr.sHdr")
        if not heads:
            continue
        anchor = heads[0].select_one("a[name]")
        code, metadata = text(heads[0].find("td")).split(maxsplit=1)
        kind, room, start, end = re.fullmatch(
            r"(.*?), (.*), (\d\d:\d\d) - (\d\d:\d\d)", metadata
        ).groups()
        session = dict(id=code, date=day, room=room, start=start, end=end,
                       type={"Regular Session": "Oral", "Poster Session": "Poster"}[kind],
                       title=text(heads[1].find("td")), source=day_url + "#" + anchor["name"])
        sessions.append(session)
        for header in table.select("tr.pHdr"):
            key = header["data-paper-anchor"]
            start, end, slot = re.fullmatch(r"(\d\d:\d\d)-(\d\d:\d\d), Paper (\S+)",
                                            text(header.select_one("a[name]"))).groups()
            nodes = table.select(f'tr[data-paper-anchor="{key}"]')
            block = BeautifulSoup("".join(map(str, nodes)), "html.parser")
            authors = []
            for row in block.select("tr.author-row"):
                name, affiliation = row.find_all("td", recursive=False)
                a = name.select_one("a[href]")
                label = text(affiliation)
                authors.append(dict(id=a["href"].split("#")[-1], name=text(a), affiliation=label,
                                    institution=ALIASES.get(label.casefold(), label)))
            papers.append(dict(id=slot, title=text(block.select_one(".pTtl a")), session=code,
                               start=start, end=end, authors=authors, source=day_url + "#" + key,
                               keywords=list(dict.fromkeys(text(a) for a in block.select('a[href*="KeywordIndexWeb.html#"]')))))
    return sessions, papers


def indexed_slots(page):
    return {label for a in page.select('a[href*="ContentListWeb_"][href*="#"]')
            if re.fullmatch(r"[A-Z0-9]+\.\d+", label := text(a))}


def build():
    overview = read(GLANCE)
    updated = next(word for word in overview.stripped_strings if word.startswith("Last updated on "))
    session_pages = list(dict.fromkeys(a["href"] for a in overview.select('a[href*="ContentListWeb_"]') if "#" not in a["href"]))
    sessions, papers = [], []
    for day, page in zip(DATES, session_pages, strict=True):
        day_sessions, day_papers = parse_day(day, urljoin(BASE, page))
        sessions.extend(day_sessions)
        papers.extend(day_papers)

    slots = {p["id"] for p in papers}
    assert len(slots) == len(papers) and len({s["id"] for s in sessions}) == len(sessions)
    assert all(p["authors"] and p["title"] and p["session"] in {s["id"] for s in sessions} for p in papers)
    assert indexed_slots(read(AUTHOR_INDEX)) == slots
    assert indexed_slots(read(KEYWORD_INDEX)) == {p["id"] for p in papers if p["keywords"]}
    events = [dict(date=day, start=start, end=end, type=kind, title=title, name=name,
                   institution=institution, room="Science Hall", source=SPEAKER_SOURCES[kind])
              for day, start, end, kind, name, institution, title in SPEAKER_PAGES]
    return dict(dates=DATES, source=GLANCE, authors=AUTHOR_INDEX, keywords=KEYWORD_INDEX,
                organizerProgramme=ORGANIZER_PROGRAMME, sourceNote=updated, retrieved=str(date.today()),
                papers=papers, sessions=sessions, events=events)


def csv_cell(value):
    return "'" + value if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


def write(data):
    (ROOT / "data.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    by_id = {s["id"]: s for s in data["sessions"]}
    with (ROOT / "papers.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(("ID", "Title", "Date", "Start (KST)", "End (KST)", "Format", "Session", "Room",
                         "Authors", "Affiliations", "Keywords", "Official programme"))
        for paper in data["papers"]:
            s = by_id[paper["session"]]
            row = (paper["id"], paper["title"], s["date"], paper["start"], paper["end"], s["type"],
                   s["title"], s["room"], "; ".join(a["name"] for a in paper["authors"]),
                   "; ".join(dict.fromkeys(a["affiliation"] for a in paper["authors"])),
                   "; ".join(paper["keywords"]), paper["source"])
            writer.writerow(map(csv_cell, row))
    print(len(data["papers"]), "papers;", len(data["sessions"]), "sessions;", len(data["events"]), "talks;",
          Counter(by_id[p["session"]]["type"] for p in data["papers"]))


if __name__ == "__main__":
    write(build())
