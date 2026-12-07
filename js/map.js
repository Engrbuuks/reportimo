/*
  LGA MAP
  Draws Imo State's LGAs (js/imo_map.js) shaded by a value, usually the support
  rate. When a report covers a few LGAs, the map zooms to them and shows the
  neighbouring LGAs faintly for context.

  lgaMap(values, opts)
    values  { 'Owerri North': { v: 0.44, text: '44%' }, ... }   v from 0 to 1
    opts    w, h           size in px
            focus          LGA names to zoom to (default: every LGA in values)
            from, to       colours for the lowest and highest value
            other          fill for LGAs outside the report
            line, ink      border and label colours
            full           true to always show the whole state
            title          legend caption
*/
(function () {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };

  const boxCache = {};
  function bbox(name) {
    if (boxCache[name]) return boxCache[name];
    const nums = IMO_MAP.lgas[name].d.match(/-?\d+(\.\d+)?/g).map(Number);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i + 1 < nums.length; i += 2) { x0 = Math.min(x0, nums[i]); x1 = Math.max(x1, nums[i]); y0 = Math.min(y0, nums[i + 1]); y1 = Math.max(y1, nums[i + 1]); }
    return (boxCache[name] = [x0, y0, x1, y1]);
  }

  window.lgaMap = function (values, o = {}) {
    if (!window.IMO_MAP) return '';
    const w = o.w || 400, h = o.h || 380;
    const from = o.from || '#E8EEF9', to = o.to || '#052D73', other = o.other || '#EEF0F4', line = o.line || '#FFFFFF', ink = o.ink || '#1C1340';
    const names = Object.keys(IMO_MAP.lgas);
    const focus = (o.focus || Object.keys(values)).filter(n => IMO_MAP.lgas[n]);
    // view: the focus LGAs with some margin, or the whole state
    let vb = [0, 0, IMO_MAP.w, IMO_MAP.h];
    if (!o.full && focus.length && focus.length < names.length) {
      const b = focus.map(bbox).reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]);
      let bw = b[2] - b[0], bh = b[3] - b[1];
      const pad = Math.max(bw, bh) * 0.12;
      let x = b[0] - pad, y = b[1] - pad; bw += pad * 2; bh += pad * 2;
      const want = w / h; // match the box to the drawing's shape
      if (bw / bh < want) { const nw = bh * want; x -= (nw - bw) / 2; bw = nw; } else { const nh = bw / want; y -= (nh - bh) / 2; bh = nh; }
      vb = [x, y, bw, bh];
    }
    const k = vb[2] / w; // map units per pixel
    const vals = focus.map(n => values[n]).filter(Boolean).map(x => x.v);
    const lo = o.min != null ? o.min : Math.min(...vals, 1), hi = o.max != null ? o.max : Math.max(...vals, 0);
    const fillOf = v => mix(from, to, hi > lo ? (v - lo) / (hi - lo) : 1);
    let shapes = '', labels = '';
    names.forEach(n => {
      const L = IMO_MAP.lgas[n], inF = focus.includes(n), val = values[n];
      const fill = inF ? (val ? fillOf(val.v) : mix(from, other, .5)) : other;
      shapes += `<path d="${L.d}" fill="${fill}" stroke="${line}" stroke-width="${(inF ? 1.3 : .8) * k}" stroke-linejoin="round"/>`;
      if (inF) {
        /* Labels shrink to fit small LGAs (Owerri Municipal) so they never spill
           over their neighbours. */
        const name0 = focus.length > 12 ? n.replace(' Municipal', ' Mun.').replace(' Mbaise', '').replace('Ihitte/Uboma', 'Ihitte/U.').replace('Ohaji/Egbema', 'Ohaji/E.') : n;
        const bb = bbox(n), wpx = (bb[2] - bb[0]) / k, hpx = (bb[3] - bb[1]) / k;
        const base = o.fontSize || 10.5, fit = Math.min(base, (wpx * .92) / (name0.length * .56), hpx / 2.8);
        const fs = Math.max(fit, 5.2) * k, dark = val ? lum(fillOf(val.v)) < .35 : false;
        const col = val ? (dark ? '#FFFFFF' : (o.inkOnLight || ink)) : ink;
        labels += `<text x="${L.x}" y="${L.y - (val ? fs * .25 : 0)}" font-size="${fs}" text-anchor="middle" fill="${col}" font-weight="600" paint-order="stroke" stroke="${dark ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.55)'}" stroke-width="${fs * .18}">${esc(name0)}</text>`;
        if (val) labels += `<text x="${L.x}" y="${L.y + fs * .95}" font-size="${fs * 1.05}" text-anchor="middle" fill="${col}" font-weight="800">${esc(val.text)}</text>`;
      } else if (o.showOthers) {
        labels += `<text x="${L.x}" y="${L.y}" font-size="${7.5 * k}" text-anchor="middle" fill="${o.otherInk || '#9AA0B2'}">${esc(n)}</text>`;
      }
    });
    const map = `<svg class="lgamap" viewBox="${vb.join(' ')}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" font-family="Poppins, Arial, sans-serif"><path d="${IMO_MAP.outline}" fill="none" stroke="${o.edge || 'rgba(0,0,0,.18)'}" stroke-width="${2 * k}"/>${shapes}${labels}</svg>`;
    if (o.legend === false || !vals.length) return map;
    const pct = v => Math.round(v * 100) + '%';
    const id = 'lg' + Math.random().toString(36).slice(2, 8);
    const legend = `<svg width="${Math.min(w, 260)}" height="40" font-family="Poppins, Arial, sans-serif"><defs><linearGradient id="${id}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
      <text x="0" y="10" font-size="9.5" fill="${o.legendInk || ink}">${esc(o.title || 'Support rate')}</text>
      <rect x="0" y="15" width="${Math.min(w, 260) - 70}" height="9" rx="4.5" fill="url(#${id})"/>
      <text x="${Math.min(w, 260) - 64}" y="23" font-size="9.5" fill="${o.legendInk || ink}">${pct(lo)} to ${pct(hi)}</text>
      <text x="0" y="37" font-size="7" fill="${o.legendInk || ink}" opacity=".6">Boundaries: geoBoundaries, CC BY 4.0</text></svg>`;
    return `<div class="mapwrap">${map}<div class="maplegend">${legend}</div></div>`;
  };
})();
