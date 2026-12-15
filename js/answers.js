/*
  ANSWERS
  Turns the app exports into one call list per candidate.

  On a senator's app, one call can ask about two candidates: the senator, and
  the House of Reps candidate for that LGA. The agent writes the voter's
  answers in the Feedback column, for example
      "Mbata yes, Okere no"         "yes to both"
      "senator yes, rep not sure"   "Yes, No"   (answers in the order asked)
  This file reads each note and gives every candidate on the call their own
  answer, so each candidate's reports count only what voters said about them.

  How a shared call is read
    1. Calls that never reached a voter (not connected, switched off, wrong
       number and so on) count the same for every candidate on the call.
    2. Names and roles: the note is split into parts, and each part goes to the
       candidate it names, by surname, nickname, or role ("senator", "rep",
       "hon"). "Both" or "all of them" means every candidate on the call.
       A part that names nobody continues the part before it.
    3. Answers in order: a note that is only answers ("Yes, No", "yes yes")
       with one answer per candidate is read in the order the candidates are
       asked: senator first, then the House of Reps candidate.
    4. One answer for everyone: a note that names nobody ("will vote",
       "yes", "the road is bad") applies to every candidate on the call.
    5. Not recorded: when the note names one candidate but not the other, the
       other candidate's answer was not recorded. That call counts as Follow up
       for them, never as support, so nothing is claimed that was not said.
       "Only" ("only the senator") counts the other candidate as Undecided.
    6. If the note carries no answer at all, the call outcome the agent chose
       is used.
  Calls on single-candidate apps, and calls in LGAs where an app asks about one
  candidate only, are passed through unchanged.

  Named anywhere: Governor Hope Uzodinma (MENTION_ANYWHERE in profiles.js) has
  his own app, and on every other app a conversation whose feedback names him
  ("Gov yes", "Uzodinma no", "Hope not sure", "his excellency 100%") counts for
  him too, with the answer given for him. Calls that do not name him are not
  counted for him on those apps, so nothing is assumed. Naming him also keeps
  his answer apart from the other candidates' answers in the same note.
*/
(function () {
  const R = window.RULES;
  const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const IMP = new Set(R.impressionClasses.map(c => c.key));

  /* ---------- LGA names ---------- */
  function lgaMatcher(names) {
    const list = names.map(n => ({ name: n, keys: [n, ...((window.IMO_LGA[n] || {}).alias || [])].map(norm) }));
    return raw => {
      const n = norm(raw);
      if (!n) return '';
      for (const l of list) if (l.keys.some(k => n === k)) return l.name;
      for (const l of list) if (l.keys.some(k => n.startsWith(k) || k.startsWith(n))) return l.name;
      for (const l of list) if (l.keys.some(k => k.length > 4 && (n.includes(k) || k.includes(n)))) return l.name;
      return '';
    };
  }

  /* ---------- status ---------- */
  function mapStatus(raw, overrides) {
    const k = norm(raw);
    if (overrides && overrides[k]) return overrides[k];
    if (R.statusMap[k]) return R.statusMap[k];
    for (const key of Object.keys(R.statusMap)) if (k.includes(key) && key.length > 4) return R.statusMap[key];
    return null;
  }

  /* ---------- reading an answer ---------- */
  const W = list => list.map(w => new RegExp('(^|[^a-z0-9])' + reEsc(w) + '(?=$|[^a-z0-9])'));
  const UNDECIDED = W(['not sure', 'unsure', 'undecided', 'indecisive', 'maybe', 'may be', 'not decided', 'yet to decide', 'still deciding', 'will think', 'thinking', "don't know", 'dont know', 'do not know', 'no idea', 'depends', 'depend', 'fifty fifty', '50/50', 'considering', 'not certain', 'will see', 'we shall see', 'decide later', 'later decide', 'not yet', 'does not know', "doesn't know", 'not know him', 'not know her', 'not aware', 'never heard', 'not heard of', 'conditional', 'hung up', 'hanged up', 'hang up']);
  const POS_FIRST = W(['no problem', 'no wahala', 'no shaking', 'no doubt', 'no be lie']);
  const NEG_PHRASE = W(["won't vote", 'wont vote', 'will not vote', 'not voting', 'not vote', 'never vote', 'no vote', 'not support', "doesn't support", 'does not support', "don't support", 'dont support', 'not supporting', 'not for him', 'not for her', 'other party', 'another party', 'pdp', 'labour party', 'labour', 'lp', 'apga', 'adc', 'ypp', 'apm', 'zlp', 'nnpp', 'against', 'opposed', 'oppose', 'not interested', "won't", 'refused', 'refuse']);
  const POS_PHRASE = W(['will vote', 'vote for', 'voting for', 'go vote', 'i go vote', 'we go vote', 'support', 'supports', 'supporting', 'supportive', 'our man', 'our son', 'our sister', 'our daughter', 'behind him', 'behind her', 'with him', 'with her', 'dey with', '100%', 'for him', 'for her', 'for them', 'of course', 'agreed', 'agree', 'accepted', 'positive', 'volunteer', 'mobilise', 'mobilize']);
  const NEG_WORD = W(['no', 'nope', 'nah', 'never', 'not', 'negative', 'none']);
  const POS_WORD = W(['yes', 'yeah', 'yea', 'yep', 'yah', 'ya', 'ok', 'okay', 'sure', 'definitely', 'certainly', 'absolutely', 'surely', 'ofcourse']);
  const any = (t, list) => list.some(re => re.test(t));

  function stanceOf(text) {
    const t = (' ' + String(text || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ') + ' ')
      .replace(/\b(call(ing)?\s*back|callback|call\s+(him|her|me|them)\s+later|call\s+later|try\s+later)(\s+later)?\b/g, ' ');
    if (!t.trim()) return null;
    if (any(t, UNDECIDED)) return 'undecided';
    if (any(t, POS_FIRST)) return 'positive';
    if (any(t, NEG_PHRASE)) return 'negative';
    if (any(t, POS_PHRASE)) return 'positive';
    if (any(t, NEG_WORD)) return 'negative';
    if (any(t, POS_WORD)) return 'positive';
    const L = window.SENTIMENT_LEXICON;
    if (L) { const s = L.score(text).score; if (s >= 1) return 'positive'; if (s <= -1) return 'negative'; }
    return null;
  }

  /* An answer-only note, for the "answers in order" rule. */
  const ANSWER_TOKEN = /^(yes|yeah|yea|yep|ya|ok|okay|sure|no|nope|nah|maybe|undecided|notsure|dontknow|positive|negative|y|n)$/;
  function orderedAnswers(text, n) {
    const t = ' ' + text.toLowerCase().replace(/not sure|unsure/g, 'notsure').replace(/don'?t know|no idea/g, 'dontknow') + ' ';
    const toks = t.split(/[\s,;:\/&|\-–+.]+|\band\b|\bthen\b/).map(x => x.trim()).filter(Boolean);
    /* One answer per candidate, in the order asked. Fewer answers than candidates
       fill the first ones; the rest were not recorded. A single answer is not
       an ordered list (it applies to everyone). */
    if (toks.length < 2 || toks.length > n || !toks.every(x => ANSWER_TOKEN.test(x))) return null;
    return toks.map(x => /^(yes|yeah|yea|yep|ya|ok|okay|sure|positive|y)$/.test(x) ? 'positive' : /^(no|nope|nah|negative|n)$/.test(x) ? 'negative' : 'undecided');
  }

  const ROLE_WORDS = {
    senate: ['senator', 'senate', 'senatorial', 'distinguished', 'sen'],
    rep: ['rep', 'reps', 'representative', 'representatives', 'house of rep', 'house of reps', 'house of representatives', 'hor', 'honourable', 'honorable', 'hon', 'federal'],
    /* "Hon." means the assembly candidate only on calls with no House of Reps candidate. */
    assembly: ['assembly', 'state house', 'house of assembly', 'state assembly', 'hoa', 'madam', 'honourable', 'honorable', 'hon'],
    president: ['president', 'presidential', 'presidency', 'pres']
  };
  const BOTH = ['both', 'both of them', 'all of them', 'the two', 'two of them', 'all two', 'all the candidates', 'everybody', 'everyone', 'all candidates', 'all'];
  const ONLY = /\bonly\b|\balone\b/;

  /* "Hope" is the Governor's name and an everyday word. It names him only when it
     is not the verb: "I hope", "we hope so", "hope to see", "hope he wins" are
     not mentions; "Hope yes", "Gov Hope no", "Hope: not sure" are. */
  function isHopeName(t, at, end) {
    const before = t.slice(Math.max(0, at - 14), at), after = t.slice(end, end + 12);
    if (/\b(i|we|they|you|he|she|let'?s|lets|really|just|still|and|i'm|we're|am|are|is|no|high|in|with|our|my|great|full|of)\s+$/.test(before) && !/\b(gov|governor|excellency)\s*$/.test(before)) return false;
    if (/^\s+(to|that|so|for|you|we|he|she|they|it|is|was|of|this|things|things|god|and|all)\b/.test(after)) return false;
    return true;
  }

  /* Where each candidate is named in a piece of text. */
  function mentions(text, cands) {
    const t = text.toLowerCase();
    const out = [];
    const roles = {}; cands.forEach(c => { roles[c.role] = (roles[c.role] || 0) + 1; });
    cands.forEach(c => {
      const HON = ['honourable', 'honorable', 'hon'];
      const words = [...c.aliases, ...(roles[c.role] === 1 ? (ROLE_WORDS[c.role] || []).filter(w => !(c.role === 'assembly' && roles.rep && HON.includes(w))) : [])];
      words.forEach(w => {
        const re = new RegExp('(^|[^a-z0-9])' + reEsc(w) + '(?=$|[^a-z0-9])', 'g');
        let m; while ((m = re.exec(t))) {
          const at = m.index + m[1].length, end = at + w.length;
          if (w === 'hope' && !isHopeName(t, at, end)) continue;
          out.push({ at, end, ids: [c.id] });
        }
      });
    });
    BOTH.forEach(w => {
      if (w === 'all' && !/\b(to|for|vote|support)\s+all\b|\ball\s*$|^all\b/.test(t)) return;
      const re = new RegExp('(^|[^a-z0-9])' + reEsc(w) + '(?=$|[^a-z0-9])', 'g');
      let m; while ((m = re.exec(t))) out.push({ at: m.index + m[1].length, end: m.index + m[1].length + w.length, ids: cands.map(c => c.id), both: true });
    });
    out.sort((a, b) => a.at - b.at || (b.end - b.at) - (a.end - a.at));
    // drop overlaps (longest wins at the same place)
    const kept = [];
    out.forEach(m => { const last = kept[kept.length - 1]; if (last && m.at < last.end) return; kept.push(m); });
    // merge neighbours that name the same candidate ("Prince Alex Mbata", "the senator, Mbata")
    const merged = [];
    kept.forEach(m => { const last = merged[merged.length - 1]; if (last && last.ids.join() === m.ids.join() && /^[\s,]*(the\s+)?[a-z]*[\s,]*$/.test(t.slice(last.end, m.at)) && m.at - last.end < 12) { last.end = m.end; return; } merged.push({ ...m }); });
    return merged;
  }

  /* Reads one note for the candidates on the call.
     Returns { [id]: { verdict, text, how } } where how is one of
     name, both, order, all, only, missing. */
  function readNote(fb, cands) {
    const res = {}; cands.forEach(c => { res[c.id] = { verdict: null, text: '', how: 'missing' }; });
    const note = clean(fb);
    if (!note) { cands.forEach(c => { res[c.id] = { verdict: null, text: '', how: 'all' }; }); return res; }

    const all = mentions(note, cands);
    if (!all.length) {
      const ord = cands.length > 1 ? orderedAnswers(note, cands.length) : null;
      if (ord) { cands.forEach((c, i) => { res[c.id] = i < ord.length ? { verdict: ord[i], text: note, how: 'order' } : { verdict: null, text: '', how: 'missing' }; }); return res; }
      const v = stanceOf(note);
      cands.forEach(c => { res[c.id] = { verdict: v, text: note, how: 'all' }; });
      return res;
    }

    // split into clauses, then each clause at every place a candidate is named
    const clauses = note.split(/(?:[;.\n|]+|,(?!\s*(?:and)\b)|\s+(?:but|while|however|whereas|though|although)\s+)/i).map(clean).filter(Boolean);
    const segs = [];
    clauses.forEach((cl, ci) => {
      const ms = mentions(cl, cands);
      if (!ms.length) {
        const prev = segs[segs.length - 1];
        if (prev) prev.text += ', ' + cl; else segs.push({ ids: null, text: cl, clause: ci, pre: true });
        return;
      }
      ms.forEach((m, i) => {
        const start = i === 0 ? 0 : m.at;
        const end = i + 1 < ms.length ? ms[i + 1].at : cl.length;
        segs.push({ ids: m.ids, both: m.both, text: clean(cl.slice(start, end)), clause: ci });
      });
    });
    const stanceText = s => stanceOf(s.replace(/\b(sen|hon|rep|reps)\b/gi, ' '));
    // text before the first name: an answer of its own ("yes, but not sure
    // about the rep") goes to the candidate the note does not name; otherwise
    // it belongs to the first named part ("yes to Mbata")
    if (segs[0] && segs[0].pre) {
      const p = segs.shift();
      const namedIds = new Set(segs.flatMap(s => s.ids));
      const rest = cands.filter(c => !namedIds.has(c.id)).map(c => c.id);
      if (segs[0] && rest.length && stanceText(p.text) && stanceText(segs[0].text)) segs.unshift({ ids: rest, text: p.text, clause: -1 });
      else if (segs[0]) segs[0].text = p.text + ', ' + segs[0].text;
    }
    segs.forEach(s => { s.stance = stanceText(s.text); if (!s.stance && ONLY.test(s.text.toLowerCase())) s.stance = 'positive'; });
    // a part with no answer of its own shares the answer next to it in the same clause
    segs.forEach((s, i) => {
      if (s.stance) return;
      const prev = segs[i - 1], next = segs[i + 1];
      if (prev && prev.clause === s.clause && prev.stance) s.stance = prev.stance;
      else if (next && next.clause === s.clause && next.stance) s.stance = next.stance;
    });
    const named = new Set();
    segs.forEach(s => s.ids.forEach(id => {
      named.add(id);
      const r = res[id];
      r.text = r.text ? r.text + '; ' + s.text : s.text;
      if (s.stance) r.verdict = s.stance;
      r.how = s.both ? 'both' : 'name';
    }));
    const onlyFor = segs.some(s => ONLY.test(s.text.toLowerCase()) && s.stance === 'positive');
    cands.forEach(c => { if (!named.has(c.id) && onlyFor) res[c.id] = { verdict: 'undecided', text: note, how: 'only' }; });
    return res;
  }

  const STATUS_OF = { positive: 'POSITIVE', negative: 'NEGATIVE', undecided: 'UNDECIDED', volunteer: 'VOLUNTEER', followup: 'FOLLOW-UP' };
  const PROCEDURAL = ['call back', 'callback', 'call later', 'busy', 'network', 'not audible', 'noise', 'noisy', 'driving', 'in a meeting', 'at work', 'language', 'switched off', 'wrong number', 'not the person'];

  /* files: { appId: rows[] }. Returns rows per candidate and what was read. */
  window.splitByCandidate = function (files, opts) {
    const overrides = (opts && opts.statusOverrides) || {};
    const out = {}; PROFILES.forEach(p => { out[p.id] = { rows: [], how: {}, apps: new Set() }; });
    const log = {}; const unknownLga = {};
    const byId = Object.fromEntries(PROFILES.map(p => [p.id, p]));

    IMO_APPS.forEach(app => {
      const rows = files[app.id]; if (!rows) return;
      const match = lgaMatcher(app.lgas);
      const candsIn = lga => app.candidates.filter(c => c.lgas === 'all' || (lga && c.lgas.includes(lga))).map(c => ({ ...byId[c.id], id: c.id }));
      const shared = app.candidates.length > 1;
      if (shared) log[app.id] = [];
      /* Candidates not asked on this app but counted whenever the feedback names
         them (the Governor). Only their names count here, never role words. */
      const extras = (window.MENTION_ANYWHERE || []).filter(id => !app.candidates.some(c => c.id === id) && byId[id])
        .map(id => ({ ...byId[id], id, role: 'named-' + id }));
      rows.forEach(r => {
        const lga = match(r.Location);
        if (!lga) { const k = clean(r.Location) || '(blank)'; (unknownLga[app.id] = unknownLga[app.id] || {})[k] = ((unknownLga[app.id] || {})[k] || 0) + 1; }
        const base = { ...r, Location: lga || r.Location };
        const cands = candsIn(lga);
        const push = (id, row, how) => { out[id].rows.push(row); out[id].how[how] = (out[id].how[how] || 0) + 1; out[id].apps.add(app.id); };
        const cls = mapStatus(r.Status, overrides);
        const fb = clean(r.Feedback);
        /* Named on this call although this app does not ask about them. */
        const named = fb && IMP.has(cls) ? extras.filter(e => mentions(fb, [e]).length) : [];
        if (cands.length < 2 && !named.length) { cands.forEach(c => push(c.id, base, 'single')); return; }
        if (!log[app.id]) log[app.id] = [];
        const entry = { r: base, lga, cands: cands.map(c => c.id), read: {} };
        const wrong = fb && IMP.has(cls) && R.wrongNumber.some(k => new RegExp('(^|[^a-z])' + reEsc(k) + '($|[^a-z])', 'i').test(fb));
        if (!cls || !IMP.has(cls) || cls === 'inapplicable' || cls === 'wrongnumber' || wrong) {
          const row = wrong ? { ...base, Status: 'WRONG NUMBER' } : base;
          cands.forEach(c => { push(c.id, row, 'call'); entry.read[c.id] = { verdict: null, how: 'call', status: clean(row.Status) }; });
          log[app.id].push(entry); return;
        }
        const t = ' ' + fb.toLowerCase() + ' ';
        const read = readNote(fb, cands.concat(named));
        /* A named extra candidate counts only when the note gives an answer for them. */
        entry.named = [];
        named.forEach(e => {
          const a = read[e.id];
          if (!a || !a.verdict || (a.how !== 'name' && a.how !== 'both')) return;
          const status = STATUS_OF[a.verdict];
          push(e.id, { ...base, Status: status, Feedback: a.text }, 'mention');
          entry.named.push({ id: e.id, verdict: a.verdict, status });
        });
        const procedural = cands.every(c => !read[c.id].verdict) && PROCEDURAL.some(k => t.includes(k));
        cands.forEach(c => {
          const a = read[c.id];
          let status, text, how = a.how;
          if (procedural) { status = r.Status; text = fb; how = 'call'; }
          else if (a.verdict) {
            status = STATUS_OF[a.verdict === 'positive' && cls === 'volunteer' && c.role !== 'president' ? 'volunteer' : a.verdict];
            text = a.text;
          } else if (a.how === 'missing') { status = STATUS_OF.followup; text = ''; }
          else { status = r.Status; text = fb; how = 'outcome'; }
          push(c.id, { ...base, Status: status, Feedback: text }, how);
          entry.read[c.id] = { verdict: a.verdict, how, status, text };
        });
        log[app.id].push(entry);
      });
    });
    Object.values(out).forEach(o => { o.apps = [...o.apps]; });
    return { byCandidate: out, log, unknownLga };
  };

  window.IMO_ANSWERS = { lgaMatcher, readNote, stanceOf, orderedAnswers, mentions, mapStatus };
})();
