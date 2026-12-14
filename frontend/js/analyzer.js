/* =====================================================================
 * RetinaScan AI - in-browser analysis engine (JavaScript port of the
 * Python lesion pipeline). Lets the tool run 100% offline / on GitHub
 * Pages: images never leave the user's device in this mode.
 * ===================================================================== */
(function (root) {
  "use strict";
  const LABELS = ["No DR", "Mild NPDR", "Moderate NPDR", "Severe NPDR", "Proliferative DR"];

  // ---------- helpers ----------
  function percentile(arr, mask, p) {
    const hist = new Uint32Array(256);
    let n = 0;
    for (let i = 0; i < arr.length; i++) if (mask[i]) { hist[arr[i]]++; n++; }
    let target = n * p, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= target) return v; }
    return 255;
  }

  // Fast median filter (Huang sliding histogram), square kernel
  function medianFilter(src, w, h, k) {
    const r = k >> 1, out = new Uint8Array(w * h), half = Math.floor(k * k / 2);
    const hist = new Uint32Array(256);
    const px = (x, y) => src[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
    for (let y = 0; y < h; y++) {
      hist.fill(0);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) hist[px(dx, y + dy)]++;
      let med = 0, below = 0;
      // find median
      const findMed = () => { let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > half) return v; } return 255; };
      med = findMed(); below = 0; for (let v = 0; v < med; v++) below += hist[v];
      out[y * w] = med;
      for (let x = 1; x < w; x++) {
        for (let dy = -r; dy <= r; dy++) {
          const o = px(x - r - 1, y + dy), n = px(x + r, y + dy);
          hist[o]--; if (o < med) below--;
          hist[n]++; if (n < med) below++;
        }
        while (below > half) { med--; below -= hist[med]; }
        while (below + hist[med] <= half) { below += hist[med]; med++; }
        out[y * w + x] = med;
      }
    }
    return out;
  }

  function boxBlur(src, w, h, r) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h), k = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      let s = 0;
      for (let x = -r; x <= r; x++) s += src[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        tmp[y * w + x] = s / k;
        s += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = s / k;
        s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
    return out;
  }

  // connected components (8-connectivity) with shape filtering
  function components(bin, w, h, minA, maxA, minFill, maxAspect) {
    const seen = new Uint8Array(w * h), found = [], stack = [];
    for (let i = 0; i < bin.length; i++) {
      if (!bin[i] || seen[i]) continue;
      let area = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, sx = 0, sy = 0;
      stack.push(i); seen[i] = 1;
      while (stack.length) {
        const p = stack.pop(), x = p % w, y = (p / w) | 0;
        area++; sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (bin[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
        }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (area < minA || area > maxA) continue;
      const fill = area / (bw * bh), aspect = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh));
      if (fill < minFill || aspect > maxAspect) continue;
      found.push({ x: x0, y: y0, w: bw, h: bh, area, cx: sx / area, cy: sy / area });
    }
    return found;
  }

  // ---------- quality ----------
  function quality(rgba, w, h, mask) {
    const n = w * h, gray = new Float32Array(n);
    let cnt = 0, sum = 0, sum2 = 0, over = 0;
    for (let i = 0; i < n; i++) {
      const g = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
      gray[i] = g;
      if (mask[i]) { cnt++; sum += g; sum2 += g * g; if (g > 245) over++; }
    }
    const coverage = cnt / n, mean = sum / Math.max(1, cnt);
    const std = Math.sqrt(Math.max(0, sum2 / Math.max(1, cnt) - mean * mean));
    let ls = 0, ls2 = 0, lc = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x; if (!mask[i]) continue;
      const l = gray[i - 1] + gray[i + 1] + gray[i - w] + gray[i + w] - 4 * gray[i];
      ls += l; ls2 += l * l; lc++;
    }
    const sharp = lc ? ls2 / lc - (ls / lc) ** 2 : 0;
    const issues = []; let score = 100;
    if (coverage < 0.30) { issues.push("Retina not centred or too small in frame"); score -= 35; }
    if (mean < 40) { issues.push("Image too dark"); score -= 30; }
    else if (mean > 200) { issues.push("Image over-exposed"); score -= 25; }
    if (std < 18) { issues.push("Low contrast"); score -= 20; }
    if (sharp < 15) { issues.push("Image is blurry / out of focus"); score -= 45; }
    if (over / Math.max(1, cnt) > 0.08) { issues.push("Glare / reflection detected"); score -= 15; }
    score = Math.max(0, Math.min(100, score));
    return { score: +score.toFixed(1), ok: score >= 60, brightness: +mean.toFixed(1), contrast: +std.toFixed(1),
             sharpness: +sharp.toFixed(1), fov_coverage: +coverage.toFixed(3), issues };
  }

  // ---------- lesion detection ----------
  function detect(rgba, w, h) {
    const n = w * h, mask = new Uint8Array(n), green = new Uint8Array(n);
    let cnt = 0, mx = 0, my = 0;
    for (let i = 0; i < n; i++) {
      green[i] = rgba[i * 4 + 1];
      if (rgba[i * 4] > 20) { mask[i] = 1; cnt++; mx += i % w; my += (i / w) | 0; }
    }
    const fx = mx / Math.max(1, cnt), fy = my / Math.max(1, cnt), fr = Math.sqrt(cnt / Math.PI);
    const inner = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = i % w, y = (i / w) | 0;
      inner[i] = mask[i] && ((x - fx) ** 2 + (y - fy) ** 2 < (fr - 14) ** 2) ? 1 : 0;
    }
    // contrast stretch (stand-in for CLAHE)
    const lo = percentile(green, mask, 0.01), hi = percentile(green, mask, 0.99), span = Math.max(1, hi - lo);
    const g = new Uint8Array(n);
    for (let i = 0; i < n; i++) g[i] = mask[i] ? Math.max(0, Math.min(255, ((green[i] - lo) * 255) / span)) : 0;
    const bg = medianFilter(g, w, h, 41);

    // optic disc = brightest smoothed region
    let b = boxBlur(g, w, h, 12); b = boxBlur(b, w, h, 12);
    let best = -1, od = [w / 2, h / 2];
    for (let i = 0; i < n; i++) if (mask[i] && b[i] > best) { best = b[i]; od = [i % w, (i / w) | 0]; }
    const odR = Math.round(w * 0.09);
    const dir = od[0] < w / 2 ? 1 : -1;
    const mac = [Math.round(od[0] + dir * w * 0.30), Math.round(od[1] + h * 0.02)], macR = Math.round(w * 0.11);

    const dark = new Uint8Array(n), bright = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (!inner[i]) continue;
      const x = i % w, y = (i / w) | 0, dOD = (x - od[0]) ** 2 + (y - od[1]) ** 2;
      if (dOD > odR * odR && bg[i] - g[i] > DARK_T) dark[i] = 1;
      const r = rgba[i * 4], bl = rgba[i * 4 + 2];
      if (dOD > (odR + 12) ** 2 && g[i] - bg[i] > BRIGHT_T && r - bl > 60) bright[i] = 1;
    }
    const micro = components(dark, w, h, 3, 40, 0.45, 2.0);
    const hem = components(dark, w, h, 41, 2500, 0.35, 2.6);
    const exu = components(bright, w, h, 6, 3000, 0.2, 4.0);

    const quads = [0, 0, 0, 0];
    for (const l of micro.concat(hem)) quads[(l.cx >= w / 2 ? 0 : 1) + (l.cy < h / 2 ? 0 : 2)]++;
    const macEx = exu.filter(e => (e.cx - mac[0]) ** 2 + (e.cy - mac[1]) ** 2 < macR * macR).length;
    const hemPct = (100 * hem.reduce((s, x) => s + x.area, 0)) / Math.max(1, cnt);
    return { mask, microaneurysms: micro, hemorrhages: hem, exudates: exu,
             optic_disc: { x: od[0], y: od[1], r: odR }, macula: { x: mac[0], y: mac[1], r: macR },
             quadrant_red_lesions: quads, macular_exudates: macEx, hemorrhage_area_pct: +hemPct.toFixed(3) };
  }
  const DARK_T = 38, BRIGHT_T = 55;

  function grade(les) {
    const ma = les.microaneurysms.length, he = les.hemorrhages.length, ex = les.exudates.length;
    const q4 = les.quadrant_red_lesions.filter(q => q >= 5).length, area = les.hemorrhage_area_pct;
    let g, reason;
    if (area > 2.5 || (he >= 25 && ex >= 8)) { g = 4; reason = "Extensive haemorrhage area - possible neovascularisation / vitreous bleed"; }
    else if (he >= 12 || q4 === 4) { g = 3; reason = "Many haemorrhages spread across all four quadrants (4-2-1 rule)"; }
    else if (he >= 1 || ex >= 1 || ma > 10) { g = 2; reason = "Haemorrhages and/or hard exudates present"; }
    else if (ma >= 1) { g = 1; reason = "Microaneurysms only"; }
    else { g = 0; reason = "No diabetic lesions detected"; }
    const evidence = ma + 2 * he + ex, bnd = [1, 4, 12, 25, 40][g];
    const conf = 0.62 + 0.33 * Math.min(1, Math.abs(evidence - bnd) / (bnd + 3));
    const probs = [0, 1, 2, 3, 4].map(i => +(i === g ? conf : (1 - conf) / 4).toFixed(3));
    return { grade: g, label: LABELS[g], confidence: +conf.toFixed(3), probabilities: probs, reason };
  }

  /** Main entry: rgba = Uint8ClampedArray of a square (ideally 512x512) fundus image. */
  function analyze(rgba, w, h) {
    const les = detect(rgba, w, h);
    const q = quality(rgba, w, h, les.mask);
    const g = grade(les);
    let followup = [12, 12, 3, 1, 0][g.grade], referral = ["ROUTINE", "ROUTINE", "SOON", "URGENT", "URGENT"][g.grade];
    const dme = les.macular_exudates > 0;
    if (dme && referral !== "URGENT") { referral = "SOON"; followup = Math.min(followup, 1); }
    if (!q.ok) { referral = "RETAKE"; followup = null; }
    return {
      quality: q, grade: q.ok ? g.grade : null, label: q.ok ? g.label : "Ungradable",
      confidence: g.confidence, probabilities: g.probabilities, reason: g.reason,
      lesions: { microaneurysms: les.microaneurysms.length, hemorrhages: les.hemorrhages.length,
                 exudates: les.exudates.length, macular_exudates: les.macular_exudates,
                 hemorrhage_area_pct: les.hemorrhage_area_pct, quadrants: les.quadrant_red_lesions },
      macular_edema_risk: dme, referral, followup_months: followup, model_used: "browser-lesion-cv-v1",
      _detail: les,
    };
  }

  /** Ben Graham local-colour normalisation for the "Enhanced" view. */
  function enhance(rgba, w, h) {
    const out = new Uint8ClampedArray(rgba.length);
    for (let c = 0; c < 3; c++) {
      const ch = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) ch[i] = rgba[i * 4 + c];
      let b = boxBlur(ch, w, h, 8); b = boxBlur(b, w, h, 8); b = boxBlur(b, w, h, 8);
      for (let i = 0; i < w * h; i++) out[i * 4 + c] = rgba[i * 4] > 20 ? 4 * ch[i] - 4 * b[i] + 128 : 0;
    }
    for (let i = 0; i < w * h; i++) out[i * 4 + 3] = 255;
    return out;
  }

  const api = { analyze, enhance, LABELS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RSAnalyzer = api;
})(typeof window !== "undefined" ? window : globalThis);
