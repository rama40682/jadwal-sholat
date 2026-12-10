"use strict";
const NAMES = ["Subuh", "Terbit", "Dhuha", "Dzuhur", "Ashar", "Maghrib", "Isya"];
const ICONS = ["subuh", "terbit", "dhuha", "dzuhur", "ashar", "maghrib", "isya"];
const SVGNS = "http://www.w3.org/2000/svg";
const SLUG = /^[a-z0-9-]{2,80}$/, HHMM = /^\d{1,2}[:.]\d{2}$/;
const MAIN = [1, 2, 3, 4, 5, 6, 7]; // indeks dalam [imsak, subuh, terbit, dhuha, dzuhur, ashar, maghrib, isya]
// Semua baris yang mungkin tampil, urut indeks data [imsak, subuh, terbit, dhuha, dzuhur, ashar, maghrib, isya]
const ALL_NAMES = ["Imsyak", "Subuh", "Terbit", "Dhuha", "Dzuhur", "Ashar", "Maghrib", "Isya"];
const ALL_ICONS = ["imsak", "subuh", "terbit", "dhuha", "dzuhur", "ashar", "maghrib", "isya"];
// Website: baris Imsyak selalu tampil (di widget HP hanya saat Ramadan).
const rowsFor = () => [0, 1, 2, 3, 4, 5, 6, 7];
const KAABA = [21.422487, 39.826206];
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, "0");
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("js_" + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem("js_" + k, JSON.stringify(v)); } catch {} }
};
const state = { kota: [], sel: null, days: null, src: 0, coords: store.get("coords"), heading: null };

// ---------- util waktu ----------
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMin = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const fmt = (m) => { m = ((m % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + "." + pad(m % 60); };

// ---------- perhitungan cadangan (parameter Kemenag) ----------
const rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;
const fixA = (a) => a - 360 * Math.floor(a / 360), fixH = (a) => a - 24 * Math.floor(a / 24);
function julian(y, m, d) { if (m <= 2) { y--; m += 12; } const a = Math.floor(y / 100), b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5; }
function sunPos(jd) { const D = jd - 2451545, g = fixA(357.529 + 0.98560028 * D), q = fixA(280.459 + 0.98564736 * D);
  const L = fixA(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g))), e = 23.439 - 0.00000036 * D;
  const ra = deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15;
  return [deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L)))), q / 15 - fixH(ra)]; }
function calc(date, lat, lng) {
  const tz = -date.getTimezoneOffset() / 60, jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / 360;
  const mid = (t) => fixH(12 - sunPos(jd + t)[1]);
  const angT = (a, t, ccw) => { const dc = sunPos(jd + t)[0];
    const c = Math.max(-1, Math.min(1, (-Math.sin(rad(a)) - Math.sin(rad(dc)) * Math.sin(rad(lat))) / (Math.cos(rad(dc)) * Math.cos(rad(lat)))));
    const T = deg(Math.acos(c)) / 15; return mid(t) + (ccw ? -T : T); };
  const asr = (t) => { const dc = sunPos(jd + t)[0]; return angT(-deg(Math.atan(1 / (1 + Math.tan(rad(Math.abs(lat - dc)))))), t, false); };
  let t = [5, 6, 12, 13, 18, 18, 7];
  for (let i = 0; i < 2; i++) { const p = t.map((x) => x / 24);
    t = [angT(20, p[0], true), angT(0.833, p[1], true), mid(p[2]), asr(p[3]), angT(0.833, p[4], false), angT(18, p[5], false), angT(-4.5, p[6], true)]; }
  const adj = tz - lng / 15, up = (h) => Math.ceil(fixH(h + adj) * 60 - 1e-9) + 2, hm = (m) => pad(Math.floor(m / 60)) + ":" + pad(m % 60);
  const subuh = up(t[0]);
  return [subuh - 10, subuh, Math.floor(fixH(t[1] + adj) * 60) - 2, up(t[6]), up(t[2]), up(t[3]), up(t[4]), up(t[5])].map(hm);
}

