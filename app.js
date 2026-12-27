const $ = (selector) => document.querySelector(selector);
const storageKey = 'rita2026.saved';
const dayLabel = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const formatDay = (day) => dayLabel.format(new Date(day));
const normalize = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('en');

function element(tag, content = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function sourceLink(label, url) {
  const link = element('a', label, 'text-link');
  link.href = url;
  return link;
}

function addOption(select, label, value) {
  select.add(new Option(label, value));
}

function readSaved() {
  try {
    const values = JSON.parse(localStorage.getItem(storageKey));
    return new Set(Array.isArray(values) ? values : []);
  } catch {
    return new Set();
  }
}

function countPapers(papers, valuesForPaper) {
  const counts = new Map();
  for (const paper of papers) {
    for (const value of new Set(valuesForPaper(paper).filter(Boolean))) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
}

function drawBars(target, counts, onChoose) {
  for (const [label, count] of counts) {
    const button = element('button', '', 'bar-row');
    button.type = 'button';
    button.title = 'Filter by ' + label;
    button.append(element('span', label, 'bar-label'), element('span', String(count), 'bar-count'));
    const track = element('span', '', 'bar-track');
    track.setAttribute('aria-hidden', 'true');
    const bar = element('span', '', 'bar-fill');
    bar.style.width = (100 * count / counts[0][1]) + '%';
    track.append(bar);
    button.append(track);
    button.addEventListener('click', () => onChoose(label));
    target.append(button);
  }
}

function start(data, tldrs = {}) {
  const getTldr = (id) => {
    const v = tldrs[String(id)];
    if (!v) return '';
    return Array.isArray(v) ? (v[0] || v[1] || '') : String(v);
  };
  const getTldrSearch = (id) => {
    const v = tldrs[String(id)];
    if (!v) return '';
    return Array.isArray(v) ? v.join(' ') : String(v);
  };
  const form = $('#filters');
  const finder = $('#papers');
  const query = $('#query');
  const savedOnly = $('#saved-only');
  const resultList = $('#result-list');
  const institutionFilter = $('#institution-filter');
  const selects = Object.fromEntries(['day', 'format', 'keyword', 'session'].map((key) => [key, $('#' + key)]));
  const saved = readSaved();
  const sessionById = new Map(data.sessions.map((session) => [session.id, session]));
  const papers = data.papers.map((paper) => {
    const session = sessionById.get(paper.session);
    const authors = paper.authors.flatMap((author) => [author.name, author.affiliation, author.institution]);
    return {
      ...paper,
      date: session.date,
      format: session.type,
      room: session.room,
      searchable: normalize([paper.id, paper.title, getTldrSearch(paper.id), session.title, ...authors, ...paper.keywords].join(' ')),
    };
  });
  const keywords = countPapers(papers, (paper) => paper.keywords);
  const institutions = countPapers(papers, (paper) => paper.authors.map((author) => author.institution));
  const params = new URLSearchParams(location.search);
  let institution = institutions.some(([label]) => label === params.get('institution')) ? params.get('institution') : '';

  for (const day of data.dates) addOption(selects.day, formatDay(day), day);
  for (const [label] of [...keywords].sort(([a], [b]) => a.localeCompare(b))) addOption(selects.keyword, label, label);
  for (const { id, title } of data.sessions) addOption(selects.session, id + ' · ' + title, id);
  for (const [key, select] of Object.entries(selects)) {
    if ([...select.options].some((option) => option.value === params.get(key))) select.value = params.get(key);
  }
  query.value = params.get('q') ?? '';

  const stats = [
    [papers.length, 'Programme papers'],
    [papers.filter((paper) => paper.format === 'Oral').length, 'Oral papers'],
    [papers.filter((paper) => paper.format === 'Poster').length, 'Posters'],
    [new Set(papers.flatMap((paper) => paper.authors.map((author) => author.id))).size, 'Authors'],
  ];
  for (const [value, label] of stats) {
    const item = element('div', '', 'stat');
    item.append(element('strong', String(value)), element('span', label));
    $('#stats').append(item);
  }

  function clearControls() {
    query.value = '';
    savedOnly.checked = false;
    institution = '';
    for (const select of Object.values(selects)) select.value = '';
  }

  function filterFromOverview(key, value) {
    clearControls();
    if (key === 'institution') institution = value;
    if (key !== 'institution') selects[key].value = value;
    updateResults();
    finder.scrollIntoView();
    query.focus({ preventScroll: true });
  }

  function syncUrl() {
    if (location.protocol === 'file:') return;
    const url = new URL(location.href);
    const filters = { q: query.value.trim(), institution };
    for (const [key, select] of Object.entries(selects)) filters[key] = select.value;
    for (const [key, value] of Object.entries(filters)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    history.replaceState(null, '', url);
  }

  function paperCard(paper) {
    const item = element('article', '', 'paper panel');
    const main = element('div', '', 'paper-main');
    const meta = element('div', '', 'paper-meta');
    meta.append(
      element('span', paper.format, 'pill ' + paper.format.toLowerCase()),
      element('span', [paper.id, formatDay(paper.date), paper.start + '–' + paper.end].join(' · ')),
    );
    main.append(meta, element('h3', paper.title), element('p', paper.authors.map((author) => author.name).join('; '), 'authors'));
    const tv = tldrs[String(paper.id)];
    if (tv) {
      const ko = Array.isArray(tv) ? (tv[0] || '') : String(tv);
      const en = Array.isArray(tv) ? (tv[1] || '') : '';
      if (ko || en) {
        const box = element('div', '', 'tldr-box');
        const koEl = element('span', '', 'tldr-ko');
        koEl.append(element('span', 'TL;DR', 'tldr-badge'), document.createTextNode(ko || en));
        box.append(koEl);
        if (ko && en) box.append(element('span', en, 'tldr-en'));
        main.append(box);
      }
    }
    const details = element('details', '', 'affiliations');
    details.append(element('summary', 'Affiliations and keywords'));
    const names = element('ul');
    for (const author of paper.authors) {
      names.append(element('li', author.affiliation ? author.name + ' · ' + author.affiliation : author.name));
    }
    const chips = element('div', '', 'chips');
    for (const value of paper.keywords) {
      const chip = element('button', value, 'chip');
      chip.type = 'button';
      chip.addEventListener('click', () => filterFromOverview('keyword', value));
      chips.append(chip);
    }
    details.append(names, chips);
    main.append(details);
    const actions = element('div', '', 'paper-actions');
    const save = element('button', '', 'save');
    save.type = 'button';
    function updateSave() {
      const active = saved.has(paper.id);
      save.textContent = active ? 'Saved' : 'Save paper';
      save.setAttribute('aria-pressed', String(active));
      save.setAttribute('aria-label', (active ? 'Remove ' : 'Save ') + paper.title);
    }
    updateSave();
    save.addEventListener('click', () => {
      if (saved.has(paper.id)) saved.delete(paper.id);
      else saved.add(paper.id);
      try {
        localStorage.setItem(storageKey, JSON.stringify([...saved]));
      } catch {
        // In-session saves remain available if the browser blocks local storage.
      }
      if (savedOnly.checked) {
        updateResults();
        (resultList.querySelector('.save') ?? savedOnly).focus();
      } else {
        updateSave();
      }
    });
    actions.append(save, sourceLink('Programme entry', paper.source));
    item.append(main, actions);
    return item;
  }

  function updateResults() {
    const terms = normalize(query.value.trim()).split(/\s+/).filter(Boolean);
    const matches = papers.filter((paper) =>
      terms.every((term) => paper.searchable.includes(term)) &&
      (!selects.day.value || paper.date === selects.day.value) &&
      (!selects.format.value || paper.format === selects.format.value) &&
      (!selects.session.value || paper.session === selects.session.value) &&
      (!selects.keyword.value || paper.keywords.includes(selects.keyword.value)) &&
      (!institution || paper.authors.some((author) => author.institution === institution)) &&
      (!savedOnly.checked || saved.has(paper.id))
    );
    institutionFilter.hidden = !institution;
    institutionFilter.replaceChildren();
    if (institution) {
      const clear = element('button', 'Clear institution', 'quiet');
      clear.type = 'button';
      clear.addEventListener('click', () => {
        institution = '';
        updateResults();
        query.focus();
      });
      institutionFilter.append(element('span', 'Institution · ' + institution), clear);
    }
    const label = matches.length === 1 ? ' paper' : ' papers';
    $('#result-count').textContent = matches.length + label + ' of ' + papers.length;
    resultList.replaceChildren(...matches.map(paperCard));
    if (!matches.length) resultList.append(element('p', 'No papers match these filters.', 'empty'));
    syncUrl();
  }

  drawBars($('#keyword-chart'), keywords, (label) => filterFromOverview('keyword', label));
  drawBars($('#institution-chart'), institutions.slice(0, 10), (label) => filterFromOverview('institution', label));

  const allEvents = [...data.sessions, ...data.events];
  for (const day of data.dates) {
    const panel = element('article', '', 'panel day');
    panel.append(element('h3', formatDay(day)));
    const sessionList = element('ol', '', 'sessions');
    const events = allEvents.filter((event) => event.date === day).sort((a, b) => a.start.localeCompare(b.start));
    for (const event of events) {
      const eventItem = element('li', '', 'session');
      const count = event.id ? papers.filter((paper) => paper.session === event.id).length : 0;
      eventItem.append(
        element('span', event.start + '–' + event.end, 'time'),
        element('span', event.type + (event.id ? ' · ' + event.id : ''), 'kind'),
        element('strong', event.title),
        element('p', event.name ? [event.name, event.institution, event.room].join(' · ') : event.room),
      );
      if (event.id) {
        const button = element('button', 'View ' + count + ' papers', 'quiet');
        button.type = 'button';
        button.addEventListener('click', () => filterFromOverview('session', event.id));
        eventItem.append(button);
      } else {
        eventItem.append(sourceLink('Official speaker listing', event.source));
      }
      sessionList.append(eventItem);
    }
    panel.append(sessionList);
    $('#schedule').append(panel);
  }

  form.addEventListener('submit', (event) => event.preventDefault());
  query.addEventListener('input', updateResults);
  form.addEventListener('change', (event) => {
    if (event.target !== query) updateResults();
  });
  form.addEventListener('reset', (event) => {
    event.preventDefault();
    clearControls();
    updateResults();
  });
  $('#source-note').textContent = data.sourceNote + '.';
  $('#load-status').hidden = true;
  for (const section of ['#trends', '#programme', '#papers']) $(section).hidden = false;
  updateResults();
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

async function load() {
  try {
    let data = window.RITA_DATA;
    if (!data) {
      const response = await fetch('data.json');
      if (!response.ok) throw new Error('Programme data could not be loaded.');
      data = await response.json();
    }
    const tldrs = await fetch('tldrs.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    start(data, tldrs);
  } catch (error) {
    console.error(error);
    $('#load-status').textContent = 'The programme could not load. Refresh the page or use the official source below.';
  }
}

load();
