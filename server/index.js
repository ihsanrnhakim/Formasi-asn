import compression from 'compression';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORT = process.env.PORT || 3001;

function loadJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch (err) {
    console.warn(`Warning: failed to load ${filePath}:`, err.message);
    return fallback;
  }
}

console.log('Loading CPNS dataset into memory...');
const formasiList = loadJson(path.join(DATA_DIR, 'cpns_formasi.json'), []);
const instansiList = loadJson(path.join(DATA_DIR, 'instansi_enriched.json'), []);
const meta = loadJson(path.join(DATA_DIR, 'sscasn_meta.json'), {});
const pelamarStats = loadJson(path.join(DATA_DIR, 'pelamar_stats.json'), {});
const dasarHukum = loadJson(path.join(DATA_DIR, 'dasar_hukum.json'), []);
const pelamarPerInstansi = pelamarStats.per_instansi || {};

// Build fast lookup maps
const formasiById = new Map();
const instansiBySlug = new Map();

for (const inst of instansiList) {
  const p = pelamarPerInstansi[inst.nama];
  if (p && inst.in_sscasn) {
    const kuota = inst.total_kuota || 0;
    inst.pelamar_stats = {
      pelamar: p.pelamar,
      submit: p.submit,
      rasio_persaingan: kuota > 0 ? Number((p.pelamar / kuota).toFixed(2)) : null,
      persen_submit: p.pelamar > 0 ? Number(((p.submit / p.pelamar) * 100).toFixed(1)) : 0,
      as_of: pelamarStats.as_of,
      source_label: pelamarStats.source_label,
      source_url: pelamarStats.source_url,
    };
  } else {
    inst.pelamar_stats = null;
  }
  instansiBySlug.set(inst.slug, inst);
}

