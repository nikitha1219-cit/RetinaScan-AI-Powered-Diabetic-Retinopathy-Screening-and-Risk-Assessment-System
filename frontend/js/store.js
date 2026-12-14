/* Data layer: same interface for Offline (localStorage) and Server (Java REST API) modes. */
const Store = (() => {
  const LS = { p: "rs_patients", s: "rs_screenings" };
  const read = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const write = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); }
    catch (e) { throw new Error("Browser storage is full - export and clear old data"); }
  };
  const settings = () => ({ mode: localStorage.getItem("rs_mode") || "offline", api: localStorage.getItem("rs_api") || "http://localhost:8080" });
  const server = () => settings().mode === "server";
  const api = async (path, opts = {}) => {
    const r = await fetch(settings().api + path, opts);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
    return r.status === 204 ? null : r.json();
  };
  const json = (method, body) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  // ---- clinical risk score (mirrors backend RiskCalculator.java) ----
  function risk(grade, dme, p) {
    let s = [5, 22, 40, 58, 68][grade ?? 0];
    if (dme) s += 8;
    const now = new Date().getFullYear();
    if (p?.diabetesSinceYear) s += Math.min(10, (now - p.diabetesSinceYear) * 0.5);
    if (p?.hba1c > 7) s += Math.min(8, (p.hba1c - 7) * 3);
    if (p?.systolicBp > 130) s += Math.min(4, (p.systolicBp - 130) / 10);
    if (p?.onInsulin) s += 2;
    return Math.round(Math.min(100, s) * 10) / 10;
  }
  const riskCategory = s => s == null ? null : s >= 70 ? "HIGH" : s >= 40 ? "MODERATE" : "LOW";

  return {
    settings, server, risk, riskCategory,
    setMode(m) { localStorage.setItem("rs_mode", m); },
    setApi(u) { localStorage.setItem("rs_api", u.replace(/\/$/, "")); },
    async ping() { return api("/api/stats"); },

    async patients() { return server() ? api("/api/patients") : read(LS.p); },
    async patient(id) { return (await this.patients()).find(p => String(p.id) === String(id)); },
    async savePatient(p) {
      if (server()) return p.id ? api(`/api/patients/${p.id}`, json("PUT", p)) : api("/api/patients", json("POST", p));
      const all = read(LS.p);
      if (p.id) { const i = all.findIndex(x => x.id === p.id); all[i] = { ...all[i], ...p }; }
      else {
        p.id = Date.now();
        p.patientCode = "PT-" + String(all.length + 1).padStart(4, "0");
        p.createdAt = new Date().toISOString();
        all.push(p);
      }
      write(LS.p, all); return p;
    },
    async deletePatient(id) {
      if (server()) return api(`/api/patients/${id}`, { method: "DELETE" });
      write(LS.p, read(LS.p).filter(p => p.id !== id));
      write(LS.s, read(LS.s).filter(s => s.patientId !== id));
    },
    async screenings(patientId) {
      if (server()) {
        if (patientId) return api(`/api/patients/${patientId}/screenings`);
        const ps = await this.patients();
        const all = (await Promise.all(ps.map(p => api(`/api/patients/${p.id}/screenings`)))).flat();
        return all.sort((a, b) => new Date(b.screenedAt) - new Date(a.screenedAt));
      }
      const all = read(LS.s).sort((a, b) => new Date(b.screenedAt) - new Date(a.screenedAt));
      return patientId ? all.filter(s => String(s.patientId) === String(patientId)) : all;
    },
    /** Offline: saves a result produced by the browser analyzer. */
    saveLocalScreening(s) { const all = read(LS.s); s.id = Date.now(); all.push(s); write(LS.s, all); return s; },
    async uploadScreening(patientId, eye, file) {
      const fd = new FormData();
      fd.append("patientId", patientId); fd.append("eye", eye); fd.append("image", file);
      return api("/api/screenings", { method: "POST", body: fd });
    },
    async review(id, body) {
      if (server()) return api(`/api/screenings/${id}/review`, json("PATCH", body));
      const all = read(LS.s), s = all.find(x => x.id === id);
      if (s) Object.assign(s, body); write(LS.s, all); return s;
    },
    exportAll() { return { patients: read(LS.p), screenings: read(LS.s), exportedAt: new Date().toISOString() }; },
    importAll(d) { write(LS.p, d.patients || []); write(LS.s, d.screenings || []); },
    clear() { localStorage.removeItem(LS.p); localStorage.removeItem(LS.s); },
  };
})();