// ---------- pencocokan nama wilayah ----------
function norm(s, keepKind) {
  let u = " " + String(s || "").toUpperCase().replace(/\./g, " ").replace(/\s+/g, " ").trim() + " ";
  u = u.replace(" DAERAH KHUSUS IBUKOTA ", " ").replace(" DAERAH KHUSUS JAKARTA ", " JAKARTA ").replace(" DAERAH ISTIMEWA ", " ")
       .replace(" PROVINSI ", " ").replace(" DKI ", " ").replace(" D I ", " ").replace(" DI ", " ");
  u = u.replace(" KABUPATEN ADMINISTRASI ", " KAB ").replace(" KOTA ADMINISTRASI ", " KOTA ").replace(" KABUPATEN ", " KAB ");
  if (u.endsWith(" REGENCY ")) u = " KAB " + u.replace(" REGENCY ", " ");
  if (u.endsWith(" CITY ")) u = " KOTA " + u.replace(" CITY ", " ");
  if (!keepKind) u = u.replace(" KAB ", " ").replace(" KOTA ", " ");
  return u.replace(/\s+/g, " ").trim();
}
function findKab(list, name) {
  const want = norm(name, true), bare = norm(name, false);
  const wantKab = want.startsWith("KAB "), wantKota = want.startsWith("KOTA ");
  return list.find((k) => norm(k.kab, true) === want)
    || list.find((k) => { const ob = norm(k.kab, false), ok = norm(k.kab, true);
         const kind = (!wantKab && !wantKota) || (wantKab && ok.startsWith("KAB ")) || (wantKota && ok.startsWith("KOTA "));
         return kind && (bare === ob || bare.startsWith(ob + " ")); })
    || list.find((k) => norm(k.kab, false) === bare) || null;
}

// ---------- data ----------
async function getJSON(url) { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }

