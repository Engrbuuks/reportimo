/*
  HIGHLIGHTS STYLE
  Portrait magazine pages in the look of an annual-report "Highlights of the
  year" spread: a dark gradient page, big accent numbers, thin line icons,
  hairline dividers and two coloured call-out blocks.

  buildHighlightReports(M, opts)  the client report for one candidate (cover + 5 pages)
  buildImoOverview(D, opts)       every call together, broken down by candidate (cover + 5 pages)

  The infographics and written findings come from js/insights.js.

  The numbers and the written commentary come from js/content.js, so they
  match the Classic and Dashboard styles exactly.
*/
(function () {
  const C = window.CONTENT, R = window.RULES;
  const { esc, pct, fmt, naira, ed, longDate, share, signed } = C.util;

  /* ---------- colour helpers ---------- */
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mixC = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
  const onColor = h => lum(h) > .42 ? '#14193A' : '#FFFFFF';

  /* The look: dark page, one bright accent, an olive and an orange call-out. */
  const IMO_LOOK = { bgTop: '#151A45', bgMid: '#222C66', bgBot: '#344584', accent: '#A6D13A', box1: '#BEBA35', box2a: '#F7A43C', box2b: '#EC7826' };
  function lookFor(th) {
    const bgTop = mixC(th.headerFrom, '#000000', .15);
    return { bgTop, bgMid: th.headerMid, bgBot: mixC(th.headerTo, th.headerMid, .35), accent: th.highlight, box1: th.highlight, box2a: '#F7A43C', box2b: '#EC7826' };
  }

  /* ---------- line icons ---------- */
  const IC = {
    people: '<circle cx="12" cy="7.5" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="4.8" cy="10" r="2.2"/><path d="M1 18.5a4.2 4.2 0 0 1 5-4"/><circle cx="19.2" cy="10" r="2.2"/><path d="M23 18.5a4.2 4.2 0 0 0-5-4"/>',
    up: '<path d="M12 21V4"/><path d="m5 10 7-7 7 7"/>',
    board: '<circle cx="5" cy="5" r="2"/><path d="M5 8v6l-2 7M5 14l2 7"/><path d="M5 10l5-2"/><rect x="9" y="3" width="13" height="10" rx="1"/><path d="M15.5 13v4"/>',
    phone: '<path d="M5 3h3l2 5-2.5 1.5a11 11 0 0 0 7 7L16 14l5 2v3a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M8 11h8M8 14h5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    hand: '<path d="M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V11M16 11V8a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.5 14a1.6 1.6 0 0 1 2.5-2l1 1.2"/>',
    scale: '<path d="M12 3v18M5 21h14M4 7h16"/><path d="m4 7-3 7a3.5 3.5 0 0 0 6 0zM20 7l-3 7a3.5 3.5 0 0 0 6 0z"/>',
    naira: '<path d="M7 20V4l10 16V4M4 10h16M4 14h16"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    quote: '<path d="M4 17c0-6 2-9 6-10M14 17c0-6 2-9 6-10"/><circle cx="6" cy="16" r="2.5"/><circle cx="16" cy="16" r="2.5"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'
  };
  const icon = (k, col, s = 46, sw = 1.5) => `<svg class="hic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;

  /* ---------- small charts drawn for a dark page ---------- */
  function hBars(rows, w, o = {}) {
    const lab = o.labW || 130, note = o.noteW || 74, bh = o.barH || 14, gap = o.gap || 9;
    const bw = w - lab - note - 8, max = o.max || Math.max(...rows.map(r => r.v), 0.0001);
    const h = rows.length * (bh + gap);
    let b = '';
    rows.forEach((r, i) => {
      const y = i * (bh + gap);
      const len = Math.max(r.v > 0 ? 2 : 0, r.v / max * bw);
      b += `<text x="${lab - 8}" y="${y + bh / 2 + 4}" text-anchor="end" font-size="11" fill="#FFFFFF" opacity=".92">${esc(r.label)}</text>`;
      b += `<rect x="${lab}" y="${y}" width="${bw}" height="${bh}" rx="${bh / 2}" fill="#FFFFFF" opacity=".09"/>`;
      b += `<rect x="${lab}" y="${y}" width="${len}" height="${bh}" rx="${bh / 2}" fill="${r.color}"/>`;
      b += `<text x="${lab + bw + 8}" y="${y + bh / 2 + 4}" font-size="11" font-weight="600" fill="#FFFFFF">${esc(r.note)}</text>`;
    });
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Poppins, Arial, sans-serif">${b}</svg>`;
  }
  /* A single 100% bar split into segments, with a legend under it. */
  function splitBar(segs, w, o = {}) {
    const h = o.h || 22, tot = segs.reduce((a, s) => a + s.v, 0) || 1;
    let x = 0, b = '';
    segs.forEach(s => {
      const sw = s.v / tot * w; if (sw <= 0) return;
      b += `<rect x="${x}" y="0" width="${sw}" height="${h}" fill="${s.color}"/>`;
      if (sw > 36) b += `<text x="${x + sw / 2}" y="${h / 2 + 4}" text-anchor="middle" font-size="10" font-weight="700" fill="${onColor(s.color)}">${pct(s.v / tot)}</text>`;
      x += sw;
    });
    const bar = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Poppins, Arial, sans-serif"><clipPath id="sbc${w}${h}"><rect width="${w}" height="${h}" rx="${h / 2}"/></clipPath><g clip-path="url(#sbc${w}${h})">${b}</g></svg>`;
    const lg = segs.filter(s => s.v > 0).map(s => `<span><i style="background:${s.color}"></i>${esc(s.label)} <b>${fmt(s.v)}</b></span>`).join('');
    return `${bar}<div class="hlg">${lg}</div>`;
  }
  /* The hourly calling curve, drawn large and faint across the foot of the
     first page where the template has its photograph. */
  function skyline(M, col) {
    const H = (M.hourly || []).filter(h => h.dials > 0);
    if (H.length < 2) return '';
    const w = 794, h = 300, max = Math.max(...H.map(x => x.dials));
    const pts = H.map((x, i) => [i / (H.length - 1) * w, h - 30 - x.dials / max * (h - 80)]);
    let d = `M0 ${h} L0 ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const cx = (x0 + x1) / 2; d += ` C${cx} ${y0} ${cx} ${y1} ${x1} ${y1}`; }
    d += ` L${w} ${h} Z`;
    let line = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const cx = (x0 + x1) / 2; line += ` C${cx} ${y0} ${cx} ${y1} ${x1} ${y1}`; }
    return `<svg class="sky" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".30"/><stop offset="1" stop-color="${col}" stop-opacity=".02"/></linearGradient></defs><path d="${d}" fill="url(#skyg)"/><path d="${line}" fill="none" stroke="${col}" stroke-opacity=".55" stroke-width="2"/></svg>`;
  }

  /* The LGA map drawn for a dark page. */
  function darkMap(M, L, w, h, focus, o = {}) {
    if (!window.lgaMap) return '';
    const values = {};
    M.lgaList.filter(l => l.imp > 0 && (!focus || focus.includes(l.key))).forEach(l => { values[l.key] = { v: l.supportRate, text: pct(l.supportRate) }; });
    return window.lgaMap(values, { w, h, focus, from: mixC(L.bgMid, '#FFFFFF', .22), to: L.accent, other: mixC(L.bgTop, '#FFFFFF', .07), line: L.bgTop, ink: '#FFFFFF', inkOnLight: '#14193A', legendInk: '#FFFFFF', edge: 'rgba(255,255,255,.35)', title: 'Support rate', ...o });
  }

  /* ---------- page frame ---------- */
  let pageNo = 0;
  function page(L, o, body) {
    pageNo++;
    const bg = `background: radial-gradient(120% 60% at 85% 0%, ${mixC(L.bgMid, '#FFFFFF', .10)} 0%, transparent 60%), linear-gradient(180deg, ${L.bgTop} 0%, ${L.bgMid} 55%, ${L.bgBot} 100%);`;
    return `<section class="hlpage" style="${bg}--acc:${L.accent};--box1:${L.box1};--box1ink:${onColor(L.box1)};--box2a:${L.box2a};--box2b:${L.box2b}">
      ${o.sky || ''}
      <header class="hrun"><span>${esc(o.run)}</span><span>${esc(o.right || '')}</span></header>
      <div class="hbody">
        <div class="htitle">${o.face ? `<div class="hface"><img src="${o.face}" alt=""></div>` : ''}<div><h1>${esc(o.title)}</h1>${o.sub ? `<div class="hsub">${o.sub}</div>` : ''}</div></div>
        ${body}
      </div>
      <footer class="hfoot"><span>${esc(o.foot)}</span><span class="pn">${String(pageNo).padStart(2, '0')}</span></footer>
    </section>`;
  }
  const stat = (big, label, o = {}) => `<div class="hstat ${o.cls || ''}">${o.icon ? icon(o.icon, o.iconCol || 'var(--acc)', o.iconSize || 46) : ''}<div><div class="hbig${o.small ? ' sm' : ''}">${big}</div><div class="hlab">${label}</div></div></div>`;
  const box1 = (html, o = {}) => `<div class="hbox b1 ${o.cls || ''}">${o.icon ? icon(o.icon, 'currentColor', 54, 1.3) : ''}<div class="btxt">${html}</div></div>`;
  const box2 = (big, html, o = {}) => `<div class="hbox b2 ${o.cls || ''}"><div class="b2big">${big}</div><div class="btxt">${html}</div>${o.icon ? icon(o.icon, 'rgba(255,255,255,.45)', 64, 1.2) : ''}</div>`;
  const acc = s => `<b class="acc">${s}</b>`;


  /* ---------- infographics and insights (js/insights.js) ---------- */
  const darkK = L => ({ ink: '#FFFFFF', mute: 'rgba(255,255,255,.72)', grid: 'rgba(255,255,255,.24)', track: 'rgba(255,255,255,.13)', acc: L.accent, bar: 'rgba(255,255,255,.55)', light: false });
  const TONE = { good: '#7BC86C', watch: '#F7A43C', act: null };
  /* "About 7 in 20": a share of twenty, for the plain-words column. */
  const in20 = (a, b) => b ? Math.round(a / b * 20) : 0;
  function insightList(items, id, L) {
    return `<div class="hins">${items.map((x, i) => { const col = TONE[x.tone] || L.accent; return `<div class="hi" data-drop style="--t:${col}"><div class="hin">${String(i + 1).padStart(2, '0')}</div><div><div class="hih">${icon(x.icon in IC ? x.icon : 'star', col, 18, 1.9)}<span>${x.head}</span></div>${ed(id + i, x.text, 'div', 'hit')}</div></div>`; }).join('')}</div>`;
  }
  function actionTiles(items, id) {
    return `<div class="hacts">${items.map((x, i) => `<div class="hact ${i % 3 === 0 ? 'b1' : 'b2'}">${icon(x.icon in IC ? x.icon : 'star', 'currentColor', 30, 1.4)}<div><b>${x.head}</b>${ed(id + i, x.text, 'div', 'hat')}</div></div>`).join('')}</div>`;
  }
  /* The zones of the focus chart, each with the places that fall in it. */
  function zoneList(Q, L) {
    const Z = window.INSIGHTS.ZONES;
    return `<div class="hzones">${['push', 'battle', 'hold', 'hard'].map(z => {
      const list = Q.L.filter(l => l.zone === z).sort((a, b) => b.imp - a.imp);
      return `<div class="hz${z === 'push' ? ' on' : ''}"><b>${Z[z].label}</b><em>${Z[z].note}</em><span>${list.length ? list.slice(0, 6).map(l => esc(l.key)).join(', ') + (list.length > 6 ? ` +${list.length - 6}` : '') : '—'}</span></div>`;
    }).join('')}</div>`;
  }
  /* Page: the day in pictures (funnel, gauges, twenty voters, hours, no contact). */
  function picturesPage(M, X, L, meta, o = {}) {
    const IN = window.INSIGHTS, G = IN.g, k = darkK(L), c = M.cls;
    const fun = G.funnel(M, 380, k, { c1: mixC(L.bgMid, '#FFFFFF', .32), c2: '#3B82F6', c3: '#F2A81D', c4: '#7BC86C', rowH: 40, labW: 124 });
    const gauges = `<div class="hgauges">${G.gauge(M.reachRate, 'of dials reached someone', k, { w: 148, color: '#FFFFFF' })}${G.gauge(M.supportAmongDecided, 'of decided voters supportive', k, { w: 148 })}</div>`;
    const lift = col => lum(col) < .06 ? mixC(col, '#FFFFFF', .55) : col;
    const segs = X.impClasses.map(cl => ({ label: cl.label, v: c[cl.key], color: lift(cl.color) }));
    const open = c.undecided + c.followup;
    const words = [
      [in20(M.supportive, M.impressions), o.backLabel || `back ${esc(X.P.shortName)}`, L.accent],
      [in20(open, M.impressions), 'are still open to persuasion', '#F7A43C'],
      [in20(c.negative, M.impressions), 'are openly opposed', '#F08A5D']
    ];
    const non = R.nonImpressionClasses.map(k2 => ({ label: k2.label, v: c[k2.key] || 0, color: k2.color })).filter(x => x.v > 0);
    const strip = G.hourStrip(M, 690, k, { h: 108 });
    const H = IN.candidate(M, X, null).find(x => x.icon === 'clock');
    return page(L, meta, `
      <div class="hsec hfun"><div><div class="hsect">${icon('target', 'var(--acc)', 24)} From dial to supporter</div>${fun}</div>${gauges}</div>
      <div class="hsec"><div class="hsect">${icon('people', 'var(--acc)', 24)} Out of every 20 voters ${o.engaged || 'engaged'}</div>
        <div class="hpic"><div>${G.pictogram(segs, k, { size: 27, gx: 7, gy: 8 })}</div>
        <div class="hwords">${words.map(([n, t, col]) => `<div><b style="color:${col}">${n}</b><span>in 20 ${t}</span></div>`).join('')}</div></div></div>
      ${strip ? `<div class="hsec"><div class="hsect">${icon('clock', 'var(--acc)', 24)} When voters picked up <small>each column is the dials in that hour; the filled part reached someone</small></div>${strip}</div>` : ''}
      ${non.length ? `<div class="hsec"><div class="hsect">${icon('phone', 'var(--acc)', 24)} Why ${fmt(M.nonImpressions)} calls reached no one</div>${splitBar(non, 690, { h: 18 })}</div>` : ''}
      <div class="hboxes">
        ${box1(H ? `${acc(H.head)}. ${H.text}` : `${acc(pct(M.reachRate))} of dials reached someone ${X.w.now}.`, { icon: 'clock' })}
        ${box2(fmt(M.qualified), `voters took a clear side ${X.w.now}: ${fmt(M.supportive)} for and ${fmt(c.negative)} against`, { icon: 'scale' })}
      </div>`);
  }
  /* Page: where to focus, what the day tells us and the next steps. */
  function insightsPage(M, X, L, meta, items, acts, id, o = {}) {
    const IN = window.INSIGHTS, k = darkK(L);
    let Q = o.Q || IN.quadrant(M); if (!o.Q && Q.L.length < 3) Q = IN.quadrant(M, 'ward');
    const colorOf = Q.level === 'ward' ? (() => L.accent) : (key => lum(X.colorOf(key)) < .06 ? mixC(X.colorOf(key), '#FFFFFF', .55) : X.colorOf(key));
    const quad = Q.L.length >= 2 ? IN.g.quadrant(Q, 410, 270, k, colorOf, { labels: o.labels || 10 }) : '';
    return page(L, meta, `
      ${quad ? `<div class="hsec hmaprow hq2"><div><div class="hsect">${icon('target', 'var(--acc)', 24)} Where to focus <small>${Q.level === 'ward' ? 'wards' : 'LGAs'} by support and voters still open</small></div>${quad}</div>${zoneList(Q, L)}</div>` : ''}
      <div class="hsec"><div class="hsect">${icon('chat', 'var(--acc)', 24)} What ${X.w.the} tells us</div>${insightList(items, id, L)}</div>
      ${acts.length ? `<div><div class="hsect">${icon('up', 'var(--acc)', 24)} Next steps</div>${actionTiles(acts, id + 'a')}</div>` : ''}`);
  }

  /* ---------- cover ----------
     The Governor's photo (window.IMO_COVER.photo, set from js/profiles.js or the
     Photos step) with the report title, the day and two headline numbers. */
  function cover(L, o) {
    const G = window.IMO_COVER || {};
    const bg = `background: radial-gradient(90% 55% at 100% 20%, ${mixC(L.bgMid, '#FFFFFF', .14)} 0%, transparent 65%), linear-gradient(160deg, ${L.bgTop} 0%, ${L.bgMid} 60%, ${L.bgBot} 100%);`;
    return `<section class="hlpage hcover" style="${bg}--acc:${L.accent};--box1:${L.box1};--box1ink:${onColor(L.box1)};--box2a:${L.box2a};--box2b:${L.box2b}">
      ${o.sky || ''}
      <header class="hrun"><span>${esc(o.run)}</span><span>${esc(o.date)}</span></header>
      <div class="cvbody">
        <div class="cvleft">
          <div class="cvtop"><div class="cveye">Imo State · Voters Engagement</div>
          <h1 class="cvtitle">${esc(o.title)}</h1>
          <div class="cvname">${esc(o.name)}</div>
          <div class="cvsub">${esc(o.sub)}</div></div>
          <div class="cvday"><b>${o.day}</b><span>${esc(o.date)}</span></div>
          <div class="cvcand">${o.face ? `<div class="cvface"><img src="${o.face}" alt=""></div>` : ''}<div class="cvlogos">${o.logo ? `<img src="${o.logo}" alt="">` : ''}<img src="assets/common/bravo.png" alt=""></div></div>
        </div>
        ${G.photo ? `<figure class="cvphoto"><div class="cvframe"><img src="${G.photo}" alt=""></div><figcaption>${esc(G.caption || '')}</figcaption></figure>` : ''}
      </div>
      <div class="hboxes cvboxes">
        ${box2(o.big1, o.lab1, { icon: o.icon1 || 'phone' })}
        ${box1(`<div class="cvbig">${o.big2}</div>${o.lab2}`, { icon: o.icon2 || 'target' })}
      </div>
      <footer class="hfoot"><span>Powered by Bravo AEMS · Confidential</span><span>${esc(o.foot || '')}</span></footer>
    </section>`;
  }

  /* ---------- one candidate's client report ---------- */
  window.buildHighlightReports = function (M, opts) {
    const X = C.ctx(M, opts); pageNo = 0;
    const P = X.P, th = X.th, L = lookFor(th), c = M.cls;
    const date = X.dateText;
    const run = `Voters Engagement · ${X.dayText} · ${P.submissionLabel}`;
    const foot = `${P.candidateTitle} ${P.candidateName} · ${P.constituency}`;
    const F = C.lgaFacts(M);
    const pages = [];

    // 0. Cover
    pages.push(cover(L, { run, date, day: X.dayText, title: X.w.report, name: `${({ Honorable: 'Hon. ', 'Distinguished Senator': 'Sen. ', President: 'President ', Governor: 'Gov. ' })[P.candidateTitle] || ''}${P.candidateName}`, sub: P.constituency,
      face: P.candidateFace, logo: P.partyLogo, sky: skyline(M, L.accent), foot: P.submissionLabel,
      big1: fmt(M.impressions), lab1: 'voters engaged in conversation ' + X.w.now, big2: pct(M.supportRate), lab2: `of voters engaged back ${esc(P.shortName)}` }));

    // 1. Highlights of the day
    /* Dark colours (a dark Volunteer colour) are lifted so they show on the dark page. */
    const lift = col => lum(col) < .06 ? mixC(col, '#FFFFFF', .55) : col;
    const mix = X.impClasses.map(k => ({ label: k.label, v: c[k.key], color: lift(k.color) }));
    pages.push(page(L, { run, right: date, title: `Highlights of ${X.w.the}`, sub: `${esc(P.candidateName)} · ${esc(P.constituency)}`, face: P.candidateFace, foot, sky: skyline(M, L.accent) }, `
      <div class="hrow two">
        ${stat(`${fmt(M.impressions)} voters`, `engaged in conversation ${X.w.now}, each with a recorded impression`)}
        ${stat(`${pct(M.supportRate)}`, `of voters engaged back ${esc(P.shortName)}: ${acc(fmt(M.supportive))} supportive voters`, { icon: 'target' })}
      </div>
      <div class="hrow two">
        ${stat(`${fmt(c.volunteer)}`, `${acc('volunteers')} ready to work or mobilise for the campaign`, { icon: 'people', small: true })}
        ${stat(`${signed(M.netSupport)}`, `${acc('net support score')}: supportive minus negative, as a share of decided voters`, { icon: 'scale', small: true })}
      </div>
      <div class="hrow two">
        ${stat(`${fmt(c.undecided + c.followup)}`, `${acc('persuadable voters')}: ${fmt(c.undecided)} undecided and ${fmt(c.followup)} to call back`, { icon: 'up', small: true })}
        ${stat(`${pct(M.negativeRate, 1)}`, `${acc('openly opposed')}, ${fmt(c.negative)} of the voters engaged`, { icon: 'board', small: true })}
      </div>
      <div class="hmix"><div class="hmixt">How every conversation ended</div>${splitBar(mix, 690)}</div>
      ${(() => {
        const many = F.lgas.length > 1;
        const list = many ? [...F.lgas].sort((a, b) => b.supportRate - a.supportRate).slice(0, 12).map(l => ({ label: l.key, v: l.supportRate, note: `${pct(l.supportRate)} · n=${fmt(l.imp)}`, color: lift(X.colorOf(l.key)) }))
          : [...C.wardFacts(M).top].sort((a, b) => b.supportRate - a.supportRate).slice(0, 8).map(w => ({ label: w.label, v: w.supportRate, note: `${pct(w.supportRate)} · n=${fmt(w.imp)}`, color: L.accent }));
        return list.length ? `<div class="hsec"><div class="hsect">${icon('pin', 'var(--acc)', 24)} Support by ${many ? 'LGA' : 'ward'}${many && F.lgas.length > 12 ? ' <small>12 strongest</small>' : ''}</div>${hBars(list, 690, { labW: 170, noteW: 96, max: 1, barH: 10, gap: 6 })}</div>` : '';
      })()}
      <div class="hboxes">
        ${box1(ed('hl-tells', C.T.tells(M, X)), { icon: 'chat' })}
        ${box2(`${F.lgas.length} LGA${F.lgas.length === 1 ? '' : 's'}`, F.best && F.lgas.length > 1 ? `reached ${X.w.now}. Strongest support in <b>${esc(F.best.key)}</b> at ${pct(F.best.supportRate)}` : `reached ${X.w.now}, ${fmt(M.dials)} dials in all`, { icon: 'pin' })}
      </div>`));

    // 1b. The day in pictures, and 1c. Key insights
    if (window.INSIGHTS) {
      pages.push(picturesPage(M, X, L, { run, right: date, title: `${X.w.multi ? 'The period' : 'The day'} in pictures`, sub: `${esc(P.candidateName)} · ${esc(P.constituency)}`, face: P.candidateFace, foot }));
      const items = window.INSIGHTS.candidate(M, X, opts.prev).slice(0, 6);
      pages.push(insightsPage(M, X, L, { run, right: date, title: 'Key insights', sub: `What ${X.w.the} tells us and what to do next`, face: P.candidateFace, foot }, items, window.INSIGHTS.actions(M, X), 'hl-ins'));
    }

    // 2. Where support is strongest
    const lgas = [...F.lgas].sort((a, b) => b.supportRate - a.supportRate);
    const W = C.wardFacts(M);
    const wards = [...W.top].sort((a, b) => b.supportRate - a.supportRate).slice(0, 12);
    pages.push(page(L, { run, right: date, title: 'Where support is strongest', sub: 'Support rate: Positive and Volunteer as a share of voters engaged', foot }, `
      <div class="hsec hmaprow"><div>${darkMap(M, L, 330, 250, P.lgas.map(l => l.name))}</div>
        <div><div class="hsect">${icon('pin', 'var(--acc)', 26)} By LGA</div>
        ${hBars(lgas.slice(0, 14).map(l => ({ label: l.key, v: l.supportRate, note: `${pct(l.supportRate)} · n=${fmt(l.imp)}`, color: lift(X.colorOf(l.key)) })), 340, { labW: 120, noteW: 84, max: 1, barH: lgas.length > 8 ? 9 : 14, gap: lgas.length > 8 ? 5 : 10 })}${lgas.length > 14 ? `<p class="hnone">${lgas.length - 14} more LGAs on the map.</p>` : ''}</div>
      </div>
      <div class="hsec"><div class="hsect">${icon('grid', 'var(--acc)', 26)} Warmest wards${W.omitted > 0 ? ' <small>(wards with the most conversations)</small>' : ''}</div>
        ${hBars(wards.map(w => ({ label: w.label, v: w.supportRate, note: `${pct(w.supportRate)} · n=${fmt(w.imp)}`, color: L.accent })), 690, { labW: 200, noteW: 96, max: 1, barH: 12, gap: 8 })}
      </div>
      ${lgas.length ? `<div class="hsec"><div class="hsect">${icon('up', 'var(--acc)', 26)} Where the persuadable voters are <small>undecided and call backs</small></div>
        ${hBars([...F.lgas].sort((a, b) => b.persuadable - a.persuadable).slice(0, 10).map(l => ({ label: l.key, v: l.persuadable, note: `${fmt(l.persuadable)} · ${pct(share(l.persuadable, l.imp))}`, color: '#F7A43C' })), 690, { labW: 150, noteW: 96, barH: 11, gap: 7 })}</div>` : ''}
      <div class="hboxes">
        ${box1(ed('hl-wards', C.T.wardsig(M, X)), { icon: 'target' })}
        ${box2(fmt(W.pers ? W.pers.persuadable : 0), W.pers ? `persuadable voters in <b>${esc(W.pers.label)}</b>, the biggest pool to win over` : 'persuadable voters', { icon: 'up' })}
      </div>`));

    // 3. What voters are saying
    /* Up to eight voices: the five picked for the report, then more from the pool,
       never repeating a note. The fit pass leaves out the last ones if space runs out. */
    const quotes = C.H.quotes(M, X);
    const seenQ = new Set(M.quotes.map(q => q.fb.toLowerCase()));
    (M.quotePool || []).forEach(q => {
      if (quotes.length >= 8 || seenQ.has(q.fb.toLowerCase())) return;
      seenQ.add(q.fb.toLowerCase());
      quotes.push(...C.H.quotes({ quotes: [q] }, X));
    });
    const needs = M.needs.filter(n => n.total > 0).slice(0, 6);
    const grv = M.grievances.filter(g => g.total > 0).slice(0, 4);
    pages.push(page(L, { run, right: date, title: 'What voters are saying', sub: 'Taken from the feedback agents recorded on each call', foot }, `
      <div class="hquotes">${quotes.map((q, i) => `<div class="hq" data-drop>${icon('quote', 'var(--acc)', 22)}<div><div class="qt">${ed('hl-q' + i, q.text)}</div><div class="qm">${q.meta}</div></div></div>`).join('') || '<p class="hnone">No quotable feedback ' + X.w.on + '.</p>'}</div>
      ${(() => {
        /* How voters feel: every opinion note read by the sentiment engine. */
        const S = window.analyseSentiment ? window.analyseSentiment(M) : null;
        if (!S || !S.total) return '';
        const th2 = [...S.posThemes.filter(t => t.n).slice(0, 3).map(t => ({ label: t.label, v: t.n, note: fmt(t.n), color: '#7BC86C' })),
          ...S.negThemes.filter(t => t.n).slice(0, 3).map(t => ({ label: t.label, v: t.n, note: fmt(t.n), color: '#F08A5D' }))];
        return `<div class="hsec"><div class="hsect">${icon('chat', 'var(--acc)', 26)} How voters feel <small>${fmt(S.total)} notes with an opinion · net sentiment ${signed(S.net)}</small></div>
          ${splitBar([{ label: 'Positive', v: S.pos.length, color: '#7BC86C' }, { label: 'Negative', v: S.neg.length, color: '#F08A5D' }], 690, { h: 18 })}
          <div style="margin-top:10px">${hBars(th2, 690, { labW: 250, noteW: 50, barH: 10, gap: 6 })}</div></div>`;
      })()}
      ${needs.length || grv.length ? `<div class="hrow two tight">
        <div class="hsec"><div class="hsect">${icon('hand', 'var(--acc)', 26)} Needs and requests <small>${fmt(M.needVoters)} voters</small></div>
          ${needs.length ? hBars(needs.map(n => ({ label: n.label, v: n.total, note: fmt(n.total), color: L.accent })), 330, { labW: 170, noteW: 36, barH: 11, gap: 8 }) : '<p class="hnone">No needs raised ' + X.w.on + '.</p>'}
        </div>
        <div class="hsec"><div class="hsect">${icon('board', 'var(--acc)', 26)} Grievances heard</div>
          ${grv.length ? hBars(grv.map(g => ({ label: g.label, v: g.total, note: fmt(g.total), color: '#F08A5D' })), 330, { labW: 170, noteW: 36, barH: 11, gap: 8 }) : '<p class="hnone">No grievances detected ' + X.w.inFeedback + '.</p>'}
        </div>
      </div>` : ''}
      <div class="hboxes">
        ${box1(ed('hl-act', `${X.w.Now} ${acc(pct(M.supportAmongDecided))} of decided voters back ${esc(P.shortName)}. Call back the ${fmt(c.followup)} follow ups and the ${fmt(c.undecided)} undecided first.`), { icon: 'phone' })}
        ${box2(fmt(c.volunteer), `volunteers to engage within 48 hours to mobilise their communities`, { icon: 'people' })}
      </div>`));

    return { avoc: pages.join(''), theme: th };
  };

  /* ---------- progress across days (js/pages_trend.js supplies the parts) ---------- */
  window.buildHighlightProgress = function (rows, M, X, parts) {
    const P = X.P, imo = P.id === 'imo', L = imo ? IMO_LOOK : lookFor(X.th);
    const date = X.dateText;
    const run = imo ? `Imo Voters Engagement · ${X.dayText} · Bravo's Submission` : `Voters Engagement · ${X.dayText} · ${P.submissionLabel}`;
    const foot = imo ? 'Bravo AEMS · All candidates' : `${P.candidateTitle} ${P.candidateName} · ${P.constituency}`;
    const k = { a: L.accent, b: '#FFFFFF', bar: 'rgba(255,255,255,.22)', grid: 'rgba(255,255,255,.14)', mute: 'rgba(255,255,255,.72)', ink: '#FFFFFF' };
    const K = parts.kpis, last = rows[rows.length - 1];
    /* A report on several days: each date in the period, with its own figures. */
    if (X.w.multi) return page(L, { run, right: date, title: 'Day by day', sub: `${date} · ${fmt(rows.length)} days with calls`, face: imo ? '' : P.candidateFace, foot }, `
      <div class="hrow two">
        ${stat(K[1][1], `${acc('voters reached')}, ${K[1][2]}`, { icon: 'phone', small: true })}
        ${stat(K[3][1], `${acc('support on the best day')}, ${K[3][2]}`, { icon: 'up', small: true })}
      </div>
      <div class="hsec"><div class="hsect">${icon('grid', 'var(--acc)', 24)} Every date in the period</div>${parts.table}</div>
      <div class="hsec"><div class="hsect">${icon('target', 'var(--acc)', 24)} Support by day</div>${parts.line(k)}</div>
      ${rows.length <= 10 ? `<div class="hsec"><div class="hsect">${icon('people', 'var(--acc)', 24)} Voters reached, each day and in total</div>${parts.bars(k)}</div>` : ''}
      <div class="hboxes">
        ${box1(parts.summary, { icon: 'chat' })}
        ${box2(K[5][1], `change in support rate from ${K[5][3]}`, { icon: 'up' })}
      </div>`);
    return page(L, { run, right: date, title: `Progress since Day ${rows[0].day}`, sub: `${fmt(rows.length)} days recorded · Day ${rows[0].day} to Day ${last.day}`, face: imo ? '' : P.candidateFace, foot }, `
      <div class="hrow two">
        ${stat(K[1][1], `${acc('voters reached so far')}, ${K[1][2]}`, { icon: 'phone', small: true })}
        ${stat(K[2][1], `${acc('supportive voters so far')}, ${K[2][2]}`, { icon: 'people', small: true })}
      </div>
      <div class="hrow two">
        ${stat(K[3][1], `${acc('support today')}, ${K[3][2]}`, { icon: 'up', small: true })}
        ${stat(K[4][1], `${acc('net support today')}, ${K[4][2]}`, { icon: 'scale', small: true })}
      </div>
      <div class="hsec"><div class="hsect">${icon('target', 'var(--acc)', 24)} Support by day</div>${parts.line(k)}</div>
      <div class="hsec"><div class="hsect">${icon('grid', 'var(--acc)', 24)} Voters reached, each day and in total</div>${parts.bars(k)}</div>
      <div class="hboxes">
        ${box1(parts.summary, { icon: 'chat' })}
        ${box2(K[5][1], `change in support rate since Day ${rows[0].day}`, { icon: 'up' })}
      </div>`);
  };

  /* ---------- the Imo overview: every call, broken down by candidate ---------- */
  /* D = { M: all calls, each counted once, cands: [{ P, M }] }. One call can ask
     about several candidates, so the candidates' figures add up to more than M. */
  window.buildImoOverview = function (D, opts) {
    const M = D.M, L = IMO_LOOK; pageNo = 0;
    const X = C.ctx(M, opts);
    const c = M.cls, date = X.dateText;
    const run = `Imo Voters Engagement · ${X.dayText} · Bravo's Submission`;
    const foot = 'Bravo AEMS · All candidates';
    const all = [...R.impressionClasses, ...R.nonImpressionClasses].map(k => ({ key: k.key, label: k.label, color: k.color === 'THEME' ? '#7E57C2' : k.color }));
    const pages = [];
    const isPres = x => x.P.id === 'tinubu', nameOf = x => isPres(x) ? 'President Tinubu' : x.P.shortName;
    const cands = D.cands.filter(x => x.M && x.M.dials);
    const byReach = cands.filter(x => x.M.impressions > 0).sort((a, b) => b.M.impressions - a.M.impressions);
    /* The local candidate with the highest support, left out where very few voters answered. */
    const leader = cands.filter(x => !isPres(x) && x.M.impressions >= 20).sort((a, b) => b.M.supportRate - a.M.supportRate)[0];

    // 0. Cover
    pages.push(cover(L, { run, date, day: X.dayText, title: 'Imo Overview', name: 'All candidates', sub: `${D.cands.filter(x => x.M && x.P.id !== 'tinubu').length} candidates and the President`,
      face: '', logo: '', sky: skyline(M, L.accent), foot: "Bravo's Submission",
      big1: fmt(M.dials), lab1: `dials made ${X.w.now}`, big2: fmt(M.impressions), lab2: `voters reached, ${pct(M.reachRate, 1)} of dials`, icon2: 'people' }));

    // 1. Highlights of the day
    pages.push(page(L, { run, right: date, title: `Highlights of ${X.w.the}`, sub: `Imo State · ${D.cands.filter(x => x.M && x.P.id !== 'tinubu').length} candidates and the President`, foot, sky: skyline(M, L.accent) }, `
      <div class="hrow two">
        ${stat(`${fmt(M.dials)} dials`, `made for ${acc('all candidates')} ${X.w.now}`)}
        ${stat(`${fmt(M.impressions)}`, `${acc('voters reached')}, ${pct(M.reachRate, 1)} of dials ended in a conversation`, { icon: 'phone' })}
      </div>
      <div class="hrow two">
        ${stat(`${fmt(M.supportive)}`, `${acc('supportive voters')} (Positive and Volunteer), ${pct(M.supportRate)} of voters reached`, { icon: 'people', small: true })}
        ${stat(`${fmt(Math.round(M.talkMinutes))} min`, `${acc('talk time')}, average call ${Math.round(M.avgCall)}s, airtime ${naira(M.airtime)}`, { icon: 'clock', small: true })}
      </div>
      <div class="hrow two">
        ${stat(`${fmt(c.undecided + c.followup)}`, `${acc('persuadable voters')}: ${fmt(c.undecided)} undecided and ${fmt(c.followup)} to call back`, { icon: 'up', small: true })}
        ${stat(`${fmt(M.lgaList.filter(l => l.dials > 0).length)} LGAs`, `${acc('covered')}, ${fmt(M.wardList.filter(w => w.dials > 0).length)} wards called`, { icon: 'pin', small: true })}
      </div>
      <div class="hmix"><div class="hmixt">How every call ended</div>${splitBar(all.map(k => ({ label: k.label, v: c[k.key], color: k.color })), 690)}</div>
      ${byReach.length ? `<div class="hsec"><div class="hsect">${icon('people', 'var(--acc)', 24)} Voters engaged, by candidate <small>engaged · support · one voter can be asked about several candidates</small></div>
        ${hBars(byReach.map(x => ({ label: nameOf(x), v: x.M.impressions, note: `${fmt(x.M.impressions)} · ${pct(x.M.supportRate)}`, color: isPres(x) ? '#FFFFFF' : L.accent })), 690, { labW: 170, noteW: 96, barH: 9, gap: byReach.length > 10 ? 4.5 : 7 })}</div>` : ''}
      <div class="hboxes">
        ${box1(ed('ov-sum', `Of ${acc(fmt(M.dials))} dials, ${fmt(M.impressions)} reached a voter. ${fmt(c.positive)} were positive and ${fmt(c.volunteer)} volunteered, against ${fmt(c.negative)} negative.`), { icon: 'chat' })}
        ${leader ? box2(pct(leader.M.supportRate), `of voters engaged back <b>${esc(leader.P.shortName)}</b>, the highest among the local candidates`, { icon: 'star' }) : ''}
      </div>`));

    // 1b. The day in pictures: funnel, gauges, candidates ranked, hours
    if (window.INSIGHTS) {
      const G = window.INSIGHTS.g, k = darkK(L);
      const fun = G.funnel(M, 380, k, { c1: mixC(L.bgMid, '#FFFFFF', .32), c2: '#3B82F6', c3: '#F2A81D', c4: '#7BC86C', rowH: 34, labW: 124 });
      const cs = D.cands.filter(x => x.M && x.M.impressions > 0).sort((a, b) => b.M.supportRate - a.M.supportRate);
      const loc = cs.filter(x => x.P.id !== 'tinubu');
      const avg = share(loc.reduce((a, x) => a + x.M.supportive, 0), loc.reduce((a, x) => a + x.M.impressions, 0));
      const rank = cs.length ? G.dotRank(cs.map(x => ({ label: x.P.id === 'tinubu' ? 'President Tinubu' : x.P.shortName, v: x.M.supportRate, note: `${pct(x.M.supportRate)} · n=${fmt(x.M.impressions)}`, color: x.P.id === 'tinubu' ? '#FFFFFF' : L.accent, strong: x.P.id === 'tinubu' })), 690, k, { labW: 170, noteW: 100, rowH: cs.length > 10 ? 16.5 : 21, avg: loc.length ? avg : null, avgLabel: 'Local candidates' }) : '';
      const strip = G.hourStrip(M, 690, k, { h: 92 });
      pages.push(page(L, { run, right: date, title: `${X.w.multi ? 'The period' : 'The day'} in pictures`, sub: 'All candidates together', foot }, `
        <div class="hsec hfun"><div><div class="hsect">${icon('target', 'var(--acc)', 24)} From dial to supporter</div>${fun}</div><div class="hgauges">${G.gauge(M.reachRate, 'of dials reached someone', k, { w: 148, color: '#FFFFFF' })}${G.gauge(M.supportRate, 'of voters reached supportive', k, { w: 148 })}</div></div>
        <div class="hsec"><div class="hsect">${icon('people', 'var(--acc)', 24)} Out of every 20 voters reached</div>
          <div class="hpic"><div>${G.pictogram(R.impressionClasses.map(k2 => ({ label: k2.label, v: c[k2.key], color: k2.color === 'THEME' ? '#9C7BE0' : k2.color })), k, { size: 21, gx: 7, gy: 6 })}</div>
          <div class="hwords sm">${[[in20(M.supportive, M.impressions), 'are supportive', L.accent], [in20(c.undecided + c.followup, M.impressions), 'are still open to persuasion', '#F7A43C'], [in20(c.negative, M.impressions), 'are openly opposed', '#F08A5D']].map(([n, t, col]) => `<div><b style="color:${col}">${n}</b><span>in 20 ${t}</span></div>`).join('')}</div></div></div>
        ${rank ? `<div class="hsec"><div class="hsect">${icon('star', 'var(--acc)', 24)} Support by candidate <small>share of voters engaged who back each candidate</small></div>${rank}</div>` : ''}
        ${strip ? `<div class="hsec"><div class="hsect">${icon('clock', 'var(--acc)', 24)} When voters picked up <small>dials each hour; the filled part reached someone</small></div>${strip}</div>` : ''}`));
    }

    // 2. Every call outcome
    const rowsOf = list => list.map(k => k.key);
    const imp = R.impressionClasses.map(k => k.key), non = R.nonImpressionClasses.map(k => k.key);
    const shown = all.filter(k => c[k.key] || cands.some(x => x.M.cls[k.key]));
    const head = `<tr><th>Candidate</th><th>Calls</th><th>Reached</th>${shown.map(k => `<th><i style="background:${k.color}"></i>${esc(k.label)}</th>`).join('')}</tr>`;
    const tr = (name, m, cls) => `<tr class="${cls || ''}"><td>${esc(name)}</td><td>${fmt(m.dials)}</td><td>${fmt(m.impressions)}</td>${shown.map(k => `<td>${fmt(m.cls[k.key])}</td>`).join('')}</tr>`;
    pages.push(page(L, { run, right: date, title: 'Every call outcome', sub: 'How each call ended, for all calls together and for each candidate', foot }, `
      <div class="hsec"><div class="hsect">${icon('grid', 'var(--acc)', 26)} All calls <small>each call counted once, as the agent coded it</small></div>
        ${hBars(all.map(k => ({ label: k.label, v: c[k.key], note: `${fmt(c[k.key])} · ${pct(share(c[k.key], M.dials), 1)}`, color: k.color })), 690, { labW: 150, noteW: 110, barH: 13, gap: 8 })}
      </div>
      <div class="hsec"><div class="hsect">${icon('people', 'var(--acc)', 26)} By candidate <small>by the answer voters gave about each one</small></div>
        <table class="htab out">${head}${cands.map(x => tr(nameOf(x), x.M)).join('')}${tr('All calls', M, 'tot')}</table>
        <p class="hnote">One call can ask about several candidates, so the rows add up to more than All calls. Reached (someone answered): ${R.impressionClasses.map(k => k.label).join(', ')}. No contact: ${R.nonImpressionClasses.map(k => k.label).join(', ')}. Feedback that says wrong number or language barrier is always counted as Wrong number.</p>
      </div>`));

    // 3. Candidates and LGAs
    const lgas = [...M.lgaList].filter(l => l.dials > 0).sort((a, b) => b.dials - a.dials);
    pages.push(page(L, { run, right: date, title: 'Candidates and LGAs', sub: 'Each candidate counts only the answers voters gave about them. One call can count for more than one candidate.', foot }, `
      <div class="hsec"><div class="hsect">${icon('star', 'var(--acc)', 26)} Support by candidate</div>
        <table class="htab cand"><tr><th>Candidate</th><th>Calls</th><th>Engaged</th><th>Positive</th><th>Volunteer</th><th>Undecided</th><th>Negative</th><th>Support</th><th>Net</th></tr>
        ${cands.map(x => `<tr><td>${esc(x.P.shortName)}<small>${esc(x.P.constituency.replace(/ (Federal|State) Constituency| Senatorial District/, ''))}</small></td><td>${fmt(x.M.dials)}</td><td>${fmt(x.M.impressions)}</td><td>${fmt(x.M.cls.positive)}</td><td>${fmt(x.M.cls.volunteer)}</td><td>${fmt(x.M.cls.undecided)}</td><td>${fmt(x.M.cls.negative)}</td><td class="acc">${pct(x.M.supportRate)}</td><td>${signed(x.M.netSupport)}</td></tr>`).join('')}</table>
      </div>
      <div class="hsec hmaprow ov"><div>${darkMap(M, L, 360, 340, null, { full: true, fontSize: 8.2 })}</div>
        <div><div class="hsect">${icon('pin', 'var(--acc)', 26)} LGAs called <small>support rate, highest first</small></div>
        <div class="hlgalist">${[...lgas].sort((a, b) => b.supportRate - a.supportRate).map(l => `<div><b>${esc(l.key)}</b><em>${pct(l.supportRate)}</em></div>`).join('')}</div></div>
      </div>`));
    // 4. Key insights across all candidates
    if (window.INSIGHTS) {
      const items = window.INSIGHTS.overview(D, X, opts.prev).slice(0, 6);
      pages.push(insightsPage(M, X, L, { run, right: date, title: 'Key insights', sub: 'Across all candidates · what to do next', foot }, items, window.INSIGHTS.ovActions(D, X), 'ov-ins', { labels: 12 }));
    }
    return pages.join('');
  };
})();
