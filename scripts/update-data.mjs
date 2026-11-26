// Mengunduh jadwal sholat resmi dari situs Bimas Islam Kemenag RI untuk semua kab/kota
// (bulan ini + bulan depan) dan menyimpannya sebagai JSON di folder data/.
// Alur sama dengan github.com/muava12/api-jadwal-shalat-kemenag.
// Jalankan: node scripts/update-data.mjs   (Node 18+, tanpa dependensi)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const BASE = process.env.KEMENAG_BASE || 'https://bimasislam.kemenag.go.id/';
// Cadangan: api.myquran.com v2 menyalin jadwal Bimas Islam Kemenag per kab/kota.
const MQ = process.env.MYQURAN_BASE || 'https://api.myquran.com/v2/sholat/';
const OUT = path.resolve(process.argv[2] || 'data');
const DELAY = Number(process.env.DELAY_MS || 250);
const ONLY = process.env.ONLY ? process.env.ONLY.toUpperCase() : null; // uji: batasi satu provinsi
const KEYS = ['imsak', 'subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya'];
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const jar = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(method, url, form) {
  const headers = { 'User-Agent': UA, 'Accept-Language': 'id-ID,id;q=0.9', Accept: form ? 'application/json, text/javascript, */*; q=0.01' : 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8' };
  if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  let body;
  if (form) {
    body = new URLSearchParams(form).toString();
    Object.assign(headers, {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      Referer: BASE + 'jadwalshalat',
      Origin: new URL(BASE).origin,
    });
  }
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(30000) });
      const sc = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
      for (const c of sc) { const [kv] = c.split(';'); const i = kv.indexOf('='); if (i > 0) jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim()); }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      if (attempt >= 3) throw e;
      await sleep(1500 * attempt);
    }
  }
}