async function loadKota() {
  try { const j = await getJSON("data/kota.json");
    state.kota = (j.kota || []).filter((k) => k && SLUG.test(k.slug) && typeof k.prov === "string" && typeof k.kab === "string"); }
  catch { state.kota = []; }
  const provs = [...new Set(state.kota.map((k) => k.prov))];
  $("prov").innerHTML = "";
  for (const p of provs) $("prov").add(new Option(title(p), p));
  if (!provs.length) $("prov").add(new Option("Data wilayah belum tersedia", ""));
}
function fillKab(prov, slug) {
  $("kab").innerHTML = "";
  for (const k of state.kota.filter((x) => x.prov === prov)) $("kab").add(new Option(title(k.kab), k.slug));
  if (slug) $("kab").value = slug;
}
/** "Kecamatan" -> "Kec.", "Kabupaten" -> "Kab." */
const shortName = (s) => String(s).replace(/\bkecamatan\b\.?\s*/gi, "Kec. ").replace(/\bkabupaten\b\.?\s*/gi, "Kab. ").trim();
function title(s) { return String(s).toLowerCase().replace(/(^|[\s(-])\S/g, (m) => m.toUpperCase()).replace(/^Kab\. /, "Kab. "); }

async function loadSchedule(sel) {
  state.sel = sel; store.set("sel", sel);
  $("place").textContent = shortName(sel.place || title(sel.kab));
  $("status").textContent = "Memuat jadwal…";
  state.days = null; state.src = 0; state.updated = null;
  if (sel.slug) {
    try {
      if (!SLUG.test(sel.slug)) throw new Error("nama wilayah tidak valid");
      const j = await getJSON(`data/jadwal/${sel.slug}.json`);
      state.days = cleanDays(j.days); state.src = /myquran/i.test(String(j.source || "")) ? 2 : 1; state.updated = j.updated;
    }
    catch (e) { state.err = "data website: " + e.message; }
  }
  if (!state.days) {
    try { // cadangan: api.myquran.com (salinan data Kemenag)
      const q = norm(sel.kab, false).toLowerCase();
      const s = await getJSON(`https://api.myquran.com/v2/sholat/kota/cari/${encodeURIComponent(q)}`);
      const hit = findKab((s.data || []).map((c) => ({ kab: c.lokasi, id: c.id })), sel.kab) || (s.data || []).map((c) => ({ id: c.id }))[0];
      if (!hit) throw new Error("kota tidak ditemukan");
      const now = new Date(), days = {};
      for (const add of [0, 1]) {
        const d = new Date(now.getFullYear(), now.getMonth() + add, 1);
        try { const j = await getJSON(`https://api.myquran.com/v2/sholat/jadwal/${hit.id}/${d.getFullYear()}/${pad(d.getMonth() + 1)}`);
          for (const r of [].concat(j.data.jadwal)) days[r.date] = ["imsak", "subuh", "terbit", "dhuha", "dzuhur", "ashar", "maghrib", "isya"].map((x) => r[x]); } catch {}
      }
      state.days = cleanDays(days); state.src = 2;
    } catch (e) { state.err = (state.err ? state.err + "; " : "") + "myquran: " + e.message; }
  }
  $("status").textContent = state.days || state.coords ? "" : "Jadwal resmi belum bisa dimuat. Ketuk \"Gunakan lokasi saya\" untuk memakai perhitungan.";
  render(); renderMonth();
}

/** Terima hanya tanggal YYYY-MM-DD dan 8 waktu berbentuk JJ:MM. */
function cleanDays(raw) {
  const out = {};
  for (const [d, t] of Object.entries(raw || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !Array.isArray(t) || t.length !== 8) continue;
    if (t.every((x) => typeof x === "string" && HHMM.test(x))) out[d] = t.map((x) => x.replace(".", ":"));
  }
  if (!Object.keys(out).length) throw new Error("jadwal kosong atau tidak valid");
  return out;
}

function dayTimes(d) {
  const k = ymd(d);
  if (state.days && state.days[k]) return { t: state.days[k], src: state.src };
  if (state.coords) return { t: calc(d, state.coords.lat, state.coords.lng), src: 0 };
  return null;
}

// ---------- tampilan ----------
function buildRows() {
  $("rows").innerHTML = "";
  ALL_NAMES.forEach((n, i) => {
    const r = document.createElement("div"); r.className = "row"; r.id = "r" + i;
    const svg = document.createElementNS(SVGNS, "svg"); svg.setAttribute("class", "ic");
    const use = document.createElementNS(SVGNS, "use"); use.setAttribute("href", "#ic-" + ALL_ICONS[i]); svg.append(use);
    const a = document.createElement("span"); a.className = "n"; a.textContent = n;
    const b = document.createElement("b"); b.id = "t" + i; b.textContent = "--.--";
    r.append(svg, a, b); $("rows").append(r);
  });
}
// ---------- tanggal Hijriah ----------
const HIJRI_MONTHS = ["Muharram", "Safar", "Rabiul Awal", "Rabiul Akhir", "Jumadil Awal", "Jumadil Akhir", "Rajab", "Sya'ban", "Ramadan", "Syawal", "Dzulqa'dah", "Dzulhijjah"];
const hijriOffset = () => { const o = Number(store.get("hijriOffset")); return o === -1 || o === 1 ? o : 0; };
/** "Isya 43 detik lagi" di menit terakhir, "Isya 12 menit lagi", "Isya 1 j 54 m lagi". */
function countdownText(name, ms) {
  ms = Math.max(0, ms);
  if (ms < 60000) return `${name} ${Math.ceil(ms / 1000)} detik lagi`;
  const mins = Math.ceil(ms / 60000);
  return `${name} ${mins >= 60 ? Math.floor(mins / 60) + " j " + (mins % 60) + " m lagi" : mins + " menit lagi"}`;
}

/** Umm al-Qura + koreksi; berganti saat Maghrib (maghrib dalam menit, null = tanpa geser). */
function hijri(now, maghrib, offset) {
  try {
    const d = new Date(now); d.setHours(12, 0, 0, 0);
    if (maghrib != null && now.getHours() * 60 + now.getMinutes() >= maghrib) d.setDate(d.getDate() + 1);
    d.setDate(d.getDate() + offset);
    const p = {}; for (const x of new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { day: "numeric", month: "numeric", year: "numeric" }).formatToParts(d)) p[x.type] = x.value;
    const m = Number(p.month), y = parseInt(p.year, 10);
    return m >= 1 && m <= 12 ? `${Number(p.day)} ${HIJRI_MONTHS[m - 1]} ${y} H` : "";
  } catch { return ""; }
}
function renderHijri(now, today) {
  const mg = today ? toMin(today.t[6]) : null;
  $("hijri").textContent = hijri(now, mg, hijriOffset());
  const box = $("hijriAdj"); if (box.hidden) return;
  box.innerHTML = "";
  [["Mundur 1 hari", -1], ["Tanpa koreksi", 0], ["Maju 1 hari", 1]].forEach(([label, o]) => {
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(o === hijriOffset()));
    const s = document.createElement("small"); s.textContent = label;
    b.append(s, document.createTextNode(hijri(now, mg, o)));
    b.addEventListener("click", () => { store.set("hijriOffset", o); render(); });
    box.append(b);
  });
}

