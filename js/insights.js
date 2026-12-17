/*
  INSIGHTS AND INFOGRAPHICS
  Reads a day's calls and writes the findings a reader should act on, then
  draws the pictures that go with them. Every style uses it:

    INSIGHTS.candidate(M, X, prev)   findings for one candidate
    INSIGHTS.overview(D, X, prev)    findings across all candidates (Imo overview)
    INSIGHTS.actions(M, X)           next steps for one candidate
    INSIGHTS.ovActions(D, X)         next steps for the overview
    INSIGHTS.quadrant(M)             LGAs placed by support and how many are still open
    INSIGHTS.g.*                     the infographics: funnel, pictogram, gauge,
                                     hourStrip, quadrant, dotRank
    INSIGHTS.page(M, opts, style, prefix)   the "Key insights" page for the
                                     Classic and Dashboard styles

  prev is the day before, from the saved history ({ day, c }), or null.
  Findings that would rest on very few calls are left out.
*/
(function () {
  const C = window.CONTENT, R = window.RULES;
  const { esc, pct, fmt, share, signed, ed } = C.util;
  const b = s => `<b>${s}</b>`;
  const hourLab = h => (h % 12 || 12) + (h < 12 ? 'am' : 'pm');
  const hourSpan = h => `${hourLab(h)} to ${hourLab((h + 1) % 24)}`;
  /* Fewest conversations for a place to be compared: 10, or 2% of the day. */
  const minN = M => Math.max(10, Math.round(M.impressions * 0.02));
  const listOf = (a, n = 4) => a.length <= n ? a.map(esc).join(a.length === 2 ? ' and ' : ', ').replace(/, ([^,]*)$/, ' and $1') : `${a.slice(0, n).map(esc).join(', ')} and ${a.length - n} more`;
  const pts = (a, b0) => Math.round((a - b0) * 100);
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const lum = h => { const [r, g, bb] = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * bb; };
  const onColor = h => lum(h) > .42 ? '#14193A' : '#FFFFFF';

  /* ---------- facts ---------- */
  function prevRates(prev) { return prev && prev.c && prev.c.dials && window.TREND ? window.TREND.rates(prev.c) : null; }
  function hours(M) {
    const H = (M.hourly || []).filter(h => h.dials >= Math.max(8, M.dials * 0.04));
    if (H.length < 2) return null;
    const byReach = [...H].sort((a, b0) => b0.reach - a.reach);
    return { best: byReach[0], worst: byReach[byReach.length - 1] };
  }
  function coverage(M, P) {
    const called = new Set(M.lgaList.filter(l => l.dials > 0).map(l => l.key));
    const want = (P.lgas || []).map(l => l.name);
    return { want, missing: want.filter(n => !called.has(n)) };
  }
  function noContact(M) {
    const list = R.nonImpressionClasses.map(k => ({ key: k.key, label: k.label, v: M.cls[k.key] || 0 })).sort((a, b0) => b0.v - a.v);
    return { list, total: M.nonImpressions, top: list[0] };
  }
  const ZONES = {
    push: { label: 'Push to win', note: 'warm and many still open' },
    hold: { label: 'Stronghold', note: 'warm and mostly decided' },
    battle: { label: 'Battleground', note: 'cooler, many still open' },
    hard: { label: 'Hard ground', note: 'cooler and mostly decided' }
  };
  /* Each LGA with enough conversations, placed against the day's own averages. */
  function quadrant(M, level) {
    const n = level === 'ward' ? Math.max(6, Math.round(M.impressions * 0.01)) : Math.max(8, Math.round(M.impressions * 0.015));
    const sx = M.supportRate, sy = share(M.cls.undecided + M.cls.followup, M.impressions);
    const src = level === 'ward' ? M.wardList.map(w => ({ ...w, key: w.label })) : M.lgaList;
    const L = src.filter(l => l.imp >= n).map(l => {
      const pShare = share(l.persuadable, l.imp);
      return { key: l.key, imp: l.imp, sup: l.supportRate, open: pShare, persuadable: l.persuadable, zone: l.supportRate >= sx ? (pShare >= sy ? 'push' : 'hold') : (pShare >= sy ? 'battle' : 'hard') };
    });
    return { L, sx, sy, level: level || 'lga' };
  }
  function voices(M) {
    const nd = M.needs.filter(x => x.total > 0)[0], g = M.grievances.filter(x => x.total > 0)[0];
    const S = window.analyseSentiment ? window.analyseSentiment(M) : null;
    return { nd, g, S: S && S.total ? S : null };
  }

  /* ---------- findings for one candidate ---------- */
  function candidate(M, X, prev) {
    const P = X.P, c = M.cls, out = [], F = C.lgaFacts(M), pr = prevRates(prev), n = minN(M);
    // 1. Where support stands, and how it moved since the day before
    if (pr) {
      const d = pts(M.supportRate, pr.support);
      out.push({ icon: 'up', tone: d >= 0 ? 'good' : 'watch', head: d === 0 ? 'Support held steady' : `Support ${d > 0 ? 'up' : 'down'} ${Math.abs(d)} point${Math.abs(d) === 1 ? '' : 's'}`,
        text: `${b(pct(M.supportRate))} of voters engaged backed ${esc(P.shortName)}, against ${pct(pr.support)} on Day ${prev.day}. Among voters who took a side it is ${b(pct(M.supportAmongDecided))}.` });
    } else {
      out.push({ icon: 'target', tone: M.supportRate >= .5 ? 'good' : 'watch', head: `${Math.round(M.supportRate * 10)} in 10 back ${esc(P.shortName)}`,
        text: `${b(fmt(M.supportive))} of ${fmt(M.impressions)} voters engaged are supportive. Among voters who took a side, support is ${b(pct(M.supportAmongDecided))} and the net score is ${b(signed(M.netSupport))}.` });
    }
    // 2. Persuadable voters and where most of them are
    const open = c.undecided + c.followup;
    if (open) {
      const top = [...M.lgaList].filter(l => l.persuadable > 0).sort((a, b0) => b0.persuadable - a.persuadable)[0];
      out.push({ icon: 'hand', tone: 'act', head: `${fmt(open)} voters still to win`,
        text: `${pct(share(open, M.impressions))} of voters engaged are undecided or asked for a call back.${top && M.lgaList.length > 1 ? ` The biggest group is in ${b(esc(top.key))} (${fmt(top.persuadable)}).` : ''}` });
    }
    // 3. Gap between the strongest and weakest LGA
    if (F.pool.length >= 2) {
      const gap = pts(F.best.supportRate, F.worst.supportRate);
      if (gap >= 5) out.push({ icon: 'scale', tone: gap >= 15 ? 'watch' : 'good', head: `${gap}-point gap between LGAs`,
        text: `${b(esc(F.best.key))} leads at ${pct(F.best.supportRate)}; ${b(esc(F.worst.key))} trails at ${pct(F.worst.supportRate)} (n=${fmt(F.worst.imp)}).` });
    }
    // 4. Where opposition is concentrated
    const hot = M.lgaList.filter(l => l.imp >= n && l.c.negative >= 3 && l.negRate >= Math.max(M.negativeRate * 1.5, M.negativeRate + .05)).sort((a, b0) => b0.negRate - a.negRate)[0];
    if (hot && M.lgaList.length > 1) out.push({ icon: 'board', tone: 'watch', head: `Opposition gathers in ${esc(hot.key)}`,
      text: `${pct(hot.negRate)} of voters engaged there were negative, against ${pct(M.negativeRate)} overall.` });
    // 5. Best time to call
    const H = hours(M);
    if (H && pts(H.best.reach, H.worst.reach) >= 8) out.push({ icon: 'clock', tone: 'act', head: `Best hour: ${hourSpan(H.best.hour)}`,
      text: `${b(pct(H.best.reach))} of dials reached someone then, against ${pct(H.worst.reach)} from ${hourSpan(H.worst.hour)}.` });
    // 6. Calls that reached no one
    const NC = noContact(M);
    if (NC.total && NC.top.v) {
      const wn = share(c.wrongnumber, M.impressions);
      out.push({ icon: 'phone', tone: share(NC.total, M.dials) > .45 || wn > .05 ? 'watch' : 'good', head: `${pct(share(NC.total, M.dials))} of dials reached no one`,
        text: `${b(esc(NC.top.label))} was the most common reason (${fmt(NC.top.v)}).${c.wrongnumber ? ` A further ${fmt(c.wrongnumber)} calls reached a wrong number or hit a language barrier.` : ''}` });
    }
    // 7. Volunteers
    if (c.volunteer) {
      const v = [...M.lgaList].sort((a, b0) => b0.c.volunteer - a.c.volunteer)[0];
      out.push({ icon: 'people', tone: 'good', head: `${fmt(c.volunteer)} volunteer${c.volunteer === 1 ? '' : 's'}${X.w.multi ? '' : ' today'}`,
        text: `${pct(share(c.volunteer, M.impressions), 1)} of voters engaged offered to work for the campaign${v && M.lgaList.length > 1 && v.c.volunteer ? `, most in ${b(esc(v.key))} (${fmt(v.c.volunteer)})` : ''}.` });
    }
    // 8. LGAs not called yet
    const cov = coverage(M, P);
    if (cov.missing.length && cov.missing.length < cov.want.length) out.push({ icon: 'pin', tone: 'act', head: `${cov.missing.length} LGA${cov.missing.length === 1 ? '' : 's'} not called yet`,
      text: `No calls ${X.w.on} in ${b(listOf(cov.missing))}, out of ${fmt(cov.want.length)} in ${esc(P.constituency)}.` });
    // 9. What voters raise
    const V = voices(M);
    if (V.nd || V.g) out.push({ icon: 'chat', tone: 'watch', head: 'What voters raised',
      text: [V.nd && `${b(esc(V.nd.label))} was the top request (${fmt(V.nd.total)})`, V.g && `${b(esc(V.g.label))} the top grievance (${fmt(V.g.total)})`].filter(Boolean).join('; ') + (V.S ? `. Net sentiment in the notes is ${b(signed(V.S.net))}.` : '.') });
    return out;
  }

  /* ---------- next steps for one candidate ---------- */
  function actions(M, X) {
    const a = [], c = M.cls, Q = quadrant(M), H = hours(M), cov = coverage(M, X.P), V = voices(M), NC = noContact(M);
    const push = Q.L.filter(l => l.zone === 'push' || l.zone === 'battle').sort((x, y) => y.persuadable - x.persuadable)[0];
    if (c.followup + c.undecided) a.push({ icon: 'phone', head: 'Call back first', text: `${fmt(c.followup)} follow ups and ${fmt(c.undecided)} undecided voters${push && Q.L.length > 1 ? `, starting in ${b(esc(push.key))}` : ''}.` });
    if (c.volunteer) a.push({ icon: 'people', head: 'Activate volunteers', text: `Reach the ${fmt(c.volunteer)} volunteer${c.volunteer === 1 ? '' : 's'} within 48 hours with a task.` });
    if (cov.missing.length && cov.missing.length < cov.want.length) a.push({ icon: 'pin', head: 'Close the gaps', text: `Add numbers for ${b(listOf(cov.missing, 3))} to the next call list.` });
    if (H && pts(H.best.reach, H.worst.reach) >= 8) a.push({ icon: 'clock', head: 'Call when voters answer', text: `Put more agents on the line from ${b(hourSpan(H.best.hour))}.` });
    const bat = Q.L.filter(l => l.zone === 'battle').sort((x, y) => y.persuadable - x.persuadable).slice(0, 2).map(l => l.key);
    if (bat.length && Q.L.length > 2) a.push({ icon: 'target', head: 'Work the battleground', text: `Send field and phone teams to ${b(listOf(bat))}: cooler support, many voters still open.` });
    if (V.nd || V.g) a.push({ icon: 'chat', head: 'Brief the agents', text: `Prepare answers on ${[V.nd && esc(V.nd.label.toLowerCase()), V.g && esc(V.g.label.toLowerCase())].filter(Boolean).join(' and ')}.` });
    if (share(NC.total, M.dials) > .45 || share(c.wrongnumber, M.impressions) > .05) a.push({ icon: 'grid', head: 'Clean the call list', text: `${pct(share(NC.total, M.dials))} of dials reached no one and ${fmt(c.wrongnumber)} were wrong numbers.` });
    return a.slice(0, 4);
  }

  /* ---------- findings across all candidates ---------- */
  /* Candidates whose call lists can be compared by reach. The President is on every
     call, and anyone counted wherever he is named is only named by voters reached. */
  const listCands = D => D.cands.filter(x => x.M && x.M.dials >= 30 && x.P.id !== 'tinubu' && !(window.MENTION_ANYWHERE || []).includes(x.P.id)).sort((x, y) => y.M.reachRate - x.M.reachRate);
  function overview(D, X, prev) {
    const M = D.M, c = M.cls, out = [], pr = prevRates(prev);
    const cands = D.cands.filter(x => x.M && x.M.impressions >= 20);
    const pres = cands.find(x => x.P.id === 'tinubu'), local = cands.filter(x => x.P.id !== 'tinubu');
    // 1. Voters reached, and the change since the day before
    if (pr) {
      const d = M.impressions - prev.c.imp;
      out.push({ icon: 'phone', tone: d >= 0 ? 'good' : 'watch', head: `${fmt(M.impressions)} voters reached`,
        text: `${d >= 0 ? `${fmt(d)} more` : `${fmt(-d)} fewer`} than Day ${prev.day}. Support across all calls is ${b(pct(M.supportRate))} (${pts(M.supportRate, pr.support) >= 0 ? '+' : ''}${pts(M.supportRate, pr.support)} points).` });
    } else {
      out.push({ icon: 'phone', tone: 'good', head: `${fmt(M.impressions)} voters reached`,
        text: `${b(pct(M.reachRate))} of ${fmt(M.dials)} dials ended in a conversation, and ${b(pct(M.supportRate))} of those voters were supportive.` });
    }
    // 2. Leading and trailing candidate
    if (local.length >= 2) {
      const s = [...local].sort((a, b0) => b0.M.supportRate - a.M.supportRate), hi = s[0], lo = s[s.length - 1];
      out.push({ icon: 'star', tone: 'good', head: `${esc(hi.P.shortName)} leads on support`,
        text: `${b(pct(hi.M.supportRate))} of voters engaged backed ${esc(hi.P.shortName)}. ${esc(lo.P.shortName)} has the lowest rate at ${b(pct(lo.M.supportRate))}, ${pts(hi.M.supportRate, lo.M.supportRate)} points behind.` });
    }
    // 3. The President against the local candidates
    if (pres && local.length) {
      const supL = local.reduce((a, x) => a + x.M.supportive, 0), impL = local.reduce((a, x) => a + x.M.impressions, 0), avg = share(supL, impL);
      const d = pts(pres.M.supportRate, avg);
      out.push({ icon: 'target', tone: d >= 0 ? 'good' : 'watch', head: `President ${d >= 0 ? 'runs ahead of' : 'trails'} the local ticket`,
        text: `${b(pct(pres.M.supportRate))} backed President Tinubu, against ${pct(avg)} for the local candidates on the same calls (${d >= 0 ? '+' : ''}${d} points).` });
    }
    // 4. Reach by candidate
    const lists = listCands(D);
    if (lists.length >= 2) {
      const s = lists, hi = s[0], lo = s[s.length - 1];
      if (pts(hi.M.reachRate, lo.M.reachRate) >= 8) out.push({ icon: 'grid', tone: 'watch', head: 'Call lists differ in quality',
        text: `Calls for ${esc(hi.P.shortName)} reached ${b(pct(hi.M.reachRate))} of numbers dialled; calls for ${esc(lo.P.shortName)} reached ${b(pct(lo.M.reachRate))}.` });
    }
    // 5. Best time to call
    const H = hours(M);
    if (H && pts(H.best.reach, H.worst.reach) >= 8) out.push({ icon: 'clock', tone: 'act', head: `Best hour: ${hourSpan(H.best.hour)}`,
      text: `${b(pct(H.best.reach))} of dials reached someone then, against ${pct(H.worst.reach)} from ${hourSpan(H.worst.hour)}.` });
    // 6. Persuadable voters
    const open = c.undecided + c.followup;
    if (open) {
      const top = [...M.lgaList].sort((a, b0) => b0.persuadable - a.persuadable)[0];
      out.push({ icon: 'hand', tone: 'act', head: `${fmt(open)} voters still to win`,
        text: `Undecided or asking for a call back, ${pct(share(open, M.impressions))} of voters reached. ${b(esc(top.key))} holds the most (${fmt(top.persuadable)}).` });
    }
    // 7. LGAs not called
    const cov = coverage(M, X.P);
    if (cov.missing.length) out.push({ icon: 'pin', tone: 'act', head: `${cov.missing.length} of ${cov.want.length} LGAs not called`,
      text: `No calls ${X.w.on} in ${b(listOf(cov.missing))}.` });
    // 8. Where opposition is concentrated
    const n = minN(M);
    const hot = M.lgaList.filter(l => l.imp >= n && l.c.negative >= 3 && l.negRate >= Math.max(M.negativeRate * 1.5, M.negativeRate + .05)).sort((a, b0) => b0.negRate - a.negRate)[0];
    if (hot) out.push({ icon: 'board', tone: 'watch', head: `Opposition gathers in ${esc(hot.key)}`,
      text: `${pct(hot.negRate)} of voters reached there were negative, against ${pct(M.negativeRate)} across Imo.` });
    // 9. What voters raise
    const V = voices(M);
    if (V.nd || V.g) out.push({ icon: 'chat', tone: 'watch', head: 'What voters raised',
      text: [V.nd && `${b(esc(V.nd.label))} was the top request (${fmt(V.nd.total)})`, V.g && `${b(esc(V.g.label))} the top grievance (${fmt(V.g.total)})`].filter(Boolean).join('; ') + '.' });
    // 10. Calls that reached no one
    const NC = noContact(M);
    if (NC.total && NC.top.v) out.push({ icon: 'phone', tone: share(NC.total, M.dials) > .45 ? 'watch' : 'good', head: `${pct(share(NC.total, M.dials))} of dials reached no one`,
      text: `${b(esc(NC.top.label))} was the most common reason (${fmt(NC.top.v)})${c.wrongnumber ? `, and ${fmt(c.wrongnumber)} calls reached a wrong number` : ''}.` });
    return out;
  }
  function ovActions(D, X) {
    const M = D.M, a = [], c = M.cls, H = hours(M), cov = coverage(M, X.P);
    const lists = listCands(D), low = lists[lists.length - 1];
    const top = [...M.lgaList].sort((x, y) => y.persuadable - x.persuadable)[0];
    if (c.followup + c.undecided) a.push({ icon: 'phone', head: 'Call back first', text: `${fmt(c.followup + c.undecided)} undecided and follow up voters${top ? `, most in ${b(esc(top.key))}` : ''}.` });
    if (c.volunteer) a.push({ icon: 'people', head: 'Activate volunteers', text: `Hand the ${fmt(c.volunteer)} volunteers to the field team within 48 hours.` });
    if (cov.missing.length) a.push({ icon: 'pin', head: 'Close the gaps', text: `Load numbers for ${b(listOf(cov.missing, 3))}.` });
    if (lists.length >= 2 && pts(lists[0].M.reachRate, low.M.reachRate) >= 8) a.push({ icon: 'grid', head: 'Refresh a call list', text: `Calls for ${esc(low.P.shortName)} reached only ${pct(low.M.reachRate)} of numbers.` });
    if (H && pts(H.best.reach, H.worst.reach) >= 8) a.push({ icon: 'clock', head: 'Staff the best hours', text: `Most agents on the line from ${b(hourSpan(H.best.hour))}.` });
    const Q = quadrant(M), bat = Q.L.filter(l => l.zone === 'battle').sort((x, y) => y.persuadable - x.persuadable).slice(0, 2).map(l => l.key);
    if (bat.length) a.push({ icon: 'target', head: 'Work the battleground', text: `Send field and phone teams to ${b(listOf(bat))}: cooler support, many voters still open.` });
    const V = voices(M);
    if (V.nd || V.g) a.push({ icon: 'chat', head: 'Brief the agents', text: `Prepare answers on ${[V.nd && esc(V.nd.label.toLowerCase()), V.g && esc(V.g.label.toLowerCase())].filter(Boolean).join(' and ')}.` });
    return a.slice(0, 4);
  }

  /* ---------- infographics ----------
     k: { ink, mute, grid, track, acc, light (true on a white page) } */
  const svg = (w, h, body, cls = '') => `<svg class="ig ${cls}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Poppins, Arial, sans-serif">${body}</svg>`;
  const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 10}" fill="${o.fill}" font-weight="${o.weight || 400}" text-anchor="${o.anchor || 'start'}"${o.op ? ` opacity="${o.op}"` : ''}${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;

  /* The call funnel: dials, reached, took a side, supportive. */
  function funnel(M, w, k, o = {}) {
    const steps = [
      { v: M.dials, label: 'Dials made', color: o.c1 || k.track2 || '#5C6BC0' },
      { v: M.impressions, label: 'Voters reached', color: o.c2 || '#3B82F6' },
      { v: M.qualified, label: 'Took a side', color: o.c3 || '#F2A81D' },
      { v: M.supportive, label: 'Supportive', color: o.c4 || '#22A04B' }
    ];
    const lab = o.labW || 118, pw = w - lab, rowH = o.rowH || 38, gap = 5, v0 = steps[0].v || 1;
    const wid = v => Math.max(.2, v / v0) * pw, cx = lab + pw / 2;
    let s = '';
    steps.forEach((st, i) => {
      const y = i * (rowH + gap), w1 = wid(st.v), w2 = i < steps.length - 1 ? wid(steps[i + 1].v) : w1 * .9;
      s += `<path d="M${cx - w1 / 2} ${y} L${cx + w1 / 2} ${y} L${cx + w2 / 2} ${y + rowH} L${cx - w2 / 2} ${y + rowH} Z" fill="${st.color}"/>`;
      s += T(cx, y + rowH / 2 + 6, fmt(st.v), { anchor: 'middle', size: 16, weight: 700, fill: onColor(st.color) });
      s += T(0, y + rowH / 2 - 2, st.label, { size: 11, weight: 600, fill: k.ink });
      s += T(0, y + rowH / 2 + 12, i ? `${pct(share(st.v, steps[i - 1].v))} of the step before` : 'every number called', { size: 9, fill: k.mute });
    });
    return svg(w, steps.length * (rowH + gap) - gap, s);
  }

  /* Twenty figures coloured by how the conversations ended. */
  function pictogram(segs, k, o = {}) {
    const n = o.n || 20, cols = o.cols || 10, s = o.size || 26, gx = o.gx || 6, gy = o.gy || 8;
    const tot = segs.reduce((a, x) => a + x.v, 0) || 1;
    const raw = segs.map(x => x.v / tot * n), cnt = raw.map(Math.floor);
    let left = n - cnt.reduce((a, x) => a + x, 0);
    raw.map((r, i) => [r - cnt[i], i]).sort((a, b0) => b0[0] - a[0]).forEach(([, i]) => { if (left > 0) { cnt[i]++; left--; } });
    const fills = []; segs.forEach((x, i) => { for (let j = 0; j < cnt[i]; j++) fills.push(x.color); });
    let g = '';
    fills.forEach((col, i) => {
      const x = (i % cols) * (s + gx), y = Math.floor(i / cols) * (s * 1.25 + gy), sh = s * 1.25;
      g += `<g fill="${col}"><circle cx="${x + s / 2}" cy="${y + sh * .2}" r="${s * .2}"/><path d="M${x + s * .14} ${y + sh} L${x + s * .14} ${y + sh * .66} Q${x + s * .14} ${y + sh * .44} ${x + s / 2} ${y + sh * .44} Q${x + s * .86} ${y + sh * .44} ${x + s * .86} ${y + sh * .66} L${x + s * .86} ${y + sh} Z"/></g>`;
    });
    const rows = Math.ceil(n / cols), W = cols * (s + gx) - gx, H = rows * (s * 1.25 + gy) - gy;
    const lg = segs.map((x, i) => cnt[i] ? `<span><i style="background:${x.color}"></i>${esc(x.label)} <b>${cnt[i]}</b></span>` : '').join('');
    return `${svg(W, H, g)}<div class="iglg">${lg}</div>`;
  }

  /* A half-circle gauge for a share between 0 and 1. */
  function gauge(v, label, k, o = {}) {
    const w = o.w || 150, sw = o.sw || 14, r = w / 2 - sw / 2 - 2, cx = w / 2, cy = r + sw / 2 + 2;
    const a = Math.PI * Math.max(0, Math.min(1, v));
    const ex = cx - r * Math.cos(a), ey = cy - r * Math.sin(a);
    let s = `<path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${k.track}" stroke-width="${sw}" stroke-linecap="round"/>`;
    if (v > 0) s += `<path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="${o.color || k.acc}" stroke-width="${sw}" stroke-linecap="round"/>`;
    s += T(cx, cy - 4, o.text || pct(v), { anchor: 'middle', size: o.big || 24, weight: 700, fill: o.color || k.acc });
    s += T(cx, cy + 16, label, { anchor: 'middle', size: 10, fill: k.ink });
    return svg(w, cy + 22, s);
  }

  /* Calls per hour as columns; the share that reached someone above each. */
  function hourStrip(M, w, k, o = {}) {
    const Hs = (M.hourly || []).filter(h => h.dials > 0);
    if (Hs.length < 2) return '';
    const best = hours(M), h = o.h || 104, top = 16, bot = 16, ph = h - top - bot;
    const max = Math.max(...Hs.map(x => x.dials)), cw = w / Hs.length, bw = Math.min(34, cw * .62);
    let s = `<line x1="0" x2="${w}" y1="${top + ph}" y2="${top + ph}" stroke="${k.grid}"/>`;
    Hs.forEach((x, i) => {
      const bh = Math.max(2, x.dials / max * (ph - 4)), bx = i * cw + (cw - bw) / 2, on = best && x.hour === best.best.hour;
      const reachH = bh * (x.reach || 0);
      s += `<rect x="${bx}" y="${top + ph - bh}" width="${bw}" height="${bh}" rx="3" fill="${k.track}"/>`;
      s += `<rect x="${bx}" y="${top + ph - reachH}" width="${bw}" height="${reachH}" rx="3" fill="${on ? k.acc : (k.bar || k.mute)}"${on ? '' : ' opacity=".75"'}/>`;
      s += T(bx + bw / 2, top + ph - bh - 4, pct(x.reach || 0), { anchor: 'middle', size: 8.5, weight: on ? 700 : 400, fill: on ? k.acc : k.ink });
      s += T(bx + bw / 2, h - 3, hourLab(x.hour), { anchor: 'middle', size: 8.5, fill: k.mute });
    });
    return svg(w, h, s);
  }

  /* LGAs placed by support (across) and how many are still open (up). */
  function quadrantChart(Q, w, h, k, colorOf, o = {}) {
    if (Q.L.length < 2) return '';
    const Lm = 30, Rm = 8, Tm = 8, Bm = 28, pw = w - Lm - Rm, ph = h - Tm - Bm;
    const ext = (vals, mid) => { let lo = Math.min(mid, ...vals), hi = Math.max(mid, ...vals); const pad = Math.max(.04, (hi - lo) * .12); return [Math.max(0, lo - pad), Math.min(1, hi + pad)]; };
    const [x0, x1] = ext(Q.L.map(l => l.sup), Q.sx), [y0, y1] = ext(Q.L.map(l => l.open), Q.sy);
    const X = v => Lm + (v - x0) / (x1 - x0 || 1) * pw, Y = v => Tm + ph - (v - y0) / (y1 - y0 || 1) * ph;
    const maxI = Math.max(...Q.L.map(l => l.imp));
    let s = `<rect x="${Lm}" y="${Tm}" width="${pw}" height="${ph}" fill="none" stroke="${k.grid}"/>`;
    s += `<rect x="${X(Q.sx)}" y="${Tm}" width="${Lm + pw - X(Q.sx)}" height="${Y(Q.sy) - Tm}" fill="${k.acc}" opacity="${k.light ? .07 : .10}"/>`;
    s += `<line x1="${X(Q.sx)}" x2="${X(Q.sx)}" y1="${Tm}" y2="${Tm + ph}" stroke="${k.mute}" stroke-dasharray="3 3"/><line x1="${Lm}" x2="${Lm + pw}" y1="${Y(Q.sy)}" y2="${Y(Q.sy)}" stroke="${k.mute}" stroke-dasharray="3 3"/>`;
    const zl = (x, y, z, anchor) => T(x, y, ZONES[z].label.toUpperCase(), { size: 8.5, weight: 700, fill: z === 'push' ? k.acc : k.mute, anchor });
    s += zl(Lm + pw - 5, Tm + 12, 'push', 'end') + zl(Lm + 5, Tm + 12, 'battle', 'start') + zl(Lm + pw - 5, Tm + ph - 6, 'hold', 'end') + zl(Lm + 5, Tm + ph - 6, 'hard', 'start');
    /* Bubbles first, biggest at the back; then labels for the biggest places,
       each put where it overlaps no other label (or left out). */
    const byImp = [...Q.L].sort((a, b0) => b0.imp - a.imp);
    const dots = byImp.map(l => ({ l, r: 4 + 12 * Math.sqrt(l.imp / maxI), cx: X(l.sup), cy: Y(l.open) }));
    dots.forEach(d => { s += `<circle cx="${d.cx.toFixed(1)}" cy="${d.cy.toFixed(1)}" r="${d.r.toFixed(1)}" fill="${colorOf(d.l.key)}" fill-opacity=".85" stroke="${k.light ? '#fff' : 'rgba(255,255,255,.7)'}" stroke-width="1"/>`; });
    const boxes = [[Lm, Tm, 80, 14], [Lm + pw - 80, Tm, 80, 14], [Lm, Tm + ph - 14, 80, 14], [Lm + pw - 80, Tm + ph - 14, 80, 14]];
    const hit = (a) => boxes.some(q => a[0] < q[0] + q[2] && a[0] + a[2] > q[0] && a[1] < q[1] + q[3] && a[1] + a[3] > q[1]);
    const inside = a => a[0] >= Lm + 1 && a[0] + a[2] <= Lm + pw - 1 && a[1] >= Tm + 1 && a[1] + a[3] <= Tm + ph - 1;
    dots.slice(0, o.labels || 12).forEach(d => {
      const tw = d.l.key.length * 4.9 + 2, th = 10, r = d.r;
      const opts = [[d.cx + r + 3, d.cy - th / 2, 'start'], [d.cx - r - 3 - tw, d.cy - th / 2, 'end'], [d.cx - tw / 2, d.cy - r - th - 1, 'middle'], [d.cx - tw / 2, d.cy + r + 1, 'middle'],
        [d.cx + r * .7, d.cy - r * .7 - th, 'start'], [d.cx - r * .7 - tw, d.cy + r * .7, 'end']];
      const at = opts.find(([x, y]) => { const a = [x, y, tw, th]; return inside(a) && !hit(a); });
      if (!at) return;
      boxes.push([at[0], at[1], tw, th]);
      const tx = at[2] === 'start' ? at[0] : at[2] === 'end' ? at[0] + tw : at[0] + tw / 2;
      s += T(tx, at[1] + 8, d.l.key, { size: 8.5, weight: 600, fill: k.ink, anchor: at[2] });
    });
    s += T(Lm, h - 14, pct(x0), { size: 8, fill: k.mute }) + T(Lm + pw, h - 14, pct(x1), { size: 8, fill: k.mute, anchor: 'end' });
    s += T(Lm + pw / 2, h - 3, 'Support rate →', { size: 9, fill: k.ink, anchor: 'middle', weight: 600 });
    s += T(Lm - 4, Tm + ph, pct(y0), { size: 8, fill: k.mute, anchor: 'end' }) + T(Lm - 4, Tm + 8, pct(y1), { size: 8, fill: k.mute, anchor: 'end' });
    s += T(10, Tm + ph / 2, 'Still open →', { size: 9, fill: k.ink, anchor: 'middle', weight: 600, rot: -90 });
    return svg(w, h, s);
  }

  /* Ranked dots on a line: one row per item, with an average marker. */
  function dotRank(rows, w, k, o = {}) {
    const lab = o.labW || 150, note = o.noteW || 70, rh = o.rowH || 20, pw = w - lab - note - 8, max = o.max || 1;
    const h = rows.length * rh + 16, X = v => lab + Math.min(1, v / max) * pw;
    let s = '';
    if (o.avg != null) s += `<line x1="${X(o.avg)}" x2="${X(o.avg)}" y1="0" y2="${rows.length * rh}" stroke="${k.mute}" stroke-dasharray="3 3"/>` + T(X(o.avg), h - 3, `${o.avgLabel || 'Average'} ${pct(o.avg)}`, { size: 8.5, fill: k.mute, anchor: 'middle' });
    rows.forEach((r, i) => {
      const y = i * rh + rh / 2;
      s += T(lab - 8, y + 3.5, r.label, { size: 10, fill: k.ink, anchor: 'end', weight: r.strong ? 700 : 400 });
      s += `<line x1="${lab}" x2="${lab + pw}" y1="${y}" y2="${y}" stroke="${k.track}" stroke-width="2"/><line x1="${lab}" x2="${X(r.v)}" y1="${y}" y2="${y}" stroke="${r.color}" stroke-width="3"/><circle cx="${X(r.v)}" cy="${y}" r="${r.strong ? 6.5 : 5.5}" fill="${r.color}" stroke="${k.light ? '#fff' : 'rgba(255,255,255,.85)'}" stroke-width="1.5"/>`;
      s += T(lab + pw + 8, y + 3.5, r.note, { size: 10, fill: k.ink, weight: 600 });
    });
    return svg(w, h, s);
  }

  /* ---------- "Key insights" page for the Classic and Dashboard styles ---------- */
  const LI = {
    up: '<path d="M12 21V4"/><path d="m5 10 7-7 7 7"/>', target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    hand: '<path d="M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V11M16 11V8a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.5 14a1.6 1.6 0 0 1 2.5-2l1 1.2"/>',
    scale: '<path d="M12 3v18M5 21h14M4 7h16"/><path d="m4 7-3 7a3.5 3.5 0 0 0 6 0zM20 7l-3 7a3.5 3.5 0 0 0 6 0z"/>',
    board: '<path d="M4 4h16v12H4z"/><path d="M12 16v4M8 20h8"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    phone: '<path d="M5 3h3l2 5-2.5 1.5a11 11 0 0 0 7 7L16 14l5 2v3a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
    people: '<circle cx="12" cy="7.5" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/>', pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'
  };
  const licon = (key, col, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${LI[key] || LI.star}</svg>`;
  const TONE = { good: '#22A04B', watch: '#E8833A', act: null };
  function lightList(items, id, brand) {
    return `<div class="insl">${items.map((x, i) => { const col = TONE[x.tone] || brand; return `<div class="ii" data-drop style="--t:${col}"><div class="iin">${String(i + 1).padStart(2, '0')}</div><div><div class="iih">${licon(x.icon, col)}${x.head}</div>${ed(id + i, x.text, 'div', 'iit')}</div></div>`; }).join('')}</div>`;
  }
  function lightActions(items, id) {
    return `<div class="insa">${items.map((x, i) => `<div class="ia">${licon(x.icon, 'currentColor', 20)}<div><b>${x.head}</b>${ed(id + i, x.text, 'div', 'iat')}</div></div>`).join('')}</div>`;
  }
  function page(M, opts, style, prefix = 'v') {
    const X = C.ctx(M, opts), th = X.th, P = X.P;
    const items = candidate(M, X, opts.prev).slice(0, 8), acts = actions(M, X);
    if (!items.length) return '';
    const k = { ink: '#1C1340', mute: '#7D8399', grid: '#E2DEEC', track: '#EEEAF6', acc: th.brand, bar: th.brandStrong, light: true };
    let Q = quadrant(M); if (Q.L.length < 3) Q = quadrant(M, 'ward');
    const id = prefix + 'ins';
    const pic = pictogram(X.impClasses.map(cl => ({ label: cl.label, v: M.cls[cl.key], color: cl.color })), k, { size: style === 'dash' ? 22 : 19, gx: 5, gy: 5 });
    const quad = Q.L.length >= 2 ? quadrantChart(Q, style === 'dash' ? 594 : 470, style === 'dash' ? 230 : 262, k, Q.level === 'ward' ? (key => X.colorOf((M.wardList.find(w => w.label === key) || {}).lga)) : X.colorOf) : '';
    if (style === 'classic') {
      const K = window.CLASSIC, sub = P.submissionLabel;
      return K.page('p-ins', K.smallHeader(M, X, 'Key insights', 'Key insights and next steps', sub) + `<div class="body">
        <div class="row g-ins">
          ${quad ? K.card('Where to focus', `Each ${Q.level === 'ward' ? 'ward' : 'LGA'} by support and by voters still open · circle size = voters engaged`, `<div class="igwrap">${quad}</div>`) : K.card('Call funnel', 'From every dial to every supporter', `<div class="igwrap">${funnel(M, 440, k)}</div>`)}
          ${K.card('Out of every 20 voters engaged', 'How the conversations ended, and the call funnel', `<div class="igwrap">${pic}<div class="igfun">${funnel(M, 400, k, { labW: 130, rowH: 27 })}</div></div>`)}
        </div>
        <div class="row g-ins2">
          ${K.card(`What ${X.w.the} tells us`, '', lightList(items, id, th.brand))}
          <div class="panel insp"><div class="pt">Next steps</div>${lightActions(acts, id + 'a')}</div>
        </div></div>` + K.footer(M, X, sub));
    }
    const D = window.DASH;
    const S = { nav: [{ icon: 'grid', label: 'Overview' }, { icon: 'pin', label: 'Ward support' }, { icon: 'chat', label: 'Voter voices' }, { icon: 'target', label: 'Key insights' }], submission: P.submissionLabel };
    const body = `<div class="dins-top">${D.card('Out of every 20 voters engaged', 'How they answered', `<div class="igwrap">${pic}</div>`)}${D.card('Call funnel', 'Dial to supporter', `<div class="igwrap">${funnel(M, 300, k, { labW: 104, rowH: 30 })}</div>`)}</div>
      ${quad ? D.card('Where to focus', `${Q.level === 'ward' ? 'Wards' : 'LGAs'} by support and voters still open`, `<div class="igwrap">${quad}</div>`) : ''}
      ${D.card(`What ${X.w.the} tells us`, `${items.length} findings`, lightList(items, id, th.brand))}
      ${D.card('Next steps', '', lightActions(acts, id + 'a'), 'dred')}`;
    return D.shell(M, X, S, 3, { eyebrow: 'Key insights', title: 'Key insights and next steps' }, body);
  }

  window.INSIGHTS = { candidate, actions, overview, ovActions, quadrant, ZONES, hourSpan, g: { funnel, pictogram, gauge, hourStrip, quadrant: quadrantChart, dotRank } , page };
})();