const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
// Nama wilayah hanya boleh huruf, angka, spasi, dan . , ' ( ) - (maks. 80 karakter).
const cleanName = (s) => s.replace(/[^A-Za-z0-9 .,'()-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
function options(html) {
  const out = [];
  for (const m of html.matchAll(/<option[^>]*?value=["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi))
    out.push({ value: unescape(m[1]), text: cleanName(unescape(m[2].replace(/<[^>]+>/g, ''))) });
  return out.filter((o) => o.value && o.text);
}

export function slug(s) {
  return s.toLowerCase().replace(/\bkab\.?\s*/g, 'kab ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const pad = (n) => String(n).padStart(2, '0');
function hm(s) { const m = String(s || '').trim().replace('.', ':').match(/^(\d{1,2}):(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? `${pad(m[1])}:${m[2]}` : null; }
function dateOf(key, tanggal, y, mo) {
  let m = String(key).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = String(tanggal || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  if (/^\d{1,2}$/.test(String(key))) return `${y}-${pad(mo)}-${pad(key)}`;
  return null;
}
export function parseMonth(body, y, mo) {
  const o = JSON.parse(body);
  if (Number(o.status) !== 1) throw new Error('status ' + o.status + ' ' + (o.message || ''));
  const rows = Array.isArray(o.data) ? o.data.map((r, i) => [String(i + 1), r]) : Object.entries(o.data || {});
  const days = {};
  for (const [k, r] of rows) {
    if (!r || typeof r !== 'object') continue;
    const d = dateOf(k, r.tanggal, y, mo);
    const t = KEYS.map((x) => hm(r[x]));
    if (d && t.every(Boolean)) days[d] = t;
  }
  if (!Object.keys(days).length) throw new Error('jadwal kosong');
  return days;
}

function wibNow() { return new Date(Date.now() + 7 * 3600e3); }

function monthsAndKeep() {
  const now = wibNow();
  const months = [[now.getUTCFullYear(), now.getUTCMonth() + 1]];
  const nx = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  months.push([nx.getUTCFullYear(), nx.getUTCMonth() + 1]);
  const keepFrom = new Date(now.getTime() - 3 * 86400e3).toISOString().slice(0, 10);
  return { months, keepFrom };
}

async function loadOld(file, keepFrom) {
  let old = { days: {} };
  if (existsSync(file)) { try { old = JSON.parse(await readFile(file, 'utf8')); } catch {} }
  const days = {};
  for (const [d, t] of Object.entries(old.days || {})) if (d >= keepFrom) days[d] = t;
  return days;
}

async function fromKemenag() {
  const { months, keepFrom } = monthsAndKeep();
  const html = await request('GET', BASE + 'jadwalshalat');
  const sel = html.match(/<select[^>]*id=["']search_prov["'][^>]*>([\s\S]*?)<\/select>/i);
  if (!sel) {
    const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '-';
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
    console.log(`Diagnosa Kemenag: panjang halaman ${html.length} karakter, judul "${title.trim().slice(0, 100)}"`);
    console.log(`Cuplikan: ${text}`);
    throw new Error('daftar provinsi tidak ditemukan di situs Kemenag');
  }
  let provs = options(sel[1]).filter((p) => p.text.toUpperCase() !== 'PUSAT');
  if (ONLY) provs = provs.filter((p) => p.text.toUpperCase().includes(ONLY));
  console.log(`${provs.length} provinsi`);

  await mkdir(path.join(OUT, 'jadwal'), { recursive: true });
  const kota = [];
  const used = new Set();
  let ok = 0, fail = 0;
  for (const p of provs) {
    let kabs = [];
    try { kabs = options(await request('POST', BASE + 'ajax/getKabkoshalat', { x: p.value })); }
    catch (e) { console.warn(`! ${p.text}: ${e.message}`); fail++; continue; }
    await sleep(DELAY);
    for (const k of kabs) {
      let s = slug(k.text).slice(0, 70);
      if (used.has(s)) s = s + '-' + slug(p.text);
      used.add(s);
      kota.push({ prov: p.text, kab: k.text, slug: s });
      const file = path.join(OUT, 'jadwal', s + '.json');
      const days = await loadOld(file, keepFrom);
      let got = 0;
      for (const [y, mo] of months) {
        try {
          Object.assign(days, parseMonth(await request('POST', BASE + 'ajax/getShalatbln', { x: p.value, y: k.value, bln: mo, thn: y }), y, mo));
          got++;
        } catch (e) { console.warn(`! ${k.text} ${y}-${mo}: ${e.message}`); }
        await sleep(DELAY);
      }
      if (got) {
        const sorted = Object.fromEntries(Object.entries(days).sort(([a], [b]) => a.localeCompare(b)));
        await writeFile(file, JSON.stringify({ prov: p.text, kab: k.text, slug: s, source: 'bimasislam.kemenag.go.id',
          updated: new Date().toISOString(), keys: KEYS, days: sorted }) + '\n');
        ok++;
      } else fail++;
    }
    console.log(`✓ ${p.text}: ${kabs.length} kab/kota`);
  }
  if (!kota.length || ok === 0) throw new Error('tidak ada kab/kota yang terbaca dari Kemenag');
  await writeFile(path.join(OUT, 'kota.json'), JSON.stringify({ updated: new Date().toISOString(), source: 'bimasislam.kemenag.go.id', kota }, null, 0) + '\n');
  console.log(`Selesai (Kemenag langsung): ${ok} kab/kota diperbarui, ${fail} gagal.`);
}

// Format api.myquran.com v2: data.jadwal = [{date:'2026-11-01', imsak:'04:01', ...}], data.lokasi, data.daerah
export function parseMyQuran(body) {
  const o = JSON.parse(body);
  if (o.status !== true && o.status !== 1 && o.status !== 'true') throw new Error('status ' + o.status);
  const d = o.data || {};
  const list = Array.isArray(d.jadwal) ? d.jadwal : d.jadwal ? [d.jadwal] : [];
  const days = {};
  for (const r of list) {
    const m = String(r.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const t = KEYS.map((x) => hm(r[x]));
    if (m && t.every(Boolean)) days[m[0]] = t;
  }
  if (!Object.keys(days).length) throw new Error('jadwal kosong');
  return { days, prov: cleanName(String(d.daerah || '')), kab: cleanName(String(d.lokasi || '')) };
}

async function fromMyQuran() {
  const { months, keepFrom } = monthsAndKeep();
  const all = JSON.parse(await request('GET', MQ + 'kota/semua'));
  let cities = (Array.isArray(all.data) ? all.data : []).map((c) => ({ id: String(c.id || ''), lokasi: cleanName(String(c.lokasi || '')) }))
    .filter((c) => /^[0-9a-f]{1,40}$/i.test(c.id) && c.lokasi);
  if (!cities.length) throw new Error('daftar kota myquran kosong');
  console.log(`${cities.length} kab/kota (myquran)`);
  await mkdir(path.join(OUT, 'jadwal'), { recursive: true });
  const kota = [], used = new Set();
  let ok = 0, fail = 0;
  for (const c of cities) {
    let prov = '', kab = c.lokasi, got = 0, fresh = {};
    for (const [y, mo] of months) {
      try {
        const r = parseMyQuran(await request('GET', `${MQ}jadwal/${c.id}/${y}/${pad(mo)}`));
        Object.assign(fresh, r.days); prov = prov || r.prov; kab = r.kab || kab; got++;
      } catch (e) { console.warn(`! ${c.lokasi} ${y}-${mo}: ${e.message}`); }
      await sleep(DELAY);
    }
    if (ONLY && !prov.toUpperCase().includes(ONLY)) continue;
    if (!got) { fail++; continue; }
    let s = slug(kab).slice(0, 70);
    if (used.has(s)) s = s + '-' + slug(prov || c.id);
    used.add(s);
    kota.push({ prov, kab, slug: s });
    const file = path.join(OUT, 'jadwal', s + '.json');
    const days = Object.assign(await loadOld(file, keepFrom), fresh);
    const sorted = Object.fromEntries(Object.entries(days).sort(([a], [b]) => a.localeCompare(b)));
    await writeFile(file, JSON.stringify({ prov, kab, slug: s, source: 'api.myquran.com (salinan jadwal Bimas Islam Kemenag RI)',
      updated: new Date().toISOString(), keys: KEYS, days: sorted }) + '\n');
    ok++;
    if (ok % 50 === 0) console.log(`  ${ok} kab/kota...`);
  }
  if (ok === 0) throw new Error('tidak ada kab/kota yang terbaca dari myquran');
  kota.sort((a, b) => (a.prov + a.kab).localeCompare(b.prov + b.kab));
  await writeFile(path.join(OUT, 'kota.json'), JSON.stringify({ updated: new Date().toISOString(), source: 'api.myquran.com (salinan jadwal Bimas Islam Kemenag RI)', kota }, null, 0) + '\n');
  console.log(`Selesai (cadangan myquran): ${ok} kab/kota diperbarui, ${fail} gagal.`);
}

async function main() {
  if (process.env.SOURCE !== 'myquran') {
    try { await fromKemenag(); return; }
    catch (e) { console.warn(`Kemenag langsung gagal: ${e.message}. Beralih ke cadangan api.myquran.com ...`); }
  }
  await fromMyQuran();
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error('GAGAL:', e.message); process.exit(1); });