function render() {
  const now = new Date();
  $("date").textContent = now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const today = dayTimes(now);
  renderHijri(now, today);
  if (!today) return;
  const idx = rowsFor(now);
  const main = idx.map((i) => toMin(today.t[i]));
  const nowM = now.getHours() * 60 + now.getMinutes();
  let cur = -1; main.forEach((m, i) => { if (m <= nowM) cur = i; });
  let curTime; const before = cur < 0; // sebelum waktu pertama hari ini: masih Isya kemarin
  if (cur < 0) { const y = new Date(now); y.setDate(y.getDate() - 1); const yt = dayTimes(y); cur = idx.length - 1; curTime = yt ? toMin(yt.t[7]) : main[cur]; }
  else curTime = main[cur];
  let next = before ? 0 : cur + 1, nextAt, nextName;
  if (next < idx.length) { nextAt = new Date(now); nextAt.setHours(0, main[next], 0, 0); nextName = ALL_NAMES[idx[next]]; }
  else { const t = new Date(now); t.setDate(t.getDate() + 1); const tt = dayTimes(t) || today; const ti = rowsFor(t)[0]; nextAt = new Date(t); nextAt.setHours(0, toMin(tt.t[ti]), 0, 0); nextName = ALL_NAMES[ti]; }
  $("curName").textContent = ALL_NAMES[idx[cur]];
  $("curTime").textContent = fmt(curTime);
  ALL_NAMES.forEach((_, a) => { const k = idx.indexOf(a); $("r" + a).hidden = k < 0; if (k >= 0) $("t" + a).textContent = fmt(main[k]); $("r" + a).classList.toggle("on", k === cur); });
  state.nextAt = nextAt; state.nextName = nextName;
  $("next").textContent = countdownText(nextName, nextAt - now);
  $("imsak").textContent = fmt(toMin(today.t[0]));
  $("dhuha").textContent = fmt(toMin(today.t[3]));
  const city = state.sel ? title(state.sel.kab) : "";
  const upd = state.updated ? " · diperbarui " + new Date(state.updated).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  $("source").textContent = today.src === 1 ? `Sumber: Bimas Islam Kemenag RI untuk ${city}${upd}`
    : today.src === 2 ? `Sumber: jadwal Kemenag RI via api.myquran.com untuk ${city}${upd}`
    : "Sumber: perhitungan di perangkat dengan parameter Kemenag (Subuh 20°, Isya 18°, ihtiyat 2 menit). Jadwal resmi belum termuat.";
  $("bimasHint").textContent = state.sel ? `Di sana pilih ${state.sel.prov.toUpperCase()} → ${state.sel.kab.toUpperCase()}, lalu bulan ini.` : "Pilih provinsi dan kabupaten/kota Anda di sana.";
}
function renderMonth() {
  const now = new Date(), tb = $("month"); tb.innerHTML = "";
  $("monthTitle").textContent = "Jadwal " + now.toLocaleDateString("id-ID", { month: "long", year: "numeric" }) + (state.sel ? " · " + title(state.sel.kab) : "");
  const head = tb.insertRow(); ["Tgl", "Imsak", ...NAMES].forEach((h) => { const th = document.createElement("th"); th.textContent = h; head.append(th); });
  const n = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  for (let d = 1; d <= n; d++) {
    const dt = new Date(now.getFullYear(), now.getMonth(), d), x = dayTimes(dt); if (!x) continue;
    const tr = tb.insertRow(); if (d === now.getDate()) tr.className = "today";
    [String(d), x.t[0], ...MAIN.map((i) => x.t[i])].forEach((v, i) => tr.insertCell().textContent = i ? fmt(toMin(v)) : v);
  }
}

