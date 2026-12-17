/*
  PROGRESS ACROSS DAYS
  Every time reports are built, the day's totals are saved (js/app.js keeps the
  history in this browser, and it can be downloaded and loaded as a file).
  Once two or more days are saved, each client report and the Imo overview
  gain a "Progress since Day 1" page in the chosen style. A report that covers
  more than one day has a "Day by day" page there instead, with every date.

  TREND.counts(M)                      the totals kept for one day
  TREND.page(series, M, opts, style)   the page; series = [{ date, day, c }]
*/
(function () {
  const C = window.CONTENT;
  const { esc, pct, fmt, ed, longDate, signed } = C.util;
  const KEYS = ['positive', 'volunteer', 'undecided', 'followup', 'negative', 'inapplicable', 'wrongnumber'];

  /* The counts kept for a day. Rates are always worked out from counts, so days
     from different apps can be added together. */
  function counts(M) {
    const c = { dials: M.dials, imp: M.impressions, talk: Math.round(M.talkMinutes * 60), airtime: Math.round(M.airtime) };
    KEYS.forEach(k => { c[k] = M.cls[k] || 0; });
    c.lgas = {};
    M.lgaList.forEach(l => { c.lgas[l.key] = { imp: l.imp, sup: l.sup, neg: l.c.negative }; });
    return c;
  }
  function add(a, b) {
    if (!a) return JSON.parse(JSON.stringify(b));
    const o = { ...a, lgas: { ...a.lgas } };
    ['dials', 'imp', 'talk', 'airtime', ...KEYS].forEach(k => { o[k] = (a[k] || 0) + (b[k] || 0); });
    Object.entries(b.lgas || {}).forEach(([n, v]) => { const x = o.lgas[n] || { imp: 0, sup: 0, neg: 0 }; o.lgas[n] = { imp: x.imp + v.imp, sup: x.sup + v.sup, neg: x.neg + v.neg }; });
    return o;
  }
  function rates(c) {
    const sup = c.positive + c.volunteer, dec = sup + c.undecided + c.negative;
    return { sup, reach: c.dials ? c.imp / c.dials : 0, support: c.imp ? sup / c.imp : 0, net: dec ? Math.round((sup - c.negative) / dec * 100) : 0, decided: dec ? sup / dec : 0 };
  }

  /* ---------- charts ---------- */
  const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 10}" fill="${o.fill}" font-weight="${o.weight || 400}" text-anchor="${o.anchor || 'start'}">${esc(s)}</text>`;
  const svg = (w, h, b) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Poppins, Arial, sans-serif">${b}</svg>`;
  const curve = pts => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');

  /* Two lines on a 0 to 100% scale: support rate and support among decided voters. */
  function lineChart(rows, w, h, k) {
    const L = 40, Rm = 14, top = 14, bot = 34, pw = w - L - Rm, ph = h - top - bot, n = rows.length;
    const x = i => L + (n === 1 ? pw / 2 : pw * i / (n - 1)), y = v => top + ph - ph * v;
    let b = '';
    for (let g = 0; g <= 4; g++) { const v = g / 4; b += `<line x1="${L}" x2="${L + pw}" y1="${y(v)}" y2="${y(v)}" stroke="${k.grid}"/>` + T(L - 6, y(v) + 3.5, Math.round(v * 100) + '%', { anchor: 'end', size: 9, fill: k.mute }); }
    const lines = [['support', k.a, 'Support rate (of voters reached)'], ['decided', k.b, 'Support among decided voters']];
    lines.forEach(([key, col]) => {
      const pts = rows.map((r, i) => [x(i), y(r[key])]);
      b += `<path d="${curve(pts)}" fill="none" stroke="${col}" stroke-width="2.4"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.2" fill="${col}"/>`).join('');
    });
    const last = rows[rows.length - 1];
    b += T(x(n - 1), y(last.support) - 7, pct(last.support), { anchor: 'middle', size: 10, weight: 700, fill: k.a });
    const step = Math.ceil(n / 12);
    rows.forEach((r, i) => { if (i === n - 1 || (i % step === 0 && n - 1 - i >= step)) b += T(x(i), top + ph + 14, r.lab, { anchor: 'middle', size: 9, fill: k.mute }); });
    b += `<rect x="${L}" y="${h - 11}" width="10" height="3" fill="${k.a}"/>` + T(L + 14, h - 6, lines[0][2], { size: 9, fill: k.ink });
    b += `<rect x="${L + 190}" y="${h - 11}" width="10" height="3" fill="${k.b}"/>` + T(L + 204, h - 6, lines[1][2], { size: 9, fill: k.ink });
    return svg(w, h, b);
  }
  /* Voters reached each day (bars) with the running total (line). */
  function barChart(rows, w, h, k) {
    const L = 40, Rm = 46, top = 14, bot = 34, pw = w - L - Rm, ph = h - top - bot, n = rows.length;
    const maxB = Math.max(...rows.map(r => r.imp), 1), maxC = Math.max(...rows.map(r => r.cumImp), 1);
    const bw = Math.min(34, pw / n * 0.6), x = i => L + pw * (i + .5) / n;
    let b = '';
    for (let g = 0; g <= 4; g++) { const yy = top + ph - ph * g / 4; b += `<line x1="${L}" x2="${L + pw}" y1="${yy}" y2="${yy}" stroke="${k.grid}"/>` + T(L - 6, yy + 3.5, fmt(Math.round(maxB * g / 4)), { anchor: 'end', size: 9, fill: k.mute }) + T(L + pw + 6, yy + 3.5, fmt(Math.round(maxC * g / 4)), { size: 9, fill: k.mute }); }
    rows.forEach((r, i) => {
      const hh = ph * r.imp / maxB;
      b += `<rect x="${x(i) - bw / 2}" y="${top + ph - hh}" width="${bw}" height="${hh}" rx="2" fill="${k.bar}"/>`;
      if (n <= 14) b += T(x(i), top + ph - hh - 4, fmt(r.imp), { anchor: 'middle', size: 8.5, weight: 600, fill: k.ink });
    });
    const pts = rows.map((r, i) => [x(i), top + ph - ph * r.cumImp / maxC]);
    b += `<path d="${curve(pts)}" fill="none" stroke="${k.a}" stroke-width="2.2"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.8" fill="${k.a}"/>`).join('');
    const step = Math.ceil(n / 12);
    rows.forEach((r, i) => { if (i === n - 1 || (i % step === 0 && n - 1 - i >= step)) b += T(x(i), top + ph + 14, r.lab, { anchor: 'middle', size: 9, fill: k.mute }); });
    b += `<rect x="${L}" y="${h - 13}" width="10" height="8" fill="${k.bar}"/>` + T(L + 14, h - 6, 'Reached that day (left)', { size: 9, fill: k.ink });
    b += `<rect x="${L + 150}" y="${h - 11}" width="10" height="3" fill="${k.a}"/>` + T(L + 164, h - 6, 'Running total (right)', { size: 9, fill: k.ink });
    return svg(w, h, b);
  }

  /* ---------- what the page says ---------- */
  function prepare(series) {
    let cumImp = 0, cumSup = 0, cumDials = 0;
    return series.map(s => {
      const r = rates(s.c);
      cumImp += s.c.imp; cumSup += r.sup; cumDials += s.c.dials;
      return { ...s, ...r, imp: s.c.imp, dials: s.c.dials, cumImp, cumSup, cumDials };
    });
  }
  const dShort = (d, wd) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { ...(wd ? { weekday: 'short' } : {}), day: 'numeric', month: 'short' }).replace(',', '');
  const pts = v => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)} pts`;
  function summary(rows, who) {
    const first = rows[0], last = rows[rows.length - 1], prev = rows[rows.length - 2];
    const d = last.support - prev.support, d1 = last.support - first.support;
    const dir = v => Math.abs(v) < 0.005 ? 'level with' : v > 0 ? 'up on' : 'down on';
    const best = [...rows].sort((a, b) => b.support - a.support)[0];
    return `Across ${rows.length} days, <b class="hl">${fmt(last.cumImp)}</b> voters have been reached and <b class="hl">${fmt(last.cumSup)}</b> backed ${esc(who)}. Today's support rate of <b class="hl">${pct(last.support)}</b> is ${dir(d)} the day before (${pts(d)}) and ${dir(d1)} Day ${first.day} (${pts(d1)}). The best day so far was Day ${best.day} at ${pct(best.support)}.`;
  }
  /* The same, for a report that covers only the days in rows. */
  function periodSummary(rows, who) {
    const first = rows[0], last = rows[rows.length - 1], s = [...rows].sort((a, b) => b.support - a.support), best = s[0], low = s[s.length - 1];
    const busy = [...rows].sort((a, b) => b.dials - a.dials)[0], d = last.support - first.support;
    return `Calls were made on ${rows.length} days. <b class="hl">${fmt(last.cumImp)}</b> voters were reached and <b class="hl">${fmt(last.cumSup)}</b> backed ${esc(who)}. Support moved from <b class="hl">${pct(first.support)}</b> on ${dShort(first.date)} to <b class="hl">${pct(last.support)}</b> on ${dShort(last.date)} (${pts(d)}). The best day was ${dShort(best.date)} at ${pct(best.support)}${low !== best ? ` and the lowest was ${dShort(low.date)} at ${pct(low.support)}` : ''}. The busiest was ${dShort(busy.date)}, with ${fmt(busy.dials)} dials.`;
  }
  function periodKpis(rows, M) {
    const first = rows[0], last = rows[rows.length - 1], best = [...rows].sort((a, b) => b.support - a.support)[0];
    return [
      ['Days with calls', fmt(rows.length), `${dShort(first.date)} to ${dShort(last.date)}`],
      ['Voters reached', fmt(last.cumImp), `${fmt(Math.round(last.cumImp / rows.length))} a day on average`],
      ['Supportive voters', fmt(last.cumSup), `${pct(last.cumImp ? last.cumSup / last.cumImp : 0)} of voters reached`],
      ['Support, best day', pct(best.support), dShort(best.date, true)],
      ['Net support', signed(M.netSupport), 'All days together'],
      ['Change in support', pts(last.support - first.support), `${dShort(first.date)} to ${dShort(last.date)}`, `${dShort(first.date)} to ${dShort(last.date)}`]
    ];
  }
  function kpis(rows) {
    const first = rows[0], last = rows[rows.length - 1], prev = rows[rows.length - 2];
    return [
      ['Days recorded', fmt(rows.length), `Day ${first.day} to Day ${last.day}`],
      ['Voters reached so far', fmt(last.cumImp), `${fmt(last.imp)} today`],
      ['Supportive so far', fmt(last.cumSup), `${pct(last.cumImp ? last.cumSup / last.cumImp : 0)} of all voters reached`],
      ['Support today', pct(last.support), `${pts(last.support - prev.support)} on the day before`],
      ['Net support today', signed(last.net), `${last.net - prev.net >= 0 ? '+' : ''}${last.net - prev.net} on the day before`],
      ['Since Day ' + first.day, pts(last.support - first.support), 'Change in support rate']
    ];
  }
  function table(rows, cls = '') {
    const show = rows.slice(-10);
    return `<table class="trtab ${cls}"><tr><th>Day</th><th>Date</th><th>Dials</th><th>Reached</th><th>Supportive</th><th>Support</th><th>Net</th><th>Change</th></tr>
      ${show.map((r, i) => { const p = i ? show[i - 1] : rows[rows.length - show.length - 1]; const ch = p ? r.support - p.support : null;
        return `<tr><td>Day ${r.day}</td><td>${new Date(r.date + 'T12:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</td><td>${fmt(r.dials)}</td><td>${fmt(r.imp)}</td><td>${fmt(r.sup)}</td><td><b>${pct(r.support)}</b></td><td>${signed(r.net)}</td><td class="${ch == null ? '' : ch >= 0 ? 'up' : 'dn'}">${ch == null ? '' : pts(ch)}</td></tr>`; }).join('')}</table>${rows.length > 10 ? `<p class="trnote">Last 10 of ${rows.length} days shown.</p>` : ''}`;
  }

  /* Every date in the period, with a total row. More than ten days are set in
     two tables side by side, with fewer columns, so every date still fits. */
  function periodTable(rows, M, cls = '') {
    const last = rows[rows.length - 1], two = rows.length > 10;
    const cols = [
      ['Date', r => dShort(r.date, true), 'All days'], ['Day', r => 'Day ' + r.day, rows.length], ['Dials', r => fmt(r.dials), fmt(last.cumDials)],
      ['Reached', r => fmt(r.imp), fmt(last.cumImp)], !two && ['Supportive', r => fmt(r.sup), fmt(last.cumSup)],
      ['Support', r => `<b>${pct(r.support)}</b>`, `<b>${pct(M.supportRate)}</b>`], ['Net', r => signed(r.net), signed(M.netSupport)],
      !two && ['Change', (r, i) => i ? pts(r.support - rows[i - 1].support) : '', '', (r, i) => !i ? '' : r.support >= rows[i - 1].support ? 'up' : 'dn']
    ].filter(Boolean);
    const part = (from, to) => `<table class="trtab ${cls}${two ? ' sm' : ''}"><tr>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr>
      ${rows.slice(from, to).map((r, k) => `<tr>${cols.map(c => `<td class="${c[3] ? c[3](r, from + k) : ''}">${c[1](r, from + k)}</td>`).join('')}</tr>`).join('')}
      ${to >= rows.length ? `<tr class="tot">${cols.map(c => `<td>${c[2]}</td>`).join('')}</tr>` : ''}</table>`;
    if (!two) return part(0, rows.length);
    const half = Math.ceil((rows.length + 1) / 2);
    return `<div class="trtwo">${part(0, half)}${part(half, rows.length)}</div>`;
  }

  /* ---------- the page, in each style ---------- */
  function page(series, M, opts, style) {
    if (!series || series.length < 2) return '';
    const X = C.ctx(M, opts), th = X.th, P = X.P;
    const multi = X.w.multi, rows = prepare(series).map(r => ({ ...r, lab: multi ? dShort(r.date) : 'Day ' + r.day }));
    const KP = multi ? periodKpis(rows, M) : kpis(rows), tab = cls => multi ? periodTable(rows, M, cls) : table(rows, cls);
    const long = multi && rows.length > 10;
    const who = P.id === 'imo' ? 'the candidates' : P.shortName, text = (multi ? periodSummary : summary)(rows, who);
    const title = multi ? 'Day by day' : `Progress since Day ${rows[0].day}`;
    const id = (opts.prefix || 'v') + 'trend';
    const light = { a: th.brand, b: '#2EA44F', bar: th.brandSoft === '#FFFFFF' ? '#DDD' : mixSoft(th.brand), grid: '#E7E3F1', mute: '#7D8399', ink: '#1C1340' };

    if (style === 'classic') {
      const K = window.CLASSIC, sub = P.submissionLabel;
      return K.page('p-trend', K.smallHeader(M, X, multi ? X.dateText : 'Progress across days', title, sub) + `<div class="body">
        <div class="kpis six">${KP.map(([l, v, n]) => K.kpi([l, v, n, th.brand])).join('')}</div>
        <div class="row g-trend">
          ${K.card('Support by day', 'Support rate and support among decided voters', lineChart(rows, 470, long ? 150 : 230, light))}
          ${K.card('Voters reached', 'Each day and running total', barChart(rows, 470, long ? 150 : 230, light))}
        </div>
        <div class="row g-trend2">
          ${K.card(multi ? 'Every date in the period' : 'Day by day', '', tab(''))}
          ${K.panel('What the trend tells us', id, text)}
        </div></div>` + K.footer(M, X, sub));
    }
    if (style === 'dash') {
      const D = window.DASH;
      const S = { nav: [{ icon: 'grid', label: 'Overview' }, { icon: 'pin', label: 'Ward support' }, { icon: 'chat', label: 'Voter voices' }, { icon: 'trend', label: 'Progress' }], submission: P.submissionLabel };
      const body = `<div class="dkpis">${KP.slice(0, 4).map(([l, v, n]) => `<div class="dkpi"><span>${esc(l)}</span><b style="color:${th.brand}">${v}</b><em>${n}</em></div>`).join('')}</div>
        ${D.card('Support by day', multi ? X.dateText : `Day ${rows[0].day} to Day ${rows[rows.length - 1].day}`, lineChart(rows, 594, long ? 150 : 220, light))}
        ${D.card('Voters reached', 'Each day and running total', barChart(rows, 594, long ? 140 : 210, light))}
        ${D.card(multi ? 'Every date in the period' : 'Day by day', '', tab('dash'))}
        ${D.redText('What the trend tells us', multi ? X.dayText : 'Since Day ' + rows[0].day, id, text)}`;
      return D.shell(M, X, S, 3, { eyebrow: multi ? X.dayText : 'Progress across days', title }, body);
    }
    return window.buildHighlightProgress(rows, M, X, { kpis: KP, summary: ed(id, text), line: k => lineChart(rows, 690, multi ? 170 : 220, k), bars: k => barChart(rows, 690, multi ? 160 : 200, k), table: tab('dark') });
  }
  function mixSoft(hex) { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v * .35 + 255 * .65)); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); }

  window.TREND = { counts, add, rates, page };
})();