for (const row of formasiList) {
  formasiById.set(row.id, row);
  // Precompute lowercase search blob for fast filtering
  row._search = [
    row.nama_jabatan,
    row.instansi,
    row.nama_pendidikan,
    row.lokasi_formasi,
    row.jabatan_kode,
    row.jobdesc,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

// Precompute filter options & global overview
const jenisFormasiMap = new Map();
const pendidikanMap = new Map();
const jabatanMap = new Map();
let gajiSumMin = 0;
let gajiSumMax = 0;
let gajiCount = 0;
let gajiGlobalMin = Infinity;
let gajiGlobalMax = 0;

for (const r of formasiList) {
  const jf = r.jenis_formasi || 'UMUM';
  const prevJf = jenisFormasiMap.get(jf) || { nama: jf, formasi: 0, kuota: 0 };
  prevJf.formasi += 1;
  prevJf.kuota += r.jumlah || 0;
  jenisFormasiMap.set(jf, prevJf);

  const gps = (r.group_pendidikan || 'Lainnya')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const gp of gps) {
    const prevGp = pendidikanMap.get(gp) || { nama: gp, formasi: 0, kuota: 0 };
    prevGp.formasi += 1;
    prevGp.kuota += r.jumlah || 0;
    pendidikanMap.set(gp, prevGp);
  }

  if (r.nama_jabatan) {
    const prevJab = jabatanMap.get(r.nama_jabatan) || { nama: r.nama_jabatan, formasi: 0, kuota: 0 };
    prevJab.formasi += 1;
    prevJab.kuota += r.jumlah || 0;
    jabatanMap.set(r.nama_jabatan, prevJab);
  }

  if (r.penghasilan_min && r.penghasilan_max) {
    gajiSumMin += r.penghasilan_min;
    gajiSumMax += r.penghasilan_max;
    gajiCount += 1;
    if (r.penghasilan_min < gajiGlobalMin) gajiGlobalMin = r.penghasilan_min;
    if (r.penghasilan_max > gajiGlobalMax) gajiGlobalMax = r.penghasilan_max;
  }
}

const filterOptions = {
  instansi: instansiList
    .filter((i) => i.in_sscasn)
    .map((i) => ({ nama: i.nama, slug: i.slug, kuota: i.total_kuota })),
  jenis_formasi: Array.from(jenisFormasiMap.values()).sort((a, b) => b.kuota - a.kuota),
  group_pendidikan: Array.from(pendidikanMap.values()).sort((a, b) => b.kuota - a.kuota),
  kategori_instansi: ['Kementerian', 'Lembaga', 'Pemda'],
};

const overviewData = {
  meta,
  summary: {
    total_formasi_rows: formasiList.length,
    total_kuota: formasiList.reduce((acc, r) => acc + (r.jumlah || 0), 0),
    total_instansi_tracked: instansiList.length,
    instansi_in_sscasn: instansiList.filter((i) => i.in_sscasn).length,
    instansi_belum_sscasn: instansiList.filter((i) => !i.in_sscasn).length,
    portals_online: instansiList.filter((i) => i.website?.portal_status === 'online').length,
    unique_jabatan: jabatanMap.size,
  },
  pelamar_summary: {
    total_pelamar: pelamarStats.total_pelamar || 0,
    total_submit: pelamarStats.total_submit || 0,
    as_of: pelamarStats.as_of || null,
    source_label: pelamarStats.source_label || null,
    source_url: pelamarStats.source_url || null,
    granularity_note: pelamarStats.granularity_note || null,
  },
  top_pelamar_instansi: instansiList
    .filter((i) => i.in_sscasn && i.pelamar_stats)
    .sort((a, b) => (b.pelamar_stats?.pelamar || 0) - (a.pelamar_stats?.pelamar || 0))
    .slice(0, 10)
    .map((i) => ({
      nama: i.nama,
      slug: i.slug,
      logo_url: i.logo_url || null,
      total_kuota: i.total_kuota,
      pelamar: i.pelamar_stats.pelamar,
      submit: i.pelamar_stats.submit,
      rasio_persaingan: i.pelamar_stats.rasio_persaingan,
    })),
  jenis_formasi_breakdown: filterOptions.jenis_formasi,
  pendidikan_breakdown: filterOptions.group_pendidikan.slice(0, 12),
  top_instansi: instansiList
    .filter((i) => i.in_sscasn)
    .slice(0, 10)
    .map((i) => ({
      nama: i.nama,
      slug: i.slug,
      logo_url: i.logo_url || null,
      total_kuota: i.total_kuota,
      total_formasi: i.total_formasi,
      penghasilan_min: i.penghasilan_min,
      penghasilan_max: i.penghasilan_max,
    })),
  top_jabatan: Array.from(jabatanMap.values())
    .sort((a, b) => b.kuota - a.kuota)
    .slice(0, 12),
  gaji_stats: {
    avg_min: gajiCount ? Math.round(gajiSumMin / gajiCount) : 0,
    avg_max: gajiCount ? Math.round(gajiSumMax / gajiCount) : 0,
    global_min: gajiGlobalMin === Infinity ? 0 : gajiGlobalMin,
    global_max: gajiGlobalMax,
  },
  dasar_hukum: dasarHukum,
};

const app = express();
app.use(compression());
app.use(express.json());

app.get('/api/overview', (_req, res) => {
  res.json(overviewData);
});

app.get('/api/filters', (_req, res) => {
  res.json(filterOptions);
});

app.get('/api/instansi', (req, res) => {
  const q = (req.query.q || '').toString().trim().toLowerCase();
  const status = (req.query.status || 'all').toString();
  const kategori = (req.query.kategori || 'all').toString();
  const portal = (req.query.portal || 'all').toString();

  let items = instansiList;
  if (status === 'sscasn') items = items.filter((i) => i.in_sscasn);
  else if (status === 'belum') items = items.filter((i) => !i.in_sscasn);

  if (kategori !== 'all') {
    items = items.filter((i) => (i.kategori || '').toLowerCase().includes(kategori.toLowerCase()));
  }
  if (portal === 'online') {
    items = items.filter((i) => i.website?.portal_status === 'online');
  }
  if (q) {
    items = items.filter(
      (i) =>
        i.nama.toLowerCase().includes(q) ||
        (i.website?.page_title || '').toLowerCase().includes(q) ||
        (i.website?.active_url || '').toLowerCase().includes(q)
    );
  }

  res.json({
    total: items.length,
    items,
  });
});

app.get('/api/instansi/:slug', (req, res) => {
  const inst = instansiBySlug.get(req.params.slug);
  if (!inst) {
    return res.status(404).json({ error: 'Instansi tidak ditemukan' });
  }
  res.json(inst);
});

app.get('/api/formasi', (req, res) => {
  const q = (req.query.q || '').toString().trim().toLowerCase();
  const instansi = (req.query.instansi || '').toString().trim();
  const jenisFormasi = (req.query.jenis_formasi || '').toString().trim();
  const pendidikan = (req.query.pendidikan || '').toString().trim().toLowerCase();
  const lokasi = (req.query.lokasi || '').toString().trim().toLowerCase();
  const disabilitas = req.query.disabilitas === '1';
  const butuhStr = req.query.str === '1';
  const gajiMin = Number(req.query.gaji_min || 0);
  const usia = Number(req.query.usia || 0);
  const sort = (req.query.sort || 'kuota_desc').toString();

  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(60, Math.max(1, Number(req.query.limit || 24)));

  const terms = q ? q.split(/\s+/).filter(Boolean) : [];

  let filtered = formasiList.filter((r) => {
    if (instansi && r.instansi_slug !== instansi && r.instansi !== instansi) return false;
    if (jenisFormasi && r.jenis_formasi !== jenisFormasi) return false;
    if (pendidikan) {
      const gp = (r.group_pendidikan || '').toLowerCase();
      const np = (r.nama_pendidikan || '').toLowerCase();
      if (!gp.includes(pendidikan) && !np.includes(pendidikan)) return false;
    }
    if (lokasi && !(r.lokasi_formasi || '').toLowerCase().includes(lokasi)) return false;
    if (disabilitas && !r.is_disabilitas) return false;
    if (butuhStr && !r.is_butuh_str) return false;
    if (gajiMin > 0 && (r.penghasilan_max || 0) < gajiMin) return false;
    if (usia > 0) {
      if (r.usia_min != null && usia < r.usia_min) return false;
      if (r.usia_max != null && usia > r.usia_max) return false;
    }
    if (terms.length > 0) {
      for (const t of terms) {
        if (!r._search.includes(t)) return false;
      }
    }
    return true;
  });

  if (sort === 'kuota_desc') {
    filtered.sort((a, b) => (b.jumlah || 0) - (a.jumlah || 0));
  } else if (sort === 'gaji_desc') {
    filtered.sort((a, b) => (b.penghasilan_max || 0) - (a.penghasilan_max || 0));
  } else if (sort === 'jabatan_asc') {
    filtered.sort((a, b) => (a.nama_jabatan || '').localeCompare(b.nama_jabatan || ''));
  }

  const totalKuota = filtered.reduce((acc, r) => acc + (r.jumlah || 0), 0);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * limit;

  const items = filtered.slice(offset, offset + limit).map(({ _search, ...rest }) => {
    const inst = instansiBySlug.get(rest.instansi_slug);
    return {
      ...rest,
      per_formasi_pelamar: null,
      instansi_logo_url: inst?.logo_url || null,
      instansi_pelamar: inst?.pelamar_stats
        ? {
            pelamar: inst.pelamar_stats.pelamar,
            submit: inst.pelamar_stats.submit,
            kuota_instansi: inst.total_kuota,
            rasio_persaingan: inst.pelamar_stats.rasio_persaingan,
            as_of: inst.pelamar_stats.as_of,
          }
        : null,
    };
  });

  res.json({
    total,
    total_kuota: totalKuota,
    page: safePage,
    limit,
    total_pages: totalPages,
    items,
  });
});

app.get('/api/formasi/:id', (req, res) => {
  const row = formasiById.get(req.params.id);
  if (!row) {
    return res.status(404).json({ error: 'Formasi tidak ditemukan' });
  }
  const { _search, ...clean } = row;
  const inst = instansiBySlug.get(clean.instansi_slug);
  res.json({
    ...clean,
    per_formasi_pelamar: null,
    instansi_logo_url: inst?.logo_url || null,
    instansi_pelamar: inst?.pelamar_stats
      ? {
          ...inst.pelamar_stats,
          kuota_instansi: inst.total_kuota,
        }
      : null,
    instansi_website: inst?.website || null,
  });
});

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Formasi-ASN API server listening on http://localhost:${PORT} (${formasiList.length} formasi, ${instansiList.length} instansi)`);
});
