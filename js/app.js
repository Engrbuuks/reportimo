/* Wires the control panel to the answer reader, the metrics and the page builders. */
(function () {
  const $ = id => document.getElementById(id);
  const R = window.RULES, U = window.METRIC_UTILS;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const state = { files: {}, src: {}, per: null, telco: null, overrides: {}, edits: {}, tab: 'avoc', M: null, S: null, split: null };
  const byId = Object.fromEntries(PROFILES.map(p => [p.id, p]));

  /* ---------- saved settings ---------- */
  const saved = (() => { try { return JSON.parse(localStorage.getItem('bravoImoSettings') || '{}'); } catch (e) { return {}; } })();
  function persist() {
    try {
      saved.profile = $('profile').value; saved.rate = +$('rate').value; saved.start = $('start').value;
      saved.overrides = state.overrides; saved.style = $('style').value;
      localStorage.setItem('bravoImoSettings', JSON.stringify(saved));
    } catch (e) { /* storage unavailable: settings simply are not remembered */ }
  }
  state.overrides = saved.overrides || {};
  if (saved.style) $('style').value = saved.style;
  $('rate').value = saved.rate || PROFILES[0].airtimeRatePerMinute;
  $('start').value = saved.start || '';
  const today = new Date();
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  $('generated').value = ymd(today);

  /* ---------- candidate list ---------- */
  function fillCandidates() {
    const cur = $('profile').value || saved.profile || PROFILES[0].id;
    const sp = state.split && state.split.byCandidate;
    const any = Object.keys(state.files).length > 0;
    $('profile').innerHTML = IMO_APPS.filter(app => !app.optional).map(app => `<optgroup label="${esc(app.label)} app">${app.candidates.filter(c => c.id !== 'tinubu').map(c => {
      const p = byId[c.id], n = sp ? sp[c.id].rows.length : 0;
      return `<option value="${p.id}">${esc(p.shortName)} · ${esc(p.constituency.replace(/ (Federal|State) Constituency| Senatorial District/, ''))}${state.files[app.id] ? ` (${n.toLocaleString()} calls)` : ' (no file yet)'}</option>`;
    }).join('')}</optgroup>`).join('') + `<optgroup label="Asked on every app"><option value="tinubu">President Tinubu · all of Imo${any ? ` (${(sp ? sp.tinubu.rows.length : 0).toLocaleString()} calls)` : ' (no file yet)'}</option></optgroup>`;
    $('profile').value = byId[cur] ? cur : PROFILES[0].id;
  }
  const profile = () => byId[$('profile').value] || PROFILES[0];
  $('profile').addEventListener('change', () => { captureEdits(); state.tab = state.tab || 'avoc'; build(); });

  /* ---------- the dates a report covers ----------
     One day: every call in the files, as before.
     More than one day: only calls from the first to the last date chosen. Files
     for the same app are put together, so each day's export can be added. */
  const C = window.CONTENT, isMulti = () => $('span').value === 'multi';
  const atNoon = s => new Date(s + 'T12:00:00');
  const dayName = (s, year) => atNoon(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }).replace(',', '');
  const dateCache = new WeakMap();
  function dateOf(r) { if (!dateCache.has(r)) { const d = U.parseDate(r.Date); dateCache.set(r, d ? ymd(d) : ''); } return dateCache.get(r); }
  function daysIn(rows) { const m = {}; rows.forEach(r => { const d = dateOf(r); if (d) m[d] = (m[d] || 0) + 1; }); return m; }
  /* A call that is in two files is counted once; the later file wins. */
  const callKey = r => [r.Phone, r.Contact, r.Agent, r.Date].map(x => String(x || '').trim().toLowerCase()).join('|');
  function joinParts(parts) {
    let rows = [], repeated = 0;
    parts.forEach(p => {
      if (rows.length) { const keys = new Set(p.rows.map(callKey)), keep = rows.filter(r => !keys.has(callKey(r))); repeated += rows.length - keep.length; rows = keep; }
      rows = rows.concat(p.rows);
    });
    return { name: parts.length > 1 ? `${parts.length} files` : parts[0].name, parts, rows, repeated };
  }
  /* Keep the dates in step with the files until someone sets them by hand. */
  function syncDates() {
    if (!isMulti() || state.datesSet) return;
    const days = Object.keys(daysIn(allRows())).sort();
    $('from').value = days[0] || ''; $('to').value = days[days.length - 1] || '';
  }
  /* Works out state.src (the calls to report on) and state.per (the period). */
  function applyPeriod() {
    state.src = state.files; state.per = null; state.one = '';
    let from = $('from').value, to = $('to').value;
    if (!isMulti() || !from || !to) return;
    if (from > to) { [from, to] = [to, from]; $('from').value = from; $('to').value = to; }
    state.src = {};
    Object.entries(state.files).forEach(([id, f]) => {
      const rows = f.rows.filter(r => { const d = dateOf(r); return d && d >= from && d <= to; });
      if (rows.length) state.src[id] = { ...f, rows };
    });
    const days = Object.keys(daysIn(Object.values(state.src).flatMap(f => f.rows))).sort();
    if (from === to) { state.one = from; return; }
    state.per = { from: atNoon(from), to: atNoon(to), days, gaps: [] };
    for (let d = atNoon(from); ymd(d) <= to; d.setDate(d.getDate() + 1)) if (d.getDay() !== 0 && !days.includes(ymd(d))) state.per.gaps.push(ymd(d));
  }
  /* Day numbers for the report: one day, or the first and last day of the period. */
  function reportDay(callDate) {
    const start = $('start').value, p = state.per;
    if (!p) { const d = workingDay(start, callDate); return { ...d, from: d.n, text: 'Day ' + d.n }; }
    const a = workingDay(start, p.from), b = workingDay(start, p.to), called = d => p.days.includes(ymd(d));
    let from = a.n, n = b.n, warn = '';
    if (!start) { from = 1; n = Math.max(p.days.length, 1); warn = 'No start date is set, so the days in this report are numbered from Day 1. Set "Calls started on" to number them properly.'; }
    else if (p.from < new Date(start + 'T00:00:00')) warn = 'The period begins before "Calls started on", so its first days are marked Day 1. Check the dates.';
    else if (p.to.getDay() === 0 && !called(p.to)) n = Math.max(n - 1, 1);
    from = Math.min(from, n);
    return { n, from, warn, text: from < n ? `Days ${from} to ${n}` : `Day ${n}` };
  }
  function renderSpan() {
    const multi = isMulti();
    $('spanDates').hidden = !multi;
    if (!multi) { $('spanInfo').innerHTML = ''; return; }
    const m = daysIn(allRows()), days = Object.keys(m).sort(), from = $('from').value, to = $('to').value;
    if (!days.length) { $('spanInfo').innerHTML = 'Drop the files for every day you want. Files for the same app are put together, not replaced.'; return; }
    const inside = days.filter(d => d >= from && d <= to), gaps = state.per ? state.per.gaps : [];
    $('spanInfo').innerHTML = `<b>${state.per ? esc(C.util.rangeText(state.per.from, state.per.to)) : 'Choose two different dates'}</b> · ${inside.length} day${inside.length === 1 ? '' : 's'} with calls<div class="spandays">${[...new Set([...days, ...gaps])].sort().map(d => `<div class="${inside.includes(d) ? '' : 'off'}"><span>${dayName(d)}</span><span>${m[d] ? `${m[d].toLocaleString()} calls${inside.includes(d) ? '' : ', not included'}` : 'no calls in the files'}</span></div>`).join('')}</div>${inside.length < days.length ? '<button type="button" id="allDates">Use every date in the files</button>' : ''}`;
    if ($('allDates')) $('allDates').addEventListener('click', () => { state.datesSet = false; syncDates(); spanChanged(); });
  }
  /* Text edited for one set of dates must not be carried to another. */
  function spanChanged() {
    ['avoc', 'audit', 'sent', 'imo'].forEach(k => { $('rep-' + k).innerHTML = ''; });
    state.edits = {}; state.shown = null;
    applyPeriod(); renderSlots(); renderSpan(); build();
  }
  $('span').addEventListener('change', () => { state.datesSet = false; syncDates(); spanChanged(); });
  ['from', 'to'].forEach(id => $(id).addEventListener('change', () => { state.datesSet = true; spanChanged(); }));

  /* ---------- upload slots ---------- */
  function renderSlots() {
    const slot = app => {
      const f = state.files[app.id], multi = isMulti(), ds = f ? Object.keys(daysIn(f.rows)).sort() : [];
      const when = multi && ds.length ? ` · ${ds.length > 1 ? C.util.rangeText(atNoon(ds[0]), atNoon(ds[ds.length - 1]), 'short').replace(/ \d{4}$/, '') : dayName(ds[0])}` : '';
      return `<div class="slot ${f ? 'done' : ''}" data-app="${app.id}"><div><b>${esc(app.label)}</b><span title="${f ? esc(f.parts.map(p => p.name).join(', ')) : ''}">${f ? `${esc(f.name)} · ${f.rows.length.toLocaleString()} calls${when}` : app.optional ? 'Only if calls are made on this app' : 'No file yet'}</span></div>
        <div class="acts"><label class="pick">${f ? (multi ? 'Add' : 'Replace') : 'Choose'}<input type="file" accept=".csv,text/csv" multiple data-app="${app.id}"></label>${f ? `<button class="rm" data-app="${app.id}" title="Remove ${f.parts.length > 1 ? 'these files' : 'this file'}">×</button>` : ''}</div></div>`;
    };
    const opt = IMO_APPS.filter(a => a.optional), openOpt = opt.some(a => state.files[a.id]);
    $('slots').innerHTML = IMO_APPS.filter(a => !a.optional).map(slot).join('') +
      `<details class="opt"${openOpt ? ' open' : ''}><summary>Merged candidates' own apps (optional)</summary><p>These candidates are called on the senator's app. Their own apps are declared too: upload a file here only if calls are also made on that app. Those calls count for that candidate and the President.</p><div class="slots">${opt.map(slot).join('')}</div></details>`;
    $('slots').querySelectorAll('input[type=file]').forEach(inp => inp.addEventListener('change', ev => { if (ev.target.files[0]) loadFiles([...ev.target.files], inp.dataset.app); }));
    $('slots').querySelectorAll('.rm').forEach(b => b.addEventListener('click', () => { delete state.files[b.dataset.app]; afterFiles(); }));
    $('slots').querySelectorAll('.slot').forEach(sl => {
      ['dragenter', 'dragover'].forEach(e => sl.addEventListener(e, ev => { ev.preventDefault(); sl.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(e => sl.addEventListener(e, () => sl.classList.remove('over')));
      sl.addEventListener('drop', ev => { ev.preventDefault(); ev.stopPropagation(); if (ev.dataTransfer.files[0]) loadFiles([...ev.dataTransfer.files], sl.dataset.app); });
    });
  }
  const parseCsv = file => new Promise((res, rej) => Papa.parse(file, {
    header: true, skipEmptyLines: 'greedy', transformHeader: h => h.replace(/^﻿/, '').trim(),
    complete: r => res(r), error: rej
  }));

  /* Which app a file came from: by its name first, then by the LGAs it called. */
  function guessApp(name, rows) {
    const n = name.toLowerCase().replace(/[_\-.]+/g, ' ');
    const byName = IMO_APPS.filter(a => a.match.some(m => new RegExp('(^|[^a-z])' + m + '([^a-z]|$)').test(n)));
    if (byName.length === 1) return byName[0].id;
    const N = s => U.norm(s);
    const seen = new Map();
    rows.forEach(r => { const k = N(r.Location); if (k) seen.set(k, (seen.get(k) || 0) + 1); });
    let best = null, bestScore = 0;
    IMO_APPS.forEach(a => {
      const keys = a.lgas.map(l => [l, ...((IMO_LGA[l] || {}).alias || [])].map(N));
      let hit = 0, total = 0; const covered = new Set();
      seen.forEach((cnt, k) => { total += cnt; const i = keys.findIndex(ks => ks.some(x => k === x || k.startsWith(x) || x.startsWith(k))); if (i >= 0) { hit += cnt; covered.add(i); } });
      const score = (total ? hit / total : 0) * (covered.size / a.lgas.length);
      if (score > bestScore) { bestScore = score; best = a.id; }
    });
    return bestScore > 0.3 ? best : null;
  }

  async function loadFiles(files, forceApp) {
    const msgs = [], fresh = new Set();
    for (const file of files) {
      const r = await parseCsv(file);
      const need = ['Status', 'Agent', 'Date', 'Duration'];
      const missing = need.filter(c => !r.meta.fields.includes(c));
      if (missing.length) { msgs.push(`${file.name} does not look like a call export. Missing column(s): ${missing.join(', ')}.`); continue; }
      const app = forceApp || guessApp(file.name, r.data);
      if (!app) { msgs.push(`Could not tell which app ${file.name} came from. Use the Choose button next to the right app.`); continue; }
      /* One day: a new file replaces the old one. More than one day: it is added.
         Files dropped together for the same app are always put together. */
      const old = state.files[app] && (isMulti() || fresh.has(app)) ? state.files[app].parts : [];
      fresh.add(app);
      state.files[app] = joinParts([...old, { name: file.name, rows: r.data }]);
    }
    if (msgs.length) alert(msgs.join('\n\n'));
    afterFiles();
  }
  function afterFiles() {
    syncDates();
    applyPeriod();
    renderSlots();
    renderSpan();
    renderUnknown();
    state.edits = {};
    const any = Object.keys(state.files).length > 0;
    if (any) build(); else clearReports();
  }
  /* The big drop box takes many files at once. */
  const dropAll = $('dropAll');
  ['dragenter', 'dragover'].forEach(e => dropAll.addEventListener(e, ev => { ev.preventDefault(); dropAll.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(e => dropAll.addEventListener(e, () => dropAll.classList.remove('over')));
  dropAll.addEventListener('drop', ev => { ev.preventDefault(); if (ev.dataTransfer.files.length) loadFiles([...ev.dataTransfer.files]); });
  $('allFiles').addEventListener('change', ev => { if (ev.target.files.length) loadFiles([...ev.target.files]); ev.target.value = ''; });

  $('telco').addEventListener('change', async ev => {
    const file = ev.target.files[0]; if (!file) return;
    const r = await parseCsv(file);
    const f = r.meta.fields;
    const pick = re => f.find(h => re.test(h));
    const ph = pick(/phone|msisdn|number|mobile/i), g = pick(/gender|sex/i), t = pick(/tier|segment|class/i);
    if (!ph) { alert('The telco file needs a Phone column.'); return; }
    const map = new Map();
    r.data.forEach(x => {
      const p = String(x[ph] || '').replace(/\D/g, '').slice(-10); if (!p) return;
      let gender = g ? String(x[g] || '').trim() : '';
      if (/^m/i.test(gender)) gender = 'Male'; else if (/^f/i.test(gender)) gender = 'Female'; else gender = '';
      map.set(p, { gender, tier: t ? String(x[t] || '').trim() : '' });
    });
    state.telco = map;
    $('telcoName').textContent = `${file.name} · ${map.size.toLocaleString()} numbers`;
    $('telco').closest('label').classList.add('done');
    build();
  });

  /* ---------- statuses the rules do not know ---------- */
  function allRows() { return Object.values(state.files).flatMap(f => f.rows); }
  function renderUnknown() {
    const counts = {};
    allRows().forEach(r => {
      const raw = U.clean(r.Status); const k = U.norm(raw);
      if (!R.statusMap[k] && !Object.keys(R.statusMap).some(key => key.length > 4 && k.includes(key))) counts[raw || '(blank)'] = (counts[raw || '(blank)'] || 0) + 1;
    });
    const keys = Object.keys(counts);
    $('unknownBox').hidden = !keys.length;
    const opts = [...R.impressionClasses, ...R.nonImpressionClasses].map(c => `<option value="${c.key}">${c.label}</option>`).join('');
    $('unknownList').innerHTML = keys.map(s => `<div class="uk"><span>${esc(s)} <small>(${counts[s]})</small></span><select data-k="${U.norm(s)}"><option value="">Leave out</option>${opts}</select></div>`).join('');
    $('unknownList').querySelectorAll('select').forEach(sel => {
      sel.value = state.overrides[sel.dataset.k] || '';
      sel.addEventListener('change', () => { if (sel.value) state.overrides[sel.dataset.k] = sel.value; else delete state.overrides[sel.dataset.k]; persist(); build(); });
    });
  }

  /* ---------- day number (Monday to Saturday; Sunday is free) ---------- */
  function workingDay(startStr, callDate) {
    if (!startStr || !callDate) return { n: 1, warn: startStr ? '' : 'No start date is set, so the reports are marked Day 1. Set "Calls started on" to number the days.' };
    const start = new Date(startStr + 'T00:00:00');
    const call = new Date(callDate.getFullYear(), callDate.getMonth(), callDate.getDate());
    const fmtD = d => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (call < start) return { n: 1, warn: `The calls (${fmtD(call)}) are before the start date (${fmtD(start)}), so the report is marked Day 1. Check "Calls started on".` };
    let n = 0;
    for (let d = new Date(start); d <= call; d.setDate(d.getDate() + 1)) if (d.getDay() !== 0) n++;
    if (call.getDay() === 0) return { n: n + 1, warn: `These calls were made on a Sunday (${fmtD(call)}), which is normally a free day. The report is numbered Day ${n + 1}, following the Saturday before.` };
    return { n, warn: '' };
  }

  /* ---------- edits, kept per candidate ---------- */
  function captureEditsIn(container, cand, report) {
    const bag = state.edits[cand] = state.edits[cand] || {};
    container.querySelectorAll('.ed[data-edit]').forEach(el => {
      if (el.dataset.orig !== undefined && el.innerHTML !== el.dataset.orig) bag[report + ':' + el.dataset.edit] = el.innerHTML;
    });
  }
  function applyEditsIn(container, cand, report) {
    const bag = state.edits[cand] || {};
    container.querySelectorAll('.ed[data-edit]').forEach(el => {
      el.dataset.orig = el.innerHTML;
      const k = report + ':' + el.dataset.edit;
      if (bag[k] !== undefined) el.innerHTML = bag[k];
    });
  }
  function captureEdits() {
    if (!state.shown) return;
    ['avoc', 'audit', 'sent'].forEach(k => captureEditsIn($('rep-' + k), state.shown, k));
    captureEditsIn($('rep-imo'), 'imo', 'imo');
  }

  /* ---------- one candidate's reports ---------- */
  function themeVars(th) {
    return `--hFrom:${th.headerFrom};--hMid:${th.headerMid};--hTo:${th.headerTo};--brand:${th.brand};--brandStrong:${th.brandStrong};--brandSoft:${th.brandSoft};--rule:${th.rule};--badge:${th.badge};--hl:${th.highlight};--vol:${th.volunteer}`;
  }
  function buildFor(P) {
    const rows = state.split.byCandidate[P.id].rows;
    if (!rows.length) return null;
    const M = buildMetrics(rows, P, reportOpts());
    if (!M.dials) return { M, empty: true };
    const gd = $('generated').value ? new Date($('generated').value + 'T12:00:00') : new Date();
    const style = $('style').value, dash = style !== 'classic';
    const day = reportDay(M.callDate);
    const series = state.per ? periodSeries(P.id) : seriesFor(P.id, M.callDate);
    const o = { day: day.n, dayFrom: day.from, generated: gd, prev: state.per ? null : prevDay(series, M.callDate) };
    let out = (dash ? buildDashReports : buildReports)(M, o);
    /* Key insights page (js/insights.js): in the client report for Classic and
       Dashboard (the magazine style has its own), and in every internal audit. */
    if (window.INSIGHTS) {
      if (style !== 'hl') out = { ...out, avoc: out.avoc + INSIGHTS.page(M, o, style, 'v') };
      out = { ...out, audit: out.audit + INSIGHTS.page(M, o, dash ? 'dash' : 'classic', 'a') };
    }
    /* Highlights style: the client report in the magazine look; the audit and
       sentiment report keep the dashboard layout on the same portrait page. */
    if (style === 'hl') out = { ...out, avoc: buildHighlightReports(M, o).avoc };
    /* Progress since Day 1, once two or more days are saved. */
    const trend = TREND.page(series, M, { ...o, prefix: 'v' }, style);
    if (trend) out = { ...out, avoc: out.avoc + trend };
    const sent = buildSentimentReport(M, { ...o, style: dash ? 'dash' : 'classic', register: $('register').checked });
    return { M, out, sent, day, dash };
  }

  const HOW = {
    name: 'by name or role', both: '"both" or "all of them"', order: 'in the order asked ("Yes, No")', all: 'one note for every candidate on the call (it names no candidate)',
    only: '"only" the other candidate (counted as Undecided)', outcome: 'no feedback, or no answer in the note: every candidate on the call shares the call outcome', call: 'call did not reach a voter, or call handling only',
    missing: 'not recorded for this candidate (counted as Follow up)', single: 'asked about this candidate only',
    mention: 'named in the feedback on another app (counted with the answer given for him)'
  };
  function readSummary(P) {
    const c = state.split.byCandidate[P.id];
    const order0 = ['name', 'both', 'order', 'all', 'only', 'outcome', 'missing', 'call', 'single', 'mention'];
    if (P.appId === 'all') {
      return `<b>${c.rows.length.toLocaleString()}</b> calls. The President is asked last on every call. How each answer was read:<br>` +
        order0.filter(k => c.how[k]).map(k => `<b>${c.how[k].toLocaleString()}</b> ${HOW[k]}`).join('<br>');
    }
    const app = IMO_APPS.find(a => a.id === P.appId);
    if (!c.apps.length) return `<b>No file yet</b> for the ${esc(app.label)} app.`;
    if (c.how.mention) {
      const own = c.rows.length - c.how.mention;
      return `<b>${c.rows.length.toLocaleString()}</b> calls: <b>${own.toLocaleString()}</b> from the ${esc(app.label)} app${c.apps.includes(P.appId) ? '' : ' (no file yet)'}, and <b>${c.how.mention.toLocaleString()}</b> where the feedback named him on another app. How each answer was read:<br>` +
        order0.filter(k => c.how[k]).map(k => `<b>${c.how[k].toLocaleString()}</b> ${HOW[k]}`).join('<br>');
    }
    if (c.apps.length > 1) return `<b>${c.rows.length.toLocaleString()}</b> calls from ${c.apps.map(id => esc(IMO_APPS.find(a => a.id === id).label.replace(/ \(merged.*\)/, ' (own app)'))).join(' and ')}. How each answer was read:<br>` +
      order0.filter(k => c.how[k]).map(k => `<b>${c.how[k].toLocaleString()}</b> ${HOW[k]}`).join('<br>');
    const shared = Object.keys(c.how).some(k => k !== 'single');
    const total = c.rows.length;
    if (!shared) return `<b>${total.toLocaleString()}</b> calls from the ${esc(app.label)} app${app.candidates.length > 1 ? ', all in LGAs where only this candidate is asked about' : ''}.`;
    const order = ['name', 'both', 'order', 'all', 'only', 'outcome', 'missing', 'call', 'single', 'mention'];
    return `<b>${total.toLocaleString()}</b> calls from the ${esc(app.label)} app. How each answer was read:<br>` +
      order.filter(k => c.how[k]).map(k => `<b>${c.how[k].toLocaleString()}</b> ${HOW[k]}`).join('<br>');
  }

  /* ---------- photos ----------
     Photos added here are resized in the browser (a square face and a portrait),
     kept in this browser and used in place of the files in assets/profiles. */
  const PKEY = 'bravoImoPhotos';
  const PHOTO_DEFAULTS = Object.fromEntries(PROFILES.map(p => [p.id, { face: p.candidateFace, portrait: p.candidateImage }]));
  PHOTO_DEFAULTS.governor = { face: IMO_COVER.photo, portrait: IMO_COVER.photo };
  let photos = (() => { try { return JSON.parse(localStorage.getItem(PKEY) || '{}') || {}; } catch (e) { return {}; } })();
  function savePhotos() {
    try { localStorage.setItem(PKEY, JSON.stringify(photos)); return true; }
    catch (e) { alert('This browser has no room left to keep the photo. Remove a photo you no longer need, or use smaller photos.'); return false; }
  }
  function applyPhotos() {
    PROFILES.forEach(p => { const x = photos[p.id] || (p.id === 'hope' && photos.governor), d = PHOTO_DEFAULTS[p.id]; p.candidateFace = x ? x.face : d.face; p.candidateImage = x ? x.portrait : d.portrait; });
    IMO_COVER.photo = photos.governor ? photos.governor.portrait : PHOTO_DEFAULTS.governor.portrait;
  }
  /* Square face (head at the top of tall photos) and a 4:5 portrait. */
  function resizePhoto(file) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const w = img.naturalWidth, h = img.naturalHeight;
        const draw = (cw, ch, sx, sy, sw, sh) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch); return c.toDataURL('image/jpeg', 0.86); };
        const side = Math.min(w, h), fx = (w - side) / 2, fy = h > w * 1.08 ? Math.min((h - side) * 0.12, h - side) : (h - side) / 2;
        let pw = w, ph = w * 1.25; if (ph > h) { ph = h; pw = h / 1.25; }
        const px = (w - pw) / 2, py = h > ph ? Math.min((h - ph) * 0.1, h - ph) : 0;
        URL.revokeObjectURL(url);
        res({ face: draw(360, 360, fx, fy, side, side), portrait: draw(480, 600, px, py, pw, ph), saved: Date.now(), name: file.name });
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('not an image')); };
      img.src = url;
    });
  }
  function renderPhotos() {
    const people = [{ id: 'governor', name: 'Cover photo', note: IMO_COVER.caption }, ...PROFILES.map(p => ({ id: p.id, name: p.shortName, note: p.constituency.replace(/ (Federal|State) Constituency| Senatorial District/, '') }))];
    $('photos').innerHTML = people.map(x => {
      const custom = !!photos[x.id], src = x.id === 'governor' ? IMO_COVER.photo : byId[x.id].candidateFace;
      return `<div class="photo ${custom ? 'custom' : ''}"><img src="${src}" alt=""><div><b>${esc(x.name)}</b><span>${custom ? 'Your photo' : 'Default'} · ${esc(x.note)}</span></div>
        <div class="acts"><label class="pick">${custom ? 'Replace' : 'Add'}<input type="file" accept="image/*" data-id="${x.id}"></label>${custom ? `<button class="rm" data-id="${x.id}" title="Go back to the default">×</button>` : ''}</div></div>`;
    }).join('');
    $('photos').querySelectorAll('input[type=file]').forEach(inp => inp.addEventListener('change', async ev => {
      const f = ev.target.files[0]; if (!f) return;
      try { photos[inp.dataset.id] = await resizePhoto(f); } catch (e) { alert('That file is not a photo this browser can open. Use a JPG or PNG.'); return; }
      if (!savePhotos()) delete photos[inp.dataset.id];
      applyPhotos(); renderPhotos(); if (Object.keys(state.files).length) build();
    }));
    $('photos').querySelectorAll('.rm').forEach(b => b.addEventListener('click', () => {
      delete photos[b.dataset.id]; savePhotos(); applyPhotos(); renderPhotos(); if (Object.keys(state.files).length) build();
    }));
  }

  /* ---------- daily history ----------
     The day's totals for every app and every candidate, saved in this browser
     so reports can show progress across days (js/pages_trend.js). */
  const HKEY = 'bravoImoHistory';
  let history = (() => { try { const h = JSON.parse(localStorage.getItem(HKEY) || 'null'); return h && h.days ? h : { version: 1, days: {} }; } catch (e) { return { version: 1, days: {} }; } })();
  function saveHistory() { try { localStorage.setItem(HKEY, JSON.stringify(history)); } catch (e) { /* storage full or blocked */ } renderHistory(); }
  const dayToken = r => String(r.Date || '').trim().split(/\s+/)[0];
  function byDay(rows) { const g = new Map(); rows.forEach(r => { const k = dayToken(r); if (!g.has(k)) g.set(k, []); g.get(k).push(r); }); return [...g.values()]; }
  function canonicalRows(app) {
    const match = IMO_ANSWERS.lgaMatcher(app.lgas);
    return state.src[app.id].rows.map(r => ({ ...r, Location: match(r.Location) || r.Location }));
  }
  /* The report's own options carry the period; daily totals never do. */
  function reportOpts() { return { ...metricOpts(), period: state.per }; }
  /* The days of the period for one candidate (or 'imo' for every app added
     together), from the daily totals recordHistory has just worked out. */
  function periodSeries(id) {
    const start = $('start').value, order = state.per.days;
    return order.map((d, i) => {
      let c = null;
      if (id === 'imo') Object.values((state.daily[d] || {}).apps || {}).forEach(x => { c = TREND.add(c, x); });
      else c = ((state.daily[d] || {}).cands || {})[id];
      return c && c.dials ? { date: d, c, day: start ? workingDay(start, atNoon(d)).n : i + 1 } : null;
    }).filter(Boolean);
  }
  function metricOpts() { return { statusOverrides: state.overrides, reclassify: $('reclass').checked, airtimeRate: +$('rate').value, telco: state.telco }; }
  function recordHistory() {
    const mo = metricOpts(), now = Date.now();
    state.daily = {};
    const keep = (d, kind, id, c) => { const s = state.daily[d] = state.daily[d] || { apps: {}, cands: {} }; s[kind][id] = c; return c; };
    const slot = d => (history.days[d] = history.days[d] || { apps: {}, cands: {} });
    IMO_APPS.forEach(app => {
      if (!state.src[app.id]) return;
      byDay(canonicalRows(app)).forEach(rs => {
        const M = buildMetrics(rs, IMO_PROFILE, mo); if (!M.dials || !M.callDate) return;
        const d = ymd(M.callDate), s = slot(d); s.apps[app.id] = keep(d, 'apps', app.id, TREND.counts(M)); s.saved = now;
      });
    });
    PROFILES.forEach(P => {
      const rows = state.split.byCandidate[P.id].rows; if (!rows.length) return;
      byDay(rows).forEach(rs => {
        const M = buildMetrics(rs, P, mo); if (!M.dials || !M.callDate) return;
        const d = ymd(M.callDate), s = slot(d); s.cands[P.id] = keep(d, 'cands', P.id, TREND.counts(M)); s.saved = now;
      });
    });
    saveHistory();
  }
  /* The saved days for one candidate (or 'imo' for every app added together),
     up to and including the day being reported. */
  /* The saved day just before this one, for "since yesterday" findings. */
  function prevDay(series, date) {
    const t = ymd(date), before = series.filter(s => s.date < t);
    return before.length ? before[before.length - 1] : null;
  }
  function seriesFor(id, upTo) {
    const start = $('start').value, last = upTo ? ymd(upTo) : '9999';
    const list = Object.keys(history.days).sort().filter(d => d <= last).map(d => {
      const D = history.days[d]; let c = null;
      if (id === 'imo') Object.values(D.apps || {}).forEach(x => { c = TREND.add(c, x); });
      else c = (D.cands || {})[id];
      return c && c.dials ? { date: d, c } : null;
    }).filter(Boolean);
    list.forEach((s, i) => { s.day = start ? workingDay(start, new Date(s.date + 'T12:00')).n : i + 1; });
    return list;
  }
  function renderHistory() {
    const days = Object.keys(history.days).sort();
    const fmtD = d => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    $('histInfo').innerHTML = days.length
      ? `<b>${days.length}</b> day${days.length === 1 ? '' : 's'} saved, ${fmtD(days[0])} to ${fmtD(days[days.length - 1])}.<div class="histdays">${days.slice(-7).reverse().map(d => `${fmtD(d)} · ${Object.values(history.days[d].apps || {}).reduce((n, x) => n + (x.dials || 0), 0).toLocaleString()} calls`).join('<br>')}</div>`
      : 'No days saved yet.';
    $('histDl').disabled = $('histClear').disabled = !days.length;
  }
  $('histDl').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...history, photos })], { type: 'application/json' }));
    a.download = `Imo_Report_History_${ymd(new Date())}.json`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });
  $('histLoad').addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try {
      const h = JSON.parse(await f.text());
      if (!h || !h.days) throw new Error('not a history file');
      if (h.photos) { photos = { ...photos, ...h.photos }; savePhotos(); applyPhotos(); renderPhotos(); }
      Object.entries(h.days || {}).forEach(([d, v]) => {
        const cur = history.days[d];
        if (!cur || (v.saved || 0) >= (cur.saved || 0)) history.days[d] = { apps: { ...(cur || {}).apps, ...v.apps }, cands: { ...(cur || {}).cands, ...v.cands }, saved: Math.max(v.saved || 0, (cur || {}).saved || 0) };
        else history.days[d] = { apps: { ...v.apps, ...cur.apps }, cands: { ...v.cands, ...cur.cands }, saved: cur.saved };
      });
      saveHistory(); build();
    } catch (e) { alert('That file is not a report history file.'); }
    ev.target.value = '';
  });
  $('histClear').addEventListener('click', () => {
    if (!confirm('Delete every saved day from this browser? Download the history file first if you may need it.')) return;
    history = { version: 1, days: {} }; saveHistory(); build();
  });

  /* ---------- Imo overview: every call from every app, counted once ---------- */
  const IMO_PROFILE = {
    id: 'imo', appId: null, candidateTitle: 'Imo State', candidateName: 'All candidates', shortName: 'the campaign', constituency: 'Imo State',
    submissionLabel: "Bravo's Submission", auditSubmissionLabel: "Bravo's Submission", division: 'Voters Engagement Division',
    partyLogo: 'assets/common/bravo.png', candidateImage: 'assets/common/bravo.png', candidateFace: 'assets/common/bravo.png', candidateImageStyle: 'framed',
    airtimeRatePerMinute: 10.17,
    theme: { headerFrom: '#151A45', headerMid: '#222C66', headerTo: '#344584', brand: '#222C66', brandStrong: '#151A45', brandSoft: '#E8EBF7', rule: '#A6D13A', badge: '#222C66', highlight: '#A6D13A', volunteer: '#7E57C2' },
    lgas: Object.entries(IMO_LGA).map(([name, v]) => ({ name, color: v.color }))
  };
  function overviewData() {
    const mopts = reportOpts();
    const all = [];
    IMO_APPS.forEach(app => {
      const f = state.src[app.id]; if (!f) return;
      const match = IMO_ANSWERS.lgaMatcher(app.lgas);
      const rows = f.rows.map(r => ({ ...r, Location: match(r.Location) || r.Location }));
      all.push(...rows);
    });
    if (!all.length) return null;
    const M = buildMetrics(all, IMO_PROFILE, mopts);
    const cands = PROFILES.map(P => {
      const rows = state.split.byCandidate[P.id].rows;
      return { P, M: rows.length ? buildMetrics(rows, P, mopts) : null };
    });
    return { M, cands };
  }
  function buildOverviewHtml() {
    const D = overviewData(); if (!D || !D.M.dials) return null;
    const gd = $('generated').value ? new Date($('generated').value + 'T12:00:00') : new Date();
    const day = reportDay(D.M.callDate);
    const series = state.per ? periodSeries('imo') : seriesFor('imo', D.M.callDate);
    const o = { day: day.n, dayFrom: day.from, generated: gd, prev: state.per ? null : prevDay(series, D.M.callDate) };
    const html = buildImoOverview(D, o) + TREND.page(series, D.M, { ...o, prefix: 'ov' }, 'hl');
    return { html, D, day };
  }
  function renderOverview() {
    captureEditsIn($('rep-imo'), 'imo', 'imo');
    const ov = buildOverviewHtml();
    state.ov = ov;
    $('rep-imo').innerHTML = ov ? ov.html : '';
    if (ov) applyEditsIn($('rep-imo'), 'imo', 'imo');
    $('rep-imo').style.setProperty('--zoom', $('zoom').value / 100);
    $('nImo').textContent = ov ? `· ${$('rep-imo').children.length} pages` : '';
    $('pdfImo').disabled = !ov;
  }

  function build() {
    if (!Object.keys(state.files).length) return;
    captureEdits();
    persist();
    applyPeriod();
    state.split = splitByCandidate(Object.fromEntries(Object.entries(state.src).map(([k, f]) => [k, f.rows])), { statusOverrides: state.overrides });
    fillCandidates();
    recordHistory();
    renderOverview();
    $('pdfBundle').disabled = !Object.keys(state.src).length;
    const P = profile();
    state.shown = P.id;
    $('candInfo').innerHTML = `<div class="readbox">${readSummary(P)}</div>`;
    $('csvAnswers').hidden = false; $('csvAnswers').disabled = P.appId === 'all' ? !Object.keys(state.files).length : !state.files[P.appId];

    const warn = [], per = state.per;
    if (isMulti() && (!$('from').value || !$('to').value)) warn.push('Choose the first and last date of the report on the left. Until then every call in the files is counted.');
    if (state.one) warn.push(`The first and last dates are the same, so this is a one day report for ${dayName(state.one, true)}. Choose two different dates for a longer period.`);
    if (per && per.gaps.length && per.days.length) warn.push(`No calls were found on ${per.gaps.map(d => dayName(d)).join(', ')}. The report still reads ${esc(C.util.rangeText(per.from, per.to))}. Add the missing files, or change the dates.`);
    if (per && per.days.length > 1) {
      const part = IMO_APPS.filter(x => state.files[x.id]).map(x => { const has = state.src[x.id] ? daysIn(state.src[x.id].rows) : {}; return [x.label, per.days.filter(d => !has[d])]; }).filter(x => x[1].length);
      if (part.length) warn.push(`Some apps have no calls on some of these dates: ${part.map(([l, d]) => `${esc(l)} (${d.map(z => dayName(z)).join(', ')})`).join('; ')}.`);
    }
    if (isMulti()) { const undated = allRows().filter(r => !dateOf(r)).length; if (undated) warn.push(`${undated.toLocaleString()} calls have no date that can be read, so they are left out.`); }
    const again = Object.values(state.files).reduce((n, f) => n + f.repeated, 0);
    if (again) warn.push(`${again.toLocaleString()} calls were in more than one file. Each is counted once.`);
    const showWarn = () => {
      $('warnings').innerHTML = warn.map(w => `<div class="warn">${w}</div>`).join('');
      const go = $('goMulti'); if (go) go.addEventListener('click', () => { $('span').value = 'multi'; $('span').dispatchEvent(new Event('change')); });
    };
    Object.entries(state.split.unknownLga).forEach(([app, m]) => {
      const a = IMO_APPS.find(x => x.id === app);
      warn.push(`The ${esc(a.label)} file has calls in places that are not its LGAs: ${Object.entries(m).map(([k, n]) => `${esc(k)} (${n})`).join(', ')}. They count for ${esc(byId[a.candidates[0].id].shortName)} only. Check the file is in the right slot.`);
    });
    const b = buildFor(P);
    if (!b || b.empty) {
      clearReports(`<p class="cand-empty">${(per || state.one) && !Object.keys(state.src).length ? 'There are no calls on the dates chosen. Check the first and last dates on the left.' : b ? 'None of this candidate\'s calls could be counted. Check the status mapping on the left.' : `There are no calls for ${esc(P.shortName)} yet. Upload ${P.appId === 'all' ? 'any app export' : `the ${esc(IMO_APPS.find(a => a.id === P.appId).label)} app's export`}.`}</p>`);
      showWarn();
      return;
    }
    const { M, out, sent, day, dash } = b;
    state.M = M; state.day = day; state.S = sent.S;
    const unk = Object.entries(M.unknownStatuses);
    if (unk.length) warn.push(`${unk.reduce((a, x) => a + x[1], 0)} calls with unrecognised statuses (${unk.map(u => esc(u[0])).join(', ')}) are left out. Assign them on the left to include them.`);
    if (M.otherDays.length) warn.push(`The files contain calls from more than one day. The report is dated ${M.callDate.toDateString()} (the busiest day) but counts all ${M.dials.toLocaleString()} calls: ${M.otherDays.map(d => `${d.n} on ${d.date.toDateString()}`).join(', ')}. <button type="button" id="goMulti">Report on all the days, with every date shown</button>`);
    const missing = state.split.byCandidate[P.id].how.missing || 0;
    if (missing) warn.push(`${missing.toLocaleString()} reached calls named another candidate but recorded no answer for ${esc(P.shortName)}. They count as Follow up. Ask agents to write an answer for every candidate on the call.`);
    if (day.warn) warn.push(day.warn);
    showWarn();
    $('day').value = day.text;

    const vars = themeVars(out.theme);
    ['avoc', 'audit', 'sent'].forEach(k => {
      const el = $('rep-' + k);
      el.style.cssText = vars + `;--zoom:${$('zoom').value / 100}`;
      el.classList.toggle('dash', dash);
    });
    setPageSize(dash);
    $('rep-avoc').innerHTML = out.avoc;
    $('rep-audit').innerHTML = out.audit;
    $('rep-sent').innerHTML = sent.html || '<p class="sent-empty">No feedback for this candidate carried an opinion, so there is nothing to analyse.</p>';
    ['avoc', 'audit', 'sent'].forEach(k => applyEditsIn($('rep-' + k), P.id, k));
    runFit();
    $('empty').hidden = true;
    $('nAvoc').textContent = `· ${$('rep-avoc').children.length} pages`;
    $('nAudit').textContent = `· ${$('rep-audit').children.length} pages`;
    $('nSent').textContent = sent.html ? `· ${$('rep-sent').children.length} pages` : '';
    $('pdfAvoc').disabled = $('pdfAudit').disabled = false;
    $('pdfSent').disabled = $('csvSent').disabled = !sent.html;
    showTab(state.tab);
  }
  window.__bravoBuild = build;

  function clearReports(msg) {
    state.M = null; state.S = null;
    ['avoc', 'audit', 'sent'].forEach(k => { $('rep-' + k).innerHTML = ''; });
    $('empty').hidden = !!msg && false;
    if (msg) { $('empty').hidden = true; $('rep-avoc').innerHTML = msg; $('rep-avoc').style.cssText = ''; $('rep-avoc').hidden = false; $('rep-audit').hidden = $('rep-sent').hidden = true; }
    else { $('empty').hidden = false; ['avoc', 'audit', 'sent'].forEach(k => { $('rep-' + k).hidden = true; }); }
    ['nAvoc', 'nAudit', 'nSent'].forEach(id => { $(id).textContent = ''; });
    $('pdfAvoc').disabled = $('pdfAudit').disabled = $('pdfSent').disabled = $('csvSent').disabled = true;
    if (!Object.keys(state.files).length) { state.ov = null; $('rep-imo').innerHTML = ''; $('rep-imo').hidden = true; $('nImo').textContent = ''; $('pdfImo').disabled = true; $('pdfBundle').disabled = true; $('candInfo').innerHTML = ''; $('warnings').innerHTML = ''; state.split = null; fillCandidates(); }
  }

  function setPageSize(dash) {
    let ps = document.getElementById('pageSize');
    if (!ps) { ps = document.createElement('style'); ps.id = 'pageSize'; document.head.appendChild(ps); }
    /* The named page for Highlights and the Imo overview must come after the default rule. */
    ps.textContent = `@page { size: A4 ${dash ? 'portrait' : 'landscape'}; margin: 0; } @page hl { size: A4 portrait; margin: 0; }`;
  }

  /* Keep every text box inside its card and every page inside the paper (js/fit.js). */
  function fitNow(reps) {
    const hid = reps.map(r => r.hidden);
    reps.forEach(r => { r.hidden = false; });
    reps.forEach(r => fitReport(r));
    reps.forEach((r, i) => { r.hidden = hid[i]; });
  }
  const imagesReady = root => Promise.all([...root.querySelectorAll('img')].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })));
  function runFit() {
    const reps = [$('rep-avoc'), $('rep-audit'), $('rep-sent'), $('rep-imo')];
    document.fonts.ready.then(() => imagesReady(document)).then(() => { fitNow(reps); window.__bravoFitted = true; });
  }
  let fitTimer;
  ['rep-avoc', 'rep-audit', 'rep-sent', 'rep-imo'].forEach(id => $(id).addEventListener('input', () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => fitNow([$(id)]), 400); }));

  $('start').addEventListener('change', () => { persist(); build(); });
  ['generated', 'rate', 'reclass', 'style', 'register'].forEach(id => $(id).addEventListener('change', build));

  /* ---------- preview controls ---------- */
  function showTab(t) {
    state.tab = t;
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $('rep-avoc').hidden = t !== 'avoc' || !state.M;
    $('rep-audit').hidden = t !== 'audit' || !state.M;
    $('rep-sent').hidden = t !== 'sent' || !state.M;
    $('rep-imo').hidden = t !== 'imo' || !state.ov;
  }
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('zoom').addEventListener('input', () => document.querySelectorAll('.report').forEach(el => el.style.setProperty('--zoom', $('zoom').value / 100)));
  $('editMode').addEventListener('change', () => ['rep-avoc', 'rep-audit', 'rep-sent', 'rep-imo'].forEach(id => $(id).classList.toggle('editing', $('editMode').checked)));

  /* ---------- PDF via the browser's print ---------- */
  function datePart(d) {
    const mon = d.toLocaleDateString('en-GB', { month: 'short' });
    return { dd: String(d.getDate()).padStart(2, '0'), mon, yyyy: d.getFullYear() };
  }
  /* Dates and day numbers for file names: one day, or first to last. */
  function nameParts(day, date) {
    const x = datePart(date || new Date()), p = state.per, y = p && datePart(p.from);
    return { day: day.from < day.n ? `${day.from}_to_${day.n}` : day.n, date: `${p ? `${y.dd}-${y.mon}-${y.yyyy}_to_` : ''}${x.dd}-${x.mon}-${x.yyyy}`,
      short: `${p ? `${y.dd}-${y.mon.toUpperCase()}-${String(y.yyyy).slice(2)}_to_` : ''}${x.dd}-${x.mon.toUpperCase()}-${String(x.yyyy).slice(2)}` };
  }
  function fileName(kind) {
    const P = profile(), x = nameParts(state.day, state.M.callDate);
    const surname = P.candidateName.split(' ').slice(-1)[0].toUpperCase();
    const dash = $('style').value === 'dash' ? '_DASHBOARD' : '';
    if (kind === 'sent') return `Sentiment_Analysis_Report_${surname}_Day${x.day}_${x.date}` + dash;
    if (kind === 'avoc') return `DAY_${x.day}_${x.short}_${surname}_AVOC_REPORT` + dash;
    return `Internal_AUDIT_Report_${surname}_Day${x.day}_${x.date}` + dash;
  }
  function printNow(cls, title) {
    const old = document.title;
    document.title = title;
    document.body.classList.add(cls);
    const done = () => { document.body.classList.remove(cls); document.title = old; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    document.fonts.ready.then(() => setTimeout(() => window.print(), 50));
  }
  function printReport(kind) {
    if (!state.M) return;
    fitNow([$('rep-' + kind)]);
    printNow('print-' + kind, fileName(kind));
  }
  $('pdfAvoc').addEventListener('click', () => printReport('avoc'));
  $('pdfAudit').addEventListener('click', () => printReport('audit'));
  $('pdfSent').addEventListener('click', () => printReport('sent'));

  $('pdfImo').addEventListener('click', () => {
    if (!state.ov) return;
    fitNow([$('rep-imo')]);
    const x = nameParts(state.ov.day, state.ov.D.M.callDate);
    printNow('print-imo', `IMO_Overview_All_Candidates_Day${x.day}_${x.date}`);
  });

  /* ---------- all candidates in one PDF ---------- */
  function buildBundle() {
    captureEdits();
    const kinds = [['avoc', $('bAvoc').checked], ['audit', $('bAudit').checked], ['sent', $('bSent').checked]].filter(k => k[1]).map(k => k[0]);
    if (!kinds.length && !$('bImo').checked) { alert('Tick at least one kind of report.'); return null; }
    const parts = [], included = [];
    if ($('bImo').checked) { const ov = buildOverviewHtml(); if (ov) parts.push({ cand: 'imo', kind: 'imo', html: ov.html, vars: '' }); }
    let day = { n: 1, from: 1 }, date = null, dash = false;
    for (const P of PROFILES) {
      const b = buildFor(P);
      if (!b || b.empty) continue;
      included.push(P.shortName); day = b.day; date = b.M.callDate || date; dash = b.dash;
      kinds.forEach(k => {
        const html = k === 'avoc' ? b.out.avoc : k === 'audit' ? b.out.audit : b.sent.html;
        if (html) parts.push({ cand: P.id, kind: k, html, vars: themeVars(b.out.theme) });
      });
    }
    if (!parts.length) { alert('No candidate has calls to report yet.'); return null; }
    const box = $('rep-bundle');
    box.classList.toggle('dash', dash);
    box.innerHTML = parts.map((p, i) => `<div class="part" data-i="${i}" style="${p.vars}">${p.html}</div>`).join('');
    box.querySelectorAll('.part').forEach((el, i) => applyEditsIn(el, parts[i].cand, parts[i].kind));
    box.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
    setPageSize(dash);
    return { kinds, day, date: date || new Date(), included };
  }
  $('pdfBundle').addEventListener('click', async () => {
    const info = buildBundle(); if (!info) return;
    const box = $('rep-bundle');
    await document.fonts.ready; await imagesReady(box);
    fitNow([box]);
    const x = nameParts(info.day, info.date);
    const names = { avoc: 'Client', audit: 'Audit', sent: 'Sentiment' };
    if ($('bImo').checked) info.kinds = ['imo', ...info.kinds]; names.imo = 'Overview';
    printNow('print-bundle', `IMO_All_Candidates_${info.kinds.map(k => names[k]).join('_')}_Day${x.day}_${x.date}` + ($('style').value === 'dash' ? '_DASHBOARD' : ''));
    window.__bravoBundle = info;
  });
  window.__bravoBuildBundle = buildBundle;

  /* ---------- spreadsheets ---------- */
  function downloadCsv(rows, name) {
    const csv = '﻿' + Papa.unparse(rows);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  $('csvSent').addEventListener('click', () => {
    const S = state.S; if (!S) return;
    const label = k => { const all = [...S.posThemes, ...S.negThemes]; const t = all.find(x => x.key === k); return t ? t.label : k; };
    const cls = k => ([...R.impressionClasses, ...R.nonImpressionClasses].find(c => c.key === k) || {}).label || k;
    downloadCsv(S.items.map(i => ({
      'Candidate': profile().candidateName,
      'Date': i.rec.when ? i.rec.when.toLocaleString('en-GB') : '', 'Agent': i.agent, 'LGA': i.lga, 'Ward': i.wardLabel, 'Polling unit': i.rec.pu,
      'Call outcome': cls(i.cls), 'Feedback (as typed)': i.raw, 'Feedback (cleaned)': i.text, 'Sentiment': i.label === 'positive' ? 'Positive' : 'Negative',
      'Score': i.score.toFixed(2), 'Confidence': i.confidence, 'Decided from': i.basis === 'stance' ? 'Clear statement of support or opposition' : i.basis === 'words' ? 'Words in the note' : 'Call outcome (no opinion words)',
      'Mixed': i.mixed ? 'Yes' : 'No', 'Theme': label(i.theme), 'Words found': i.hits.map(h => h.term).join('; ')
    })), fileName('sent').replace('_Report', '_Feedback') + '.csv');
  });
  $('csvAnswers').addEventListener('click', () => {
    const P = profile();
    const apps = P.appId === 'all' ? IMO_APPS.filter(a => state.files[a.id]) : [IMO_APPS.find(a => a.id === P.appId)];
    const word = { positive: 'Yes', negative: 'No', undecided: 'Undecided' };
    const rows = apps.flatMap(app => ((state.split.log || {})[app.id] || []).map(e => {
      const row = { 'App': app.label, 'Date': e.r.Date, 'Agent': e.r.Agent, 'LGA': e.r.Location, 'Ward': e.r.Ward, 'Contact': e.r.Contact, 'Phone': e.r.Phone, 'Call outcome': e.r.Status, 'Feedback': e.r.Feedback };
      app.candidates.forEach(c => {
        const p = byId[c.id], x = e.read[c.id];
        row[`${p.shortName}: answer`] = !x ? 'Not asked here' : x.how === 'call' ? 'Not reached / call handling' : x.how === 'missing' ? 'Not recorded' : (word[x.verdict] || 'From call outcome');
        row[`${p.shortName}: read from`] = !x ? '' : HOW[x.how] || x.how;
        row[`${p.shortName}: counted as`] = !x ? '' : x.status || '';
      });
      /* Candidates not asked on this app whom the feedback named (the Governor). */
      row['Also named in feedback'] = (e.named || []).map(n => `${byId[n.id].shortName}: ${word[n.verdict] || n.verdict}`).join('; ');
      return row;
    }));
    const d = nameParts({ n: 1, from: 1 }, state.M && state.M.callDate);
    downloadCsv(rows, `Answers_${P.appId === 'all' ? 'ALL_APPS' : apps[0].id.toUpperCase() + '_app'}_${d.date}.csv`);
  });

  /* ---------- start ---------- */
  applyPhotos();
  renderPhotos();
  renderHistory();
  setPageSize($('style').value !== 'classic');
  renderSlots();
  renderSpan();
  fillCandidates();
})();
