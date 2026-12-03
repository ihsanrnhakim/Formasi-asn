import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { formatNumber, formatRupiah, formatRupiahCompact, splitPipes } from '../utils/format';
import InstansiLogo from './InstansiLogo';

const DEFAULT_FILTERS = {
  q: '',
  instansi: '',
  jenis_formasi: '',
  pendidikan: '',
  lokasi: '',
  gaji_min: '',
  usia: '',
  disabilitas: false,
  str: false,
  sort: 'kuota_desc',
};

function readFormasiFromUrl() {
  const p = new URLSearchParams(window.location.search);
  return {
    q: p.get('q') || '',
    instansi: p.get('instansi') || '',
    jenis_formasi: p.get('jenis_formasi') || '',
    pendidikan: p.get('pendidikan') || '',
    lokasi: p.get('lokasi') || '',
    gaji_min: p.get('gaji_min') || '',
    usia: p.get('usia') || '',
    disabilitas: p.get('disabilitas') === '1',
    str: p.get('str') === '1',
    sort: p.get('sort') || 'kuota_desc',
  };
}

export default function FormasiView({ filterOptions, initialFilterPatch, onClearPatch }) {
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_FILTERS,
    ...readFormasiFromUrl(),
    ...(initialFilterPatch || {}),
  }));
  const [page, setPage] = useState(() => {
    const p = Number(new URLSearchParams(window.location.search).get('page') || 1);
    return p >= 1 ? p : 1;
  });
  const [data, setData] = useState({ total: 0, total_kuota: 0, page: 1, total_pages: 1, items: [] });
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    if (initialFilterPatch && Object.keys(initialFilterPatch).length > 0) {
      setFilters({ ...DEFAULT_FILTERS, ...initialFilterPatch });
      setPage(1);
      onClearPatch?.();
    }
  }, [initialFilterPatch, onClearPatch]);

  useEffect(() => {
    const urlParams = new URLSearchParams({ tab: 'formasi' });
    if (filters.q) urlParams.set('q', filters.q);
    if (filters.instansi) urlParams.set('instansi', filters.instansi);
    if (filters.jenis_formasi) urlParams.set('jenis_formasi', filters.jenis_formasi);
    if (filters.pendidikan) urlParams.set('pendidikan', filters.pendidikan);
    if (filters.lokasi) urlParams.set('lokasi', filters.lokasi);
    if (filters.gaji_min) urlParams.set('gaji_min', filters.gaji_min);
    if (filters.usia) urlParams.set('usia', filters.usia);
    if (filters.disabilitas) urlParams.set('disabilitas', '1');
    if (filters.str) urlParams.set('str', '1');
    if (filters.sort && filters.sort !== 'kuota_desc') urlParams.set('sort', filters.sort);
    if (page > 1) urlParams.set('page', String(page));
    window.history.replaceState(null, '', `?${urlParams.toString()}`);
  }, [filters, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams();
      if (filters.q) params.set('q', filters.q);
      if (filters.instansi) params.set('instansi', filters.instansi);
      if (filters.jenis_formasi) params.set('jenis_formasi', filters.jenis_formasi);
      if (filters.pendidikan) params.set('pendidikan', filters.pendidikan);
      if (filters.lokasi) params.set('lokasi', filters.lokasi);
      if (filters.gaji_min) params.set('gaji_min', filters.gaji_min);
      if (filters.usia) params.set('usia', filters.usia);
      if (filters.disabilitas) params.set('disabilitas', '1');
      if (filters.str) params.set('str', '1');
      params.set('sort', filters.sort);
      params.set('page', String(page));
      params.set('limit', '24');

      fetch(`/api/formasi?${params}`)
        .then((r) => r.json())
        .then((d) => {
          setData(d);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }, 180);

    return () => clearTimeout(timer);
  }, [filters, page]);

  const updateFilter = (key, val) => {
    setFilters((prev) => ({ ...prev, [key]: val }));
    setPage(1);
  };

  const resetAll = () => {
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  };

  const openDetail = (id) => {
    setDetailLoading(true);
    fetch(`/api/formasi/${encodeURIComponent(id)}`)
      .then((r) => r.json())
      .then((d) => {
        setDetail(d);
        setDetailLoading(false);
      })
      .catch(() => setDetailLoading(false));
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-[var(--border)] pb-4">
        <h1 className="font-display text-2xl font-bold text-[var(--ink)] sm:text-3xl">
          Eksplorasi Formasi Jabatan CPNS 2026
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Saring formasi berdasarkan jabatan, jurusan pendidikan, instansi, jenis formasi, lokasi penempatan, rentang
          penghasilan, dan batas usia.
        </p>
      </div>

      {/* Multi-Facet Filter Box */}
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[var(--ink)]">Filter Pencarian</span>
          <button
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--ink)]"
          >
            <RotateCcw className="h-3 w-3" /> Reset Filter
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-subtle)]" />
            <label className="sr-only" htmlFor="formasi-q">
              Kata kunci jabatan atau jurusan
            </label>
            <input
              id="formasi-q"
              type="text"
              value={filters.q}
              onChange={(e) => updateFilter('q', e.target.value)}
              placeholder="Cari jabatan, jurusan (misal: Teknik Informatika), kode, atau tugas..."
              className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] py-2 pr-3 pl-8 text-xs text-[var(--ink)] placeholder:text-[var(--ink-subtle)]"
            />
          </div>

          <select
            aria-label="Filter instansi"
            value={filters.instansi}
            onChange={(e) => updateFilter('instansi', e.target.value)}
            className="rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)]"
          >
            <option value="">Semua Instansi ({filterOptions?.instansi?.length || 0})</option>
            {(filterOptions?.instansi || []).map((i) => (
              <option key={i.slug} value={i.slug}>
                {i.nama} ({formatNumber(i.kuota)})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter jenis formasi"
            value={filters.jenis_formasi}
            onChange={(e) => updateFilter('jenis_formasi', e.target.value)}
            className="rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)]"
          >
            <option value="">Semua Jenis Formasi</option>
            {(filterOptions?.jenis_formasi || []).map((jf) => (
              <option key={jf.nama} value={jf.nama}>
                {jf.nama} ({formatNumber(jf.kuota)})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter jenjang pendidikan"
            value={filters.pendidikan}
            onChange={(e) => updateFilter('pendidikan', e.target.value)}
            className="rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)]"
          >
            <option value="">Semua Jenjang Pendidikan</option>
            {(filterOptions?.group_pendidikan || []).map((gp) => (
              <option key={gp.nama} value={gp.nama}>
                {gp.nama} ({formatNumber(gp.kuota)})
              </option>
            ))}
          </select>

          <input
            aria-label="Filter lokasi penempatan"
            type="text"
            value={filters.lokasi}
            onChange={(e) => updateFilter('lokasi', e.target.value)}
            placeholder="Filter lokasi atau unit kerja..."
            className="rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-subtle)]"
          />

          <select
            aria-label="Filter penghasilan minimal"
            value={filters.gaji_min}
            onChange={(e) => updateFilter('gaji_min', e.target.value)}
            className="rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)]"
          >
            <option value="">Penghasilan Maksimal: Semua</option>
            <option value="5000000">Minimal Rp 5 Juta+</option>
            <option value="7000000">Minimal Rp 7 Juta+</option>
            <option value="10000000">Minimal Rp 10 Juta+</option>
            <option value="15000000">Minimal Rp 15 Juta+</option>
          </select>

          <div className="flex gap-2">
            <input
              aria-label="Usia pelamar"
              type="number"
              min="17"
              max="60"
              value={filters.usia}
              onChange={(e) => updateFilter('usia', e.target.value)}
              placeholder="Usia (th)"
              className="w-1/2 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-subtle)]"
            />
            <select
              aria-label="Urutkan hasil"
              value={filters.sort}
              onChange={(e) => updateFilter('sort', e.target.value)}
              className="w-1/2 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-2 text-xs text-[var(--ink)]"
            >
              <option value="kuota_desc">Kuota Terbanyak</option>
              <option value="gaji_desc">Gaji Tertinggi</option>
              <option value="jabatan_asc">Jabatan (A–Z)</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-5 border-t border-[var(--border)] pt-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--ink)]">
            <input
              type="checkbox"
              checked={filters.disabilitas}
              onChange={(e) => updateFilter('disabilitas', e.target.checked)}
              className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
            />
            Khusus / Ramah Disabilitas
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--ink)]">
            <input
              type="checkbox"
              checked={filters.str}
              onChange={(e) => updateFilter('str', e.target.checked)}
              className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
            />
            Wajib STR (Tenaga Kesehatan)
          </label>
        </div>
      </div>

      {/* Results Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
        <div>
          Ditemukan <span className="tabular-nums font-bold text-[var(--ink)]">{formatNumber(data.total)}</span> baris
          formasi dengan total{' '}
          <span className="tabular-nums font-bold text-[var(--accent)]">{formatNumber(data.total_kuota)}</span> kuota
        </div>
        <div className="tabular-nums">
          Halaman <span className="font-semibold text-[var(--ink)]">{data.page}</span> dari{' '}
          <span className="font-semibold text-[var(--ink)]">{formatNumber(data.total_pages)}</span>
        </div>
      </div>

      {/* Formasi Ledger Rows */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-48 animate-pulse rounded-lg border border-[var(--border)] bg-[var(--surface)]" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--ink-muted)]">
          Tidak ada formasi yang cocok dengan kriteria pencarian. Coba ubah atau reset filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.items.map((item) => {
            const majors = splitPipes(item.nama_pendidikan);
            return (
              <div
                key={item.id}
                onClick={() => openDetail(item.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && openDetail(item.id)}
                className="card-interactive flex cursor-pointer flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <InstansiLogo logoUrl={item.instansi_logo_url} nama={item.instansi} size="sm" />
                      <span className="truncate text-xs font-semibold text-[var(--accent)]">{item.instansi}</span>
                    </div>
                    <span className="tabular-nums shrink-0 rounded border border-[var(--ok-border)] bg-[var(--ok-soft)] px-2 py-0.5 text-xs font-bold text-[var(--ok)]">
                      {formatNumber(item.jumlah)} Kuota
                    </span>
                  </div>

                  <h2 className="font-display mt-2 text-lg font-bold leading-snug text-[var(--ink)]">
                    {item.nama_jabatan}
                  </h2>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="rounded border border-[var(--border)] bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-medium text-[var(--ink)]">
                      {item.jenis_formasi}
                    </span>
                    {item.is_disabilitas && (
                      <span className="rounded border border-[var(--ok-border)] bg-[var(--ok-soft)] px-2 py-0.5 text-xs font-medium text-[var(--ok)]">
                        Disabilitas
                      </span>
                    )}
                    {item.is_butuh_str && (
                      <span className="rounded border border-[var(--warn-border)] bg-[var(--warn-soft)] px-2 py-0.5 text-xs font-medium text-[var(--warn)]">
                        Wajib STR
                      </span>
                    )}
                  </div>

                  <dl className="mt-3 space-y-1.5 text-xs">
                    <div>
                      <dt className="inline font-semibold text-[var(--ink-muted)]">Penempatan: </dt>
                      <dd className="inline text-[var(--ink)]">{item.lokasi_formasi}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-[var(--ink-muted)]">Pendidikan: </dt>
                      <dd className="inline text-[var(--ink)]">
                        {majors.length > 0 ? majors.slice(0, 3).join(', ') : item.group_pendidikan}
                        {majors.length > 3 ? ` (+${majors.length - 3} jurusan)` : ''}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs">
                  <span className="tabular-nums font-semibold text-[var(--ok)]">
                    {item.penghasilan_min || item.penghasilan_max
                      ? `${formatRupiahCompact(item.penghasilan_min)} – ${formatRupiahCompact(item.penghasilan_max)}`
                      : 'Gaji sesuai ketentuan'}
                  </span>
                  <div className="tabular-nums flex items-center gap-3 text-[var(--ink-muted)]">
                    <span>Usia {item.usia_min ?? '?'}–{item.usia_max ?? '?'} th</span>
                    {item.instansi_pelamar && (
                      <span className="font-semibold text-[var(--warn)]">
                        Pendaftar instansi: {formatNumber(item.instansi_pelamar.pelamar)} ({item.instansi_pelamar.rasio_persaingan}:1)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {data.total_pages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] disabled:opacity-40 hover:bg-[var(--surface-alt)]"
          >
            <ChevronLeft className="h-4 w-4" /> Sebelumnya
          </button>
          <span className="tabular-nums px-3 text-xs font-semibold text-[var(--ink-muted)]">
            {page} / {formatNumber(data.total_pages)}
          </span>
          <button
            disabled={page >= data.total_pages}
            onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] disabled:opacity-40 hover:bg-[var(--surface-alt)]"
          >
            Berikutnya <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Detail Modal */}
      {(detail || detailLoading) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setDetail(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {detailLoading ? (
              <div className="py-12 text-center text-sm text-[var(--ink-muted)]">Memuat detail formasi...</div>
            ) : (
              detail && (
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
                    <div className="flex items-start gap-3.5">
                      <InstansiLogo logoUrl={detail.instansi_logo_url} nama={detail.instansi} size="lg" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-[var(--accent)]">{detail.instansi}</span>
                          <span className="rounded border border-[var(--border)] bg-[var(--surface-alt)] px-2 py-0.5 font-medium text-[var(--ink)]">
                            {detail.jenis_formasi}
                          </span>
                          <span className="tabular-nums rounded border border-[var(--ok-border)] bg-[var(--ok-soft)] px-2 py-0.5 font-bold text-[var(--ok)]">
                            {formatNumber(detail.jumlah)} Kuota
                          </span>
                        </div>
                        <h2 className="font-display mt-2 text-2xl font-bold text-[var(--ink)]">{detail.nama_jabatan}</h2>
                        <div className="mt-1 text-xs text-[var(--ink-subtle)]">
                          Kode Jabatan: {detail.jabatan_kode || '-'}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => setDetail(null)}
                      aria-label="Tutup modal"
                      className="rounded-md border border-[var(--border)] p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--ink)]"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  {/* Key Metrics Strip */}
                  <div className="grid grid-cols-1 divide-y divide-[var(--border)] rounded-md border border-[var(--border)] bg-[var(--bg)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <div className="p-3.5">
                      <div className="text-xs text-[var(--ink-subtle)]">Penghasilan</div>
                      <div className="tabular-nums mt-1 text-sm font-bold text-[var(--ok)]">
                        {detail.penghasilan_min || detail.penghasilan_max
                          ? `${formatRupiah(detail.penghasilan_min)} – ${formatRupiah(detail.penghasilan_max)}`
                          : 'Sesuai Ketentuan'}
                      </div>
                    </div>
                    <div className="p-3.5">
                      <div className="text-xs text-[var(--ink-subtle)]">Batas Usia</div>
                      <div className="tabular-nums mt-1 text-sm font-bold text-[var(--ink)]">
                        {detail.usia_min ?? '?'} – {detail.usia_max ?? '?'} Tahun
                      </div>
                    </div>
                    <div className="p-3.5">
                      <div className="text-xs text-[var(--ink-subtle)]">Jenjang</div>
                      <div className="mt-1 text-sm font-bold text-[var(--ink)]">{detail.group_pendidikan || '-'}</div>
                    </div>
                  </div>

                  {/* BKN Applicant Stats */}
                  {detail.instansi_pelamar && (
                    <div className="rounded-md border border-[var(--warn-border)] bg-[var(--warn-soft)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-[var(--warn)]">
                          Statistik Pendaftar Resmi BKN (Per {detail.instansi_pelamar.as_of})
                        </h3>
                        {detail.instansi_pelamar.source_url && (
                          <a
                            href={detail.instansi_pelamar.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                          >
                            {detail.instansi_pelamar.source_label}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                        <div>
                          <div className="text-[var(--ink-muted)]">Pelamar Instansi</div>
                          <div className="tabular-nums text-base font-bold text-[var(--ink)]">
                            {formatNumber(detail.instansi_pelamar.pelamar)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[var(--ink-muted)]">Sudah Submit</div>
                          <div className="tabular-nums text-base font-bold text-[var(--ok)]">
                            {formatNumber(detail.instansi_pelamar.submit)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[var(--ink-muted)]">Kuota Instansi</div>
                          <div className="tabular-nums text-base font-bold text-[var(--ink)]">
                            {formatNumber(detail.instansi_pelamar.kuota_instansi)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[var(--ink-muted)]">Rasio Keketatan</div>
                          <div className="tabular-nums text-base font-bold text-[var(--warn)]">
                            {detail.instansi_pelamar.rasio_persaingan}:1
                          </div>
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-[var(--ink-muted)]">
                        Catatan: BKN/SSCASN tidak merilis jumlah pendaftar per formasi jabatan/lokasi spesifik di API
                        publik; angka di atas adalah total pendaftar resmi BKN pada tingkat instansi{' '}
                        <strong>{detail.instansi}</strong>.
                      </p>
                    </div>
                  )}

                  <div>
                    <h4 className="mb-1 text-xs font-bold text-[var(--ink)]">Lokasi / Unit Penempatan</h4>
                    <p className="text-sm text-[var(--ink-muted)]">{detail.lokasi_formasi}</p>
                  </div>

                  <div>
                    <h4 className="mb-2 text-xs font-bold text-[var(--ink)]">Kualifikasi Pendidikan / Jurusan</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {splitPipes(detail.nama_pendidikan).map((jur, idx) => (
                        <span
                          key={idx}
                          className="rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--ink)]"
                        >
                          {jur}
                        </span>
                      ))}
                    </div>
                  </div>

                  {detail.jobdesc && (
                    <div>
                      <h4 className="mb-1 text-xs font-bold text-[var(--ink)]">Uraian Tugas Jabatan</h4>
                      <p className="text-xs leading-relaxed text-[var(--ink-muted)]">{detail.jobdesc}</p>
                    </div>
                  )}

                  {detail.persyaratan?.length > 0 && (
                    <div>
                      <h4 className="mb-2 text-xs font-bold text-[var(--ink)]">
                        Persyaratan Dokumen ({detail.persyaratan.length})
                      </h4>
                      <ul className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
                        {detail.persyaratan.map((p, idx) => (
                          <li
                            key={idx}
                            className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs text-[var(--ink)]"
                          >
                            <span>{p.nama}</span>
                            <span
                              className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${
                                p.mandatory
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'bg-[var(--surface-alt)] text-[var(--ink-muted)]'
                              }`}
                            >
                              {p.mandatory ? 'Wajib' : 'Opsional'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {detail.instansi_website?.active_url && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4 text-xs">
                      <span className="text-[var(--ink-muted)]">
                        Portal Resmi: <strong className="text-[var(--ink)]">{detail.instansi_website.active_url}</strong>
                      </span>
                      <a
                        href={detail.instansi_website.active_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
                      >
                        Kunjungi Portal
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