// ---------- lokasi ----------
async function useGPS() {
  if (!navigator.geolocation) { $("status").textContent = "Browser ini tidak mendukung lokasi."; return; }
  $("status").textContent = "Mencari lokasi…";
  navigator.geolocation.getCurrentPosition(async (p) => {
    state.coords = { lat: p.coords.latitude, lng: p.coords.longitude }; store.set("coords", state.coords);
    updateQibla();
    try {
      const r = await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=id&lat=${state.coords.lat}&lon=${state.coords.lng}`);
      const a = r.address || {};
      const provName = a.state || a.province || "";
      const inProv = state.kota.filter((k) => norm(k.prov, false) === norm(provName, false));
      const pool = inProv.length ? inProv : state.kota;
      let hit = null;
      for (const c of [a.city, a.county, a.regency, a.municipality, a.town, a.city_district]) { if (c && (hit = findKab(pool, c))) break; }
      if (!hit && inProv.length === 1) hit = inProv[0];
      if (!hit) throw new Error("kab/kota tidak dikenali");
      $("prov").value = hit.prov; fillKab(hit.prov, hit.slug);
      await loadSchedule({ ...hit, place: a.suburb || a.village || a.town || a.city_district || null });
    } catch (e) {
      $("status").textContent = "Lokasi didapat, tetapi kab/kota tidak terdeteksi (" + e.message + "). Pilih manual di atas.";
      render(); renderMonth();
    }
  }, (e) => { $("status").textContent = "Lokasi tidak didapat: " + e.message + ". Pilih kab/kota secara manual."; },
  { enableHighAccuracy: true, timeout: 20000, maximumAge: 600000 });
}

// ---------- kiblat ----------
function qiblaDeg(lat, lng) {
  const [kl, kg] = KAABA.map(rad), la = rad(lat), dL = kg - rad(lng);
  return (deg(Math.atan2(Math.sin(dL), Math.cos(la) * Math.tan(kl) - Math.sin(la) * Math.cos(dL))) + 360) % 360;
}
function distKm(lat, lng) { const la1 = rad(lat), la2 = rad(KAABA[0]), dla = la2 - la1, dlo = rad(KAABA[1] - lng);
  const a = Math.sin(dla / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dlo / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(a)); }
function updateQibla() {
  if (!state.coords) { drawCompass(null); return; }
  const q = qiblaDeg(state.coords.lat, state.coords.lng);
  $("qdeg").textContent = q.toFixed(1).replace(".", ",") + "°";
  $("qinfo").textContent = `dari utara sejati, searah jarum jam · ${Math.round(distKm(state.coords.lat, state.coords.lng)).toLocaleString("id-ID")} km ke Ka'bah`;
  drawCompass(q);
}
function drawCompass(q) {
  const c = $("compass"), x = c.getContext("2d"), W = c.width, cx = W / 2, r = W / 2 - 26, h = state.heading || 0;
  const ok = q != null && state.heading != null && Math.abs(((q - h + 540) % 360) - 180) <= 3;
  x.clearRect(0, 0, W, W);
  const css = getComputedStyle(document.documentElement);
  x.fillStyle = ok ? css.getPropertyValue("--ok") : "#d9b55c";
  x.beginPath(); x.moveTo(cx, 4); x.lineTo(cx - 12, 22); x.lineTo(cx + 12, 22); x.fill();
  x.save(); x.translate(cx, cx); x.rotate(rad(-h));
  x.fillStyle = "#14213d"; x.strokeStyle = "#2f4470"; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.stroke();
  for (let a = 0; a < 360; a += 10) { const big = a % 90 === 0; x.save(); x.rotate(rad(a)); x.strokeStyle = big ? "#aeb9cd" : "#3d5280"; x.lineWidth = big ? 3 : 1.5;
    x.beginPath(); x.moveTo(0, -r); x.lineTo(0, -r + (big ? 16 : 8)); x.stroke(); x.restore(); }
  x.font = "600 22px Lexend, system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  ["U", "T", "S", "B"].forEach((l, i) => { x.save(); x.rotate(rad(i * 90)); x.fillStyle = i ? "#ffffff" : "#f08a8a"; x.fillText(l, 0, -r + 34); x.restore(); });
  if (q != null) { x.save(); x.rotate(rad(q)); x.strokeStyle = ok ? "#4cc38a" : "#d9b55c"; x.lineWidth = 6; x.lineCap = "round";
    x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -r + 62); x.stroke();
    x.fillStyle = "#0b0f18"; x.fillRect(-15, -r + 30, 30, 30); x.fillStyle = "#d9b55c"; x.fillRect(-15, -r + 38, 30, 5); x.restore(); }
  x.restore(); x.fillStyle = "#fff"; x.beginPath(); x.arc(cx, cx, 6, 0, 7); x.fill();
  if (q != null && state.heading != null) {
    const d = ((q - h + 540) % 360) - 180;
    $("qstatus").textContent = ok ? "✓ Sudah menghadap kiblat" : `Putar ${d > 0 ? "ke kanan" : "ke kiri"} ${Math.round(Math.abs(d))}°`;
    $("qstatus").classList.toggle("ok", ok);
  }
}
async function startCompass() {
  try { if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      if (await DeviceOrientationEvent.requestPermission() !== "granted") throw new Error("izin sensor ditolak"); } }
  catch (e) { $("qstatus").textContent = "Kompas tidak aktif: " + e.message; return; }
  let got = false;
  const on = (e) => {
    let hd = null;
    if (typeof e.webkitCompassHeading === "number") hd = e.webkitCompassHeading;
    else if (e.absolute && e.alpha != null) hd = 360 - e.alpha;
    if (hd == null) return;
    got = true;
    const sm = state.heading == null ? hd : state.heading + ((((hd - state.heading) + 540) % 360) - 180) * 0.2;
    state.heading = (sm + 360) % 360; drawCompass(state.coords ? qiblaDeg(state.coords.lat, state.coords.lng) : null);
  };
  window.addEventListener("deviceorientationabsolute", on); window.addEventListener("deviceorientation", on);
  $("qstatus").textContent = "Letakkan HP mendatar dan putar badan sampai simbol Ka'bah di bawah segitiga.";
  setTimeout(() => { if (!got) $("qstatus").textContent = "Sensor kompas tidak terbaca di perangkat/browser ini. Pakai angka derajat di atas atau aplikasi Android."; }, 3000);
}

// ---------- info rilis APK (sidik jari & checksum) ----------
async function loadRelease() {
  try {
    const r = await getJSON("apk/rilis.json");
    const hex = /^[0-9A-Fa-f:]{64,95}$/;
    if (typeof r.versi === "string" && /^[0-9.]{1,10}$/.test(r.versi)) $("apkVer").textContent = "v" + r.versi;
    if (hex.test(r.sertifikat_sha256 || "")) $("certFp").textContent = r.sertifikat_sha256;
    if (hex.test(r.apk_sha256 || "")) $("apkSha").textContent = r.apk_sha256;
  } catch {}
}

// ---------- mulai ----------
async function init() {
  buildRows(); drawCompass(null); loadRelease();
  await loadKota();
  const qs = new URLSearchParams(location.search);
  const qlat = parseFloat(qs.get("lat")), qlng = parseFloat(qs.get("lng"));
  if (isFinite(qlat) && isFinite(qlng) && Math.abs(qlat) <= 90 && Math.abs(qlng) <= 180) { state.coords = { lat: qlat, lng: qlng }; store.set("coords", state.coords); }
  updateQibla();
  let sel = null;
  const qk = qs.get("kota");
  if (qk && SLUG.test(qk)) sel = state.kota.find((k) => k.slug === qk) || null;
  const tempat = (qs.get("tempat") || "").slice(0, 60);
  if (sel && tempat) sel = { ...sel, place: tempat };
  if (!sel) { const st = store.get("sel"); if (st && SLUG.test(st.slug || "")) sel = state.kota.find((k) => k.slug === st.slug) ? { ...state.kota.find((k) => k.slug === st.slug), place: typeof st.place === "string" ? st.place.slice(0, 60) : null } : null; }
  if (!sel) sel = state.kota.find((k) => k.slug === "kota-jakarta") || state.kota[0] || null;
  if (sel) { $("prov").value = sel.prov; fillKab(sel.prov, sel.slug); await loadSchedule(sel); }
  else { render(); $("status").textContent = "Data wilayah belum tersedia. Ketuk \"Gunakan lokasi saya\"."; }
  $("prov").addEventListener("change", () => { fillKab($("prov").value); const k = state.kota.find((x) => x.slug === $("kab").value); if (k) loadSchedule(k); });
  $("kab").addEventListener("change", () => { const k = state.kota.find((x) => x.slug === $("kab").value); if (k) loadSchedule(k); });
  $("gps").addEventListener("click", useGPS);
  $("hijriFix").addEventListener("click", () => { const b = $("hijriAdj"); b.hidden = !b.hidden; $("hijriFix").setAttribute("aria-expanded", String(!b.hidden)); render(); });
  $("compassBtn").addEventListener("click", startCompass);
  // tiap detik: hitung mundur (berdetik di menit terakhir); tampilan lengkap tiap 20 detik
  let tick = 0;
  setInterval(() => {
    if (tick++ % 20 === 0 || (state.nextAt && Date.now() >= state.nextAt)) render();
    else if (state.nextAt) $("next").textContent = countdownText(state.nextName, state.nextAt - Date.now());
  }, 1000);
}
init();
