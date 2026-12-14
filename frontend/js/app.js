/* =====================================================================
 * RetinaScan AI - frontend application (vanilla JavaScript, no framework)
 * ===================================================================== */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = d => d ? new Date(d).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" }) : "-";
  const GRADE_COLORS = ["#16a34a", "#84cc16", "#f59e0b", "#ea580c", "#dc2626"];
  const SAMPLES = ["healthy", "mild", "moderate", "severe", "blurry"];
  const gradeChip = g => g == null ? `<span class="g gx">?</span>` : `<span class="g g${g}">${g}</span>`;
  const label = (g, fallback) => g == null ? (fallback || "Ungradable") : t("label." + g);

  const state = { eye: "OD", file: null, current: null, editingId: null };

  function toast(msg) {
    const el = $("#toast"); el.textContent = msg; el.classList.add("show");
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("show"), 2800);
  }

  // ------------------------------------------------------------ routing
  const TITLES = { dashboard: "nav.dashboard", screen: "nav.screen", patients: "nav.patients", learn: "nav.learn", settings: "nav.settings" };
  function route() {
    const page = (location.hash || "#dashboard").slice(1).split("?")[0];
    if (!TITLES[page]) return;
    $$(".page").forEach(p => p.classList.toggle("active", p.id === "page-" + page));
    $$(".nav-link").forEach(a => a.classList.toggle("active", a.dataset.page === page));
    $("#pageTitle").textContent = t(TITLES[page], $(`.nav-link[data-page=${page}] span:last-child`).dataset.en || page);
    $("#sidebar").classList.remove("open");
    if (page === "dashboard") renderDashboard();
    if (page === "patients") renderPatients();
    if (page === "screen") fillPatientSelect();
  }

  // ------------------------------------------------------------ image helpers
  function loadImg(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Could not read image")); i.src = src; });
  }
  /** Crops to the retina, pads to square, resizes to 512 (same as Python standardize()). */
  function standardize(img) {
    const sw = 256, sh = Math.round(256 * img.height / img.width);
    const s = Object.assign(document.createElement("canvas"), { width: sw, height: sh });
    const sc = s.getContext("2d", { willReadFrequently: true }); sc.drawImage(img, 0, 0, sw, sh);
    const d = sc.getImageData(0, 0, sw, sh).data;
    let x0 = sw, y0 = sh, x1 = 0, y1 = 0;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (d[(y * sw + x) * 4] > 20) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 <= x0) { x0 = 0; y0 = 0; x1 = sw - 1; y1 = sh - 1; }
    const k = img.width / sw, cx = x0 * k, cy = y0 * k, cw = (x1 - x0 + 1) * k, ch = (y1 - y0 + 1) * k;
    const side = Math.max(cw, ch), N = 512;
    const c = Object.assign(document.createElement("canvas"), { width: N, height: N });
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, N, N);
    const sc2 = N / side;
    ctx.drawImage(img, cx, cy, cw, ch, (N - cw * sc2) / 2, (N - ch * sc2) / 2, cw * sc2, ch * sc2);
    return c;
  }
  function overlayCanvas(base, det) {
    const N = base.width, c = Object.assign(document.createElement("canvas"), { width: N, height: N });
    const ctx = c.getContext("2d"); ctx.drawImage(base, 0, 0);
    // density heat-map
    const heat = Object.assign(document.createElement("canvas"), { width: N, height: N }), hc = heat.getContext("2d");
    hc.filter = "blur(18px)";
    const pts = [...det.microaneurysms.map(l => [l, 1]), ...det.hemorrhages.map(l => [l, 3]), ...det.exudates.map(l => [l, 1])];
    pts.forEach(([l, w]) => { hc.fillStyle = `rgba(255,${w > 1 ? 40 : 160},0,${0.35 * w})`; hc.beginPath(); hc.arc(l.cx, l.cy, 16, 0, 7); hc.fill(); });
    ctx.globalAlpha = .75; ctx.drawImage(heat, 0, 0); ctx.globalAlpha = 1;
    const ring = (arr, col) => arr.forEach(l => { ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(l.cx, l.cy, Math.max(5, Math.max(l.w, l.h) * .8), 0, 7); ctx.stroke(); });
    ring(det.microaneurysms, "#ffe600"); ring(det.hemorrhages, "#ff2d2d"); ring(det.exudates, "#00e5ff");
    ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.font = "12px Inter, sans-serif"; ctx.fillStyle = "#fff";
    const od = det.optic_disc, mac = det.macula;
    ctx.beginPath(); ctx.arc(od.x, od.y, od.r, 0, 7); ctx.stroke(); ctx.fillText("Optic disc", od.x - 28, od.y - od.r - 6);
    ctx.beginPath(); ctx.arc(mac.x, mac.y, mac.r, 0, 7); ctx.stroke(); ctx.fillText("Macula", mac.x - 20, mac.y - mac.r - 6);
    return c;
  }
  const jpeg = (canvas, size = 256) => {
    const c = Object.assign(document.createElement("canvas"), { width: size, height: size });
    c.getContext("2d").drawImage(canvas, 0, 0, size, size); return c.toDataURL("image/jpeg", .82);
  };

  // ------------------------------------------------------------ screening flow
  async function setFile(file) {
    if (!file || !file.type.startsWith("image/")) return toast("Please choose an image file");
    if (file.size > 15 * 1024 * 1024) return toast("Image is larger than 15 MB");
    state.file = file;
    const url = URL.createObjectURL(file);
    $("#previewImg").src = url; $("#previewImg").hidden = false; $("#dropHint").hidden = true;
    $("#analyzeBtn").disabled = false;
  }

  async function analyze() {
    const pid = $("#patientSelect").value;
    if (!pid) return toast("Select or add a patient first");
    if (!state.file) return toast("Choose an image first");
    const patient = await Store.patient(pid);
    const btn = $("#analyzeBtn"); btn.disabled = true; btn.textContent = "Analyzing…";
    $("#results").classList.add("analyzing"); $("#resultsEmpty").hidden = false; $("#resultsBody").hidden = true;
    await new Promise(r => setTimeout(r, 60)); // let UI repaint
    try {
      const prev = (await Store.screenings(pid)).find(s => s.eye === state.eye && s.drGrade != null);
      let R;
      if (Store.server()) {
        const res = await Store.uploadScreening(pid, state.eye, state.file);
        const ai = res.ai, s = res.screening;
        R = { ...ai, id: s.id, patientId: pid, eye: state.eye, risk: s.riskScore, riskCat: res.riskCategory,
              progression: res.progression, screenedAt: s.screenedAt,
              images: { original: $("#previewImg").src, enhanced: ai.images.enhanced, overlay: ai.images.overlay } };
      } else {
        const img = await loadImg(URL.createObjectURL(state.file));
        const base = standardize(img), N = base.width;
        const px = base.getContext("2d").getImageData(0, 0, N, N).data;
        const ai = RSAnalyzer.analyze(px, N, N);
        const enh = Object.assign(document.createElement("canvas"), { width: N, height: N });
        enh.getContext("2d").putImageData(new ImageData(RSAnalyzer.enhance(px, N, N), N, N), 0, 0);
        const ov = overlayCanvas(base, ai._detail);
        const risk = ai.quality.ok ? Store.risk(ai.grade, ai.macular_edema_risk, patient) : null;
        const progression = !prev || ai.grade == null ? "FIRST_SCREENING" : ai.grade > prev.drGrade ? "WORSENED" : ai.grade < prev.drGrade ? "IMPROVED" : "STABLE";
        const rec = Store.saveLocalScreening({
          patientId: patient.id, eye: state.eye, qualityScore: ai.quality.score, qualityOk: ai.quality.ok,
          drGrade: ai.grade, drLabel: ai.label, confidence: Math.round(ai.confidence * 1000) / 10,
          microaneurysms: ai.lesions.microaneurysms, hemorrhages: ai.lesions.hemorrhages, exudates: ai.lesions.exudates,
          macularEdemaRisk: ai.macular_edema_risk, riskScore: risk, referral: ai.referral, followupMonths: ai.followup_months,
          modelUsed: ai.model_used, screenedAt: new Date().toISOString(), thumb: jpeg(base), overlayThumb: jpeg(ov),
        });
        delete ai._detail;
        R = { ...ai, id: rec.id, patientId: patient.id, eye: state.eye, risk, riskCat: Store.riskCategory(risk), progression,
              screenedAt: rec.screenedAt, images: { original: base.toDataURL("image/jpeg", .9), enhanced: enh.toDataURL("image/jpeg", .9), overlay: ov.toDataURL("image/jpeg", .9) } };
      }
      R.patient = patient;
      state.current = R;
      renderResult(R);
      toast("Analysis complete");
    } catch (e) {
      console.error(e);
      toast(e.message.includes("Failed to fetch") ? "Server not reachable - switch to Offline mode in Settings" : e.message);
    } finally {
      btn.disabled = false; btn.textContent = t("scr.analyze", "Analyze with AI");
      $("#results").classList.remove("analyzing");
    }
  }

  function renderResult(R) {
    $("#resultsEmpty").hidden = true; $("#resultsBody").hidden = false;
    const ref = R.referral, due = R.followup_months != null ? new Date(Date.now() + R.followup_months * 30.44 * 864e5) : null;
    const prog = { WORSENED: "⬆ Worse than last visit", IMPROVED: "⬇ Better than last visit", STABLE: "＝ Stable since last visit" }[R.progression] || "";
    $("#refBanner").className = "banner " + ref;
    $("#refBanner").innerHTML = `<span>${ref === "URGENT" ? "⚠" : ref === "RETAKE" ? "↻" : ref === "SOON" ? "➜" : "✓"}</span><div>${esc(t("ref." + ref))}
      ${due && ref !== "URGENT" ? `<br><small>Next check by ${fmtDate(due)}</small>` : ""}${prog ? `<br><small>${prog}</small>` : ""}
      ${R.macular_edema_risk ? `<br><small>⚠ Exudates near the macula - possible diabetic macular edema</small>` : ""}</div>`;
    setView("original");
    $("#gradeLabel").textContent = label(R.grade, R.label);
    $("#gradeLabel").style.color = R.grade != null ? GRADE_COLORS[R.grade] : "";
    $("#gradeReason").textContent = R.quality.ok ? `${R.reason} · confidence ${(R.confidence * 100).toFixed(0)}% · ${R.model_used}` : R.quality.issues.join(" · ");
    $("#gradeScale").innerHTML = [0, 1, 2, 3, 4].map(g => `<div class="${g === R.grade ? "on" : ""}" style="background:${GRADE_COLORS[g]}">${g}</div>`).join("");
    const risk = R.risk ?? 0, cat = R.riskCat;
    $("#riskArc").style.strokeDasharray = `${R.risk == null ? 0 : risk * 0.974} 100`;
    $("#riskArc").style.opacity = R.risk == null ? 0 : 1;
    $("#riskArc").style.stroke = cat === "HIGH" ? "#dc2626" : cat === "MODERATE" ? "#f59e0b" : "#14b8a6";
    $("#riskVal").textContent = R.risk == null ? "-" : Math.round(risk);
    $("#lMA").textContent = R.lesions.microaneurysms; $("#lHE").textContent = R.lesions.hemorrhages; $("#lEX").textContent = R.lesions.exudates;
    $("#probBars").innerHTML = R.probabilities.map((p, g) => `<div class="bar"><span>${label(g)}</span><div class="track"><div class="fill" style="background:${GRADE_COLORS[g]}" data-w="${p * 100}"></div></div><span>${(p * 100).toFixed(1)}%</span></div>`).join("");
    requestAnimationFrame(() => $$("#probBars .fill").forEach(f => f.style.width = f.dataset.w + "%"));
    const q = R.quality;
    $("#qualityBox").innerHTML = `
      <div class="qrow"><span>Overall quality</span><b style="color:${q.ok ? "var(--g0)" : "var(--danger)"}">${q.score}/100 ${q.ok ? "✓ gradable" : "✗ ungradable"}</b></div>
      <div class="qrow"><span>Sharpness (focus)</span><b>${q.sharpness}</b></div>
      <div class="qrow"><span>Brightness</span><b>${q.brightness}</b></div>
      <div class="qrow"><span>Contrast</span><b>${q.contrast}</b></div>
      <div class="qrow"><span>Retina coverage</span><b>${(q.fov_coverage * 100).toFixed(0)}%</b></div>
      ${q.issues.length ? `<p class="small" style="color:var(--danger)">${q.issues.map(esc).join("<br>")}</p>` : ""}
      <div class="qrow"><span>Haemorrhage area</span><b>${R.lesions.hemorrhage_area_pct}% of retina</b></div>
      <div class="qrow"><span>Red lesions per quadrant</span><b>${R.lesions.quadrants.join(" / ")}</b></div>`;
    $("#overrideGrade").innerHTML = `<option value="">AI: ${esc(label(R.grade, R.label))}</option>` + [0, 1, 2, 3, 4].map(g => `<option value="${g}">${g} - ${label(g)}</option>`).join("");
    $("#notes").value = ""; $("#reviewer").value = "";
    $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function setView(v) {
    const R = state.current; if (!R) return;
    $$("#viewTabs button").forEach(b => b.classList.toggle("on", b.dataset.view === v));
    const cmp = v === "compare";
    $("#compareBox").hidden = !cmp; $("#viewImg").hidden = cmp;
    if (cmp) { $("#cmpA").src = R.images.overlay; $("#cmpB").src = R.images.original; updateCompare(); }
    else $("#viewImg").src = R.images[v];
  }
  function updateCompare() { $("#cmpTop").style.clipPath = `inset(0 ${100 - $("#cmpRange").value}% 0 0)`; }

  // ------------------------------------------------------------ result actions
  function summaryText(R) {
    const p = R.patient || {};
    return `RetinaScan AI report\nPatient: ${p.fullName} (${p.patientCode})\nEye: ${R.eye === "OD" ? "Right (OD)" : "Left (OS)"}\n` +
      `Result: ${label(R.grade, R.label)}\nLesions: ${R.lesions.microaneurysms} microaneurysms, ${R.lesions.hemorrhages} haemorrhages, ${R.lesions.exudates} exudates\n` +
      `Risk score: ${R.risk ?? "-"}/100\nAdvice: ${t("ref." + R.referral)}\n(AI screening aid - confirm with an eye doctor)`;
  }
  function speak() {
    const R = state.current; if (!R || !("speechSynthesis" in window)) return toast("Speech not supported");
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(LANG === "hi"
      ? `परिणाम: ${label(R.grade, R.label)}. ${t("ref." + R.referral)}`
      : `Result: ${label(R.grade, R.label)}. ${R.lesions.microaneurysms} microaneurysms, ${R.lesions.hemorrhages} haemorrhages and ${R.lesions.exudates} exudates found. ${t("ref." + R.referral)}`);
    u.lang = LANG === "hi" ? "hi-IN" : "en-IN"; speechSynthesis.speak(u);
  }
  function download(name, content, type) {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([content], { type })), download: name });
    document.body.appendChild(a); a.click(); a.remove();
  }
  function ics() {
    const R = state.current; if (!R) return;
    const months = R.followup_months ?? 0;
    const d = new Date(Date.now() + Math.max(7, months * 30.44) * 864e5);
    const ds = d.toISOString().slice(0, 10).replace(/-/g, "");
    const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RetinaScan AI//EN", "BEGIN:VEVENT",
      `UID:${R.id}@retinascan`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
      `DTSTART;VALUE=DATE:${ds}`, `SUMMARY:Diabetic eye check - ${R.patient?.fullName || ""}`,
      `DESCRIPTION:${t("ref." + R.referral)} (last result: ${label(R.grade, R.label)})`,
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:Eye screening tomorrow", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    download(`eye-followup-${R.patient?.patientCode || "patient"}.ics`, body, "text/calendar");
  }
  async function share() {
    const R = state.current; if (!R) return;
    const text = summaryText(R);
    if (navigator.share) { try { await navigator.share({ title: "RetinaScan AI report", text }); } catch {} }
    else window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
  }
  function printReport() {
    const R = state.current; if (!R) return;
    const p = R.patient || {};
    $("#printReport").innerHTML = `
      <h1>RetinaScan AI · Diabetic Retinopathy Screening Report</h1>
      <table>
        <tr><td><b>Patient</b></td><td>${esc(p.fullName)} (${esc(p.patientCode)})</td><td><b>Date</b></td><td>${fmtDate(R.screenedAt)}</td></tr>
        <tr><td><b>Gender / DOB</b></td><td>${esc(p.gender || "-")} / ${esc(p.dateOfBirth || "-")}</td><td><b>Eye</b></td><td>${R.eye === "OD" ? "Right (OD)" : "Left (OS)"}</td></tr>
        <tr><td><b>Diabetes</b></td><td>${esc(p.diabetesType || "-")} since ${esc(p.diabetesSinceYear || "-")}</td><td><b>HbA1c / BP</b></td><td>${esc(p.hba1c ?? "-")}% / ${esc(p.systolicBp ?? "-")} mmHg</td></tr>
        <tr><td><b>Result</b></td><td><b>${esc(label(R.grade, R.label))}</b> (ICDR ${R.grade ?? "-"})</td><td><b>Risk score</b></td><td>${R.risk ?? "-"}/100 ${R.riskCat || ""}</td></tr>
        <tr><td><b>Lesions</b></td><td colspan="3">${R.lesions.microaneurysms} microaneurysms · ${R.lesions.hemorrhages} haemorrhages · ${R.lesions.exudates} hard exudates${R.macular_edema_risk ? " · exudates near macula" : ""}</td></tr>
        <tr><td><b>Image quality</b></td><td>${R.quality.score}/100</td><td><b>Model</b></td><td>${esc(R.model_used)}</td></tr>
        <tr><td><b>Recommendation</b></td><td colspan="3"><b>${esc(t("ref." + R.referral))}</b></td></tr>
        <tr><td><b>Doctor notes</b></td><td colspan="3">${esc($("#notes").value) || "&nbsp;"}<br><br>Signature: ____________________ ${esc($("#reviewer").value)}</td></tr>
      </table>
      <div class="imgs"><img src="${R.images.original}" alt=""><img src="${R.images.overlay}" alt=""></div>
      <p style="font-size:11px;color:#555">This report was generated by an AI screening aid and must be confirmed by a qualified eye-care professional.</p>`;
    setTimeout(() => window.print(), 100);
  }
  async function saveReview() {
    const R = state.current; if (!R) return;
    const g = $("#overrideGrade").value;
    const body = { doctorNotes: $("#notes").value, reviewedBy: $("#reviewer").value };
    if (g !== "") { body.drGrade = +g; body.drLabel = label(+g); }
    try { await Store.review(R.id, body); toast("Review saved"); } catch (e) { toast(e.message); }
  }

  // ------------------------------------------------------------ dashboard
  function drawBars(canvas, counts) {
    const dpr = window.devicePixelRatio || 1, W = canvas.clientWidth || 400, H = 220;
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + "px";
    const c = canvas.getContext("2d"); c.scale(dpr, dpr); c.clearRect(0, 0, W, H);
    const max = Math.max(1, ...counts), bw = (W - 40) / 5, ink = getComputedStyle(document.body).getPropertyValue("--muted");
    c.font = "12px Inter, sans-serif"; c.textAlign = "center";
    counts.forEach((n, i) => {
      const h = (H - 60) * n / max, x = 20 + i * bw + bw * .18, w = bw * .64, y = H - 30 - h;
      c.fillStyle = GRADE_COLORS[i]; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, 6) : c.rect(x, y, w, h); c.fill();
      c.fillStyle = ink; c.fillText(n, x + w / 2, y - 6); c.fillText(["No DR", "Mild", "Moderate", "Severe", "PDR"][i], x + w / 2, H - 10);
    });
  }
  async function renderDashboard() {
    try {
      const [ps, ss] = await Promise.all([Store.patients(), Store.screenings()]);
      const byId = Object.fromEntries(ps.map(p => [p.id, p]));
      const latest = {};
      ss.forEach(s => { const k = s.patientId + s.eye; if (!latest[k]) latest[k] = s; });
      const L = Object.values(latest);
      const due = L.filter(s => s.followupMonths != null && new Date(s.screenedAt).getTime() + s.followupMonths * 30.44 * 864e5 < Date.now());
      $("#kpiPatients").textContent = ps.length; $("#kpiScreenings").textContent = ss.length;
      $("#kpiUrgent").textContent = L.filter(s => s.referral === "URGENT").length; $("#kpiDue").textContent = due.length;
      const counts = [0, 0, 0, 0, 0]; L.forEach(s => s.drGrade != null && counts[s.drGrade]++);
      drawBars($("#distChart"), counts);
      const att = L.filter(s => s.referral === "URGENT" || s.referral === "RETAKE").concat(due.filter(s => s.referral !== "URGENT"));
      $("#attentionList").innerHTML = att.length ? att.map(s => `<li><span>${gradeChip(s.drGrade)} ${esc(byId[s.patientId]?.fullName || "?")} · ${s.eye}</span>
        <span class="tag ${due.includes(s) && s.referral !== "URGENT" && s.referral !== "RETAKE" ? "SOON" : s.referral}">${due.includes(s) && s.referral !== "URGENT" && s.referral !== "RETAKE" ? "OVERDUE" : s.referral}</span></li>`).join("")
        : `<li class="muted">Nothing urgent 🎉</li>`;
      $("#recentTable").innerHTML = `<tr><th>Date</th><th>Patient</th><th>Eye</th><th>Grade</th><th>Lesions (MA/H/EX)</th><th>Risk</th><th>Action</th></tr>` +
        (ss.slice(0, 8).map(s => `<tr class="click" data-pid="${s.patientId}"><td>${fmtDate(s.screenedAt)}</td><td>${esc(byId[s.patientId]?.fullName || "?")}</td><td>${s.eye}</td>
          <td>${gradeChip(s.drGrade)} ${esc(label(s.drGrade, s.drLabel))}</td><td>${s.microaneurysms}/${s.hemorrhages}/${s.exudates}</td><td>${s.riskScore ?? "-"}</td>
          <td><span class="tag ${s.referral}">${s.referral}</span></td></tr>`).join("") || `<tr><td colspan="7" class="muted">No screenings yet. Load demo data in Settings or start a new screening.</td></tr>`);
      $$("#recentTable tr.click").forEach(tr => tr.onclick = () => { location.hash = "#patients"; setTimeout(() => showPatient(tr.dataset.pid), 50); });
    } catch (e) { toast("Could not load data: " + e.message); }
  }

  // ------------------------------------------------------------ patients
  async function fillPatientSelect(selectId) {
    const ps = await Store.patients().catch(() => []);
    const cur = selectId ?? $("#patientSelect").value;
    $("#patientSelect").innerHTML = `<option value="">— select patient —</option>` + ps.map(p => `<option value="${p.id}">${esc(p.patientCode)} · ${esc(p.fullName)}</option>`).join("");
    if (cur) $("#patientSelect").value = cur;
  }
  async function renderPatients() {
    const q = $("#patientSearch").value.toLowerCase();
    const [ps, ss] = await Promise.all([Store.patients(), Store.screenings()]).catch(e => { toast(e.message); return [[], []]; });
    const latest = (pid, eye) => ss.find(s => String(s.patientId) === String(pid) && s.eye === eye);
    const rows = ps.filter(p => !q || p.fullName.toLowerCase().includes(q) || (p.patientCode || "").toLowerCase().includes(q));
    const yr = new Date().getFullYear();
    $("#patientTable").innerHTML = `<tr><th>ID</th><th>Name</th><th>Age</th><th>Diabetes</th><th>HbA1c</th><th>OD</th><th>OS</th><th></th></tr>` +
      (rows.map(p => `<tr class="click" data-id="${p.id}"><td>${esc(p.patientCode)}</td><td><b>${esc(p.fullName)}</b></td>
        <td>${p.dateOfBirth ? yr - +p.dateOfBirth.slice(0, 4) : "-"}</td><td>${p.diabetesSinceYear ? yr - p.diabetesSinceYear + " yrs" : "-"}</td>
        <td>${p.hba1c ?? "-"}</td><td>${latest(p.id, "OD") ? gradeChip(latest(p.id, "OD").drGrade) : "–"}</td><td>${latest(p.id, "OS") ? gradeChip(latest(p.id, "OS").drGrade) : "–"}</td>
        <td><button class="btn sm ghost" data-edit="${p.id}">Edit</button> <button class="btn sm ghost danger" data-del="${p.id}">✕</button></td></tr>`).join("")
        || `<tr><td colspan="8" class="muted">No patients found.</td></tr>`);
    $$("#patientTable tr.click").forEach(tr => tr.onclick = e => {
      if (e.target.dataset.edit) return openPatientModal(ps.find(p => String(p.id) === e.target.dataset.edit));
      if (e.target.dataset.del) return removePatient(e.target.dataset.del);
      showPatient(tr.dataset.id);
    });
  }
  async function removePatient(id) {
    if (!confirm("Delete this patient and all their screenings?")) return;
    await Store.deletePatient(isNaN(id) ? id : +id); $("#patientDetail").hidden = true; renderPatients(); toast("Patient deleted");
  }
  async function showPatient(id) {
    const p = await Store.patient(id); if (!p) return;
    const ss = await Store.screenings(p.id);
    const od = ss.find(s => s.eye === "OD"), os = ss.find(s => s.eye === "OS");
    const yr = new Date().getFullYear();
    const eyeBox = (s, name) => `<div><b>${name}</b><br>${s ? `${s.thumb ? `<img src="${s.overlayThumb || s.thumb}" alt="${name}">` : ""}
      <p>${gradeChip(s.drGrade)} ${esc(label(s.drGrade, s.drLabel))}<br><small class="muted">${fmtDate(s.screenedAt)} · risk ${s.riskScore ?? "-"}</small></p>` : `<p class="muted">Not screened</p>`}</div>`;
    const asym = od && os && od.drGrade != null && os.drGrade != null && Math.abs(od.drGrade - os.drGrade) >= 2;
    const box = $("#patientDetail"); box.hidden = false;
    box.innerHTML = `<div class="pd-head"><div><h3>${esc(p.fullName)} <span class="muted small">${esc(p.patientCode)}</span></h3></div>
        <div class="row"><button class="btn" id="pdEdit">Edit</button><button class="btn primary" id="pdScreen">Screen this patient</button></div></div>
      <div class="chips">
        <span class="chip">${esc(p.gender || "-")} · ${p.dateOfBirth ? yr - +p.dateOfBirth.slice(0, 4) + " yrs" : "age -"}</span>
        <span class="chip">${esc(p.diabetesType || "")} · ${p.diabetesSinceYear ? yr - p.diabetesSinceYear + " yrs diabetic" : "duration -"}</span>
        <span class="chip">HbA1c ${p.hba1c ?? "-"}%</span><span class="chip">BP ${p.systolicBp ?? "-"}</span>
        <span class="chip">${p.onInsulin ? "On insulin" : "No insulin"}</span><span class="chip">☎ ${esc(p.phone || "-")}</span></div>
      <h3>Bilateral comparison</h3>
      ${asym ? `<p class="warn small">⚠ Large difference between eyes (≥2 grades) - check image quality and consider clinical review.</p>` : ""}
      <div class="bilateral">${eyeBox(od, "Right eye (OD)")}${eyeBox(os, "Left eye (OS)")}</div>
      <h3>Progression over time</h3><canvas id="trendChart" height="200"></canvas>
      <h3>History</h3>
      <div class="table-wrap"><table class="table"><tr><th>Date</th><th>Eye</th><th>Grade</th><th>MA/H/EX</th><th>Quality</th><th>Risk</th><th>Action</th><th>Review</th></tr>
      ${ss.map(s => `<tr><td>${fmtDate(s.screenedAt)}</td><td>${s.eye}</td><td>${gradeChip(s.drGrade)} ${esc(label(s.drGrade, s.drLabel))}</td><td>${s.microaneurysms}/${s.hemorrhages}/${s.exudates}</td>
        <td>${s.qualityScore ?? "-"}</td><td>${s.riskScore ?? "-"}</td><td><span class="tag ${s.referral}">${s.referral}</span></td><td>${esc(s.reviewedBy || "")}${s.doctorNotes ? " 📝" : ""}</td></tr>`).join("") || `<tr><td colspan="8" class="muted">No screenings yet</td></tr>`}</table></div>`;
    $("#pdEdit").onclick = () => openPatientModal(p);
    $("#pdScreen").onclick = () => { location.hash = "#screen"; setTimeout(() => fillPatientSelect(String(p.id)), 60); };
    drawTrend($("#trendChart"), ss.slice().reverse());
    box.scrollIntoView({ behavior: "smooth" });
  }
  function drawTrend(canvas, ss) {
    const dpr = window.devicePixelRatio || 1, W = canvas.clientWidth || 500, H = 200;
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + "px";
    const c = canvas.getContext("2d"); c.scale(dpr, dpr);
    const muted = getComputedStyle(document.body).getPropertyValue("--muted"), line = getComputedStyle(document.body).getPropertyValue("--line");
    c.font = "11px Inter, sans-serif"; c.fillStyle = muted;
    for (let g = 0; g <= 4; g++) { const y = 20 + (4 - g) * 36; c.strokeStyle = line; c.beginPath(); c.moveTo(30, y); c.lineTo(W - 10, y); c.stroke(); c.fillText(g, 12, y + 4); }
    const pts = ss.filter(s => s.drGrade != null);
    if (!pts.length) { c.fillText("No gradable screenings yet", W / 2 - 70, H / 2); return; }
    const t0 = new Date(pts[0].screenedAt).getTime(), t1 = Math.max(t0 + 1, new Date(pts[pts.length - 1].screenedAt).getTime());
    const X = s => pts.length === 1 ? W / 2 : 40 + (W - 60) * (new Date(s.screenedAt).getTime() - t0) / (t1 - t0);
    [["OD", "#0b7a75"], ["OS", "#f59e0b"]].forEach(([eye, col], k) => {
      const e = pts.filter(s => s.eye === eye); if (!e.length) return;
      c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath();
      e.forEach((s, i) => { const x = X(s), y = 20 + (4 - s.drGrade) * 36; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
      e.forEach(s => { c.fillStyle = col; c.beginPath(); c.arc(X(s), 20 + (4 - s.drGrade) * 36, 4.5, 0, 7); c.fill(); });
      c.fillStyle = col; c.fillText("● " + eye, W - 90 + k * 40, 12);
    });
  }

  function openPatientModal(p) {
    const f = $("#patientForm"); f.reset(); state.editingId = p?.id ?? null;
    $("#pmTitle").textContent = p ? "Edit patient" : "Add patient";
    if (p) for (const el of f.elements) if (el.name && p[el.name] != null) el.type === "checkbox" ? el.checked = !!p[el.name] : el.value = p[el.name];
    $("#patientModal").showModal();
  }
  async function savePatientForm(e) {
    e.preventDefault();
    const f = $("#patientForm"), d = Object.fromEntries(new FormData(f));
    const p = { fullName: d.fullName.trim(), gender: d.gender, dateOfBirth: d.dateOfBirth || null, phone: d.phone,
      diabetesType: d.diabetesType, diabetesSinceYear: d.diabetesSinceYear ? +d.diabetesSinceYear : null,
      hba1c: d.hba1c ? +d.hba1c : null, systolicBp: d.systolicBp ? +d.systolicBp : null, onInsulin: f.onInsulin.checked };
    if (!p.fullName) return toast("Name is required");
    if (state.editingId) { const old = await Store.patient(state.editingId); Object.assign(p, { id: old.id, patientCode: old.patientCode, createdAt: old.createdAt }); }
    try {
      const saved = await Store.savePatient(p);
      $("#patientModal").close(); toast("Patient saved");
      await fillPatientSelect(String(saved.id)); renderPatients();
      if (state.editingId) showPatient(saved.id);
    } catch (err) { toast(err.message); }
  }

  // ------------------------------------------------------------ demo data
  async function loadDemo() {
    if (Store.server()) return toast("Demo loader works in Offline mode (server uses database/seed.sql)");
    toast("Generating demo data…");
    const yr = new Date().getFullYear();
    const people = [
      { fullName: "Ravi Kumar", gender: "M", dateOfBirth: "1968-04-12", phone: "9000000001", diabetesType: "TYPE2", diabetesSinceYear: yr - 17, hba1c: 8.9, systolicBp: 148, onInsulin: true, plan: [["moderate", "OD", 400], ["severe", "OS", 400], ["severe", "OD", 20]] },
      { fullName: "Anita Sharma", gender: "F", dateOfBirth: "1975-09-23", phone: "9000000002", diabetesType: "TYPE2", diabetesSinceYear: yr - 8, hba1c: 7.1, systolicBp: 132, onInsulin: false, plan: [["healthy", "OD", 500], ["mild", "OS", 500], ["mild", "OS", 30]] },
      { fullName: "Meena Iyer", gender: "F", dateOfBirth: "1990-06-05", phone: "9000000004", diabetesType: "TYPE1", diabetesSinceYear: yr - 20, hba1c: 7.8, systolicBp: 124, onInsulin: true, plan: [["mild", "OD", 120], ["healthy", "OS", 120]] },
      { fullName: "Farhan Ali", gender: "M", dateOfBirth: "1982-11-17", phone: "9000000005", diabetesType: "TYPE2", diabetesSinceYear: yr - 4, hba1c: 6.6, systolicBp: 128, onInsulin: false, plan: [["blurry", "OD", 5]] },
    ];
    for (const { plan, ...info } of people) {
      const p = await Store.savePatient(info);
      for (const [sample, eye, daysAgo] of plan) {
        const base = standardize(await loadImg(`assets/samples/sample_${sample}.jpg`)), N = base.width;
        const ai = RSAnalyzer.analyze(base.getContext("2d").getImageData(0, 0, N, N).data, N, N);
        const risk = ai.quality.ok ? Store.risk(ai.grade, ai.macular_edema_risk, p) : null;
        Store.saveLocalScreening({ patientId: p.id, eye, qualityScore: ai.quality.score, qualityOk: ai.quality.ok, drGrade: ai.grade, drLabel: ai.label,
          confidence: Math.round(ai.confidence * 1000) / 10, microaneurysms: ai.lesions.microaneurysms, hemorrhages: ai.lesions.hemorrhages, exudates: ai.lesions.exudates,
          macularEdemaRisk: ai.macular_edema_risk, riskScore: risk, referral: ai.referral, followupMonths: ai.followup_months, modelUsed: ai.model_used,
          screenedAt: new Date(Date.now() - daysAgo * 864e5).toISOString(), thumb: jpeg(base), overlayThumb: jpeg(overlayCanvas(base, ai._detail)) });
      }
    }
    toast("Demo data loaded"); location.hash = "#dashboard"; renderDashboard();
  }

  // ------------------------------------------------------------ settings
  function syncModeUI() {
    const s = Store.settings();
    $$("input[name=mode]").forEach(r => r.checked = r.value === s.mode);
    $("#apiUrl").value = s.api;
    $("#modePill").textContent = s.mode === "server" ? "● Server AI (Java + Python)" : "● Offline AI (in browser)";
    $("#modePill").classList.toggle("server", s.mode === "server");
    $("#privacyNote").textContent = s.mode === "server"
      ? "🌐 Server mode: the image is sent to your RetinaScan backend for analysis and stored in the database."
      : "🔒 Offline mode: the image is analysed inside your browser and never uploaded.";
  }

  // ------------------------------------------------------------ init
  function init() {
    // theme & language
    const theme = localStorage.getItem("rs_theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.dataset.theme = theme;
    $("#themeBtn").onclick = () => { const n = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = n; localStorage.setItem("rs_theme", n); route(); };
    $("#langSelect").value = LANG;
    $("#langSelect").onchange = e => { LANG = e.target.value; localStorage.setItem("rs_lang", LANG); applyI18n(); route(); if (state.current) renderResult(state.current); };
    applyI18n();
    $("#menuBtn").onclick = () => $("#sidebar").classList.toggle("open");

    // upload
    const dz = $("#dropZone");
    $("#fileInput").onchange = e => setFile(e.target.files[0]);
    ["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add("over"); }));
    ["dragleave", "drop"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove("over"); }));
    dz.addEventListener("drop", e => setFile(e.dataTransfer.files[0]));
    document.addEventListener("paste", e => { const f = [...(e.clipboardData?.files || [])][0]; if (f && location.hash === "#screen") setFile(f); });
    $("#samples").innerHTML = SAMPLES.map(s => `<button data-s="${s}" title="${s} (synthetic)"><img src="assets/samples/sample_${s}.jpg" alt="${s}"></button>`).join("");
    $$("#samples button").forEach(b => b.onclick = async () => {
      const blob = await (await fetch(`assets/samples/sample_${b.dataset.s}.jpg`)).blob();
      setFile(new File([blob], `sample_${b.dataset.s}.jpg`, { type: "image/jpeg" }));
    });
    $$("#eyeSeg button").forEach(b => b.onclick = () => { state.eye = b.dataset.eye; $$("#eyeSeg button").forEach(x => x.classList.toggle("on", x === b)); });
    $("#analyzeBtn").onclick = analyze;
    $$("#viewTabs button").forEach(b => b.onclick = () => setView(b.dataset.view));
    $("#cmpRange").oninput = updateCompare;
    $("#speakBtn").onclick = speak; $("#icsBtn").onclick = ics; $("#whatsBtn").onclick = share; $("#printBtn").onclick = printReport; $("#saveReview").onclick = saveReview;

    // patients
    $("#quickAddBtn").onclick = () => openPatientModal();
    $("#addPatientBtn").onclick = () => openPatientModal();
    $("#pmCancel").onclick = () => $("#patientModal").close();
    $("#patientForm").onsubmit = savePatientForm;
    $("#patientSearch").oninput = renderPatients;

    // settings
    $$("input[name=mode]").forEach(r => r.onchange = () => { Store.setMode(r.value); syncModeUI(); toast(`Switched to ${r.value} mode`); });
    $("#apiUrl").onchange = e => Store.setApi(e.target.value);
    $("#testApi").onclick = async () => {
      Store.setApi($("#apiUrl").value); $("#apiStatus").textContent = "Testing…";
      try { const s = await Store.ping(); $("#apiStatus").innerHTML = `✅ Backend OK · AI service ${s.aiServiceUp ? "✅ up" : "❌ down"}`; }
      catch (e) { $("#apiStatus").textContent = "❌ " + e.message; }
    };
    $("#demoBtn").onclick = loadDemo;
    $("#exportBtn").onclick = () => download(`retinascan-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(Store.exportAll(), null, 1), "application/json");
    $("#importInput").onchange = async e => { try { Store.importAll(JSON.parse(await e.target.files[0].text())); toast("Data imported"); } catch { toast("Invalid backup file"); } };
    $("#clearBtn").onclick = () => { if (confirm("Delete all offline patients and screenings?")) { Store.clear(); toast("Cleared"); renderDashboard(); } };

    syncModeUI();
    window.addEventListener("hashchange", route);
    window.addEventListener("resize", () => { if (location.hash === "#dashboard" || !location.hash) renderDashboard(); });
    route();
  }
  document.addEventListener("DOMContentLoaded", init);
})();
