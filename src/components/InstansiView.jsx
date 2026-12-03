import { useEffect, useState } from 'react';
import { ExternalLink, FileText, Mail, Search, X } from 'lucide-react';
import { formatNumber, formatRupiahCompact, formatDateTime } from '../utils/format';
import InstansiLogo from './InstansiLogo';

function SscasnStatusTag({ inSscasn }) {
  if (inSscasn) {
    return (
      <span className="inline-block rounded border border-[var(--ok-border)] bg-[var(--ok-soft)] px-2 py-0.5 text-xs font-medium text-[var(--ok)]">
        Tersedia di SSCASN
      </span>
    );
  }
  return (
    <span className="inline-block rounded border border-[var(--warn-border)] bg-[var(--warn-soft)] px-2 py-0.5 text-xs font-medium text-[var(--warn)]">
      Belum di SSCASN
    </span>
  );
}

function PortalStatusText({ status }) {
  if (status === 'online') {
    return <span className="text-xs font-medium text-[var(--ok)]">Portal online</span>;
  }
  if (status === 'waf_blocked') {
    return <span className="text-xs font-medium text-[var(--warn)]">Portal terproteksi WAF</span>;
  }
  return <span className="text-xs text-[var(--ink-subtle)]">Portal tidak terjangkau</span>;
}

export default function InstansiView({ initialStatus = 'all', onExploreFormasi }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    return p.get('status') || initialStatus;
  });
  const [kategoriFilter, setKategoriFilter] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    return p.get('kategori') || 'all';
  });
  const [q, setQ] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    return p.get('q') || '';
  });
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    setStatusFilter(initialStatus);
  }, [initialStatus]);

  useEffect(() => {
    const params = new URLSearchParams({ tab: 'instansi' });
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (kategoriFilter !== 'all') params.set('kategori', kategoriFilter);
    if (q) params.set('q', q);
    window.history.replaceState(null, '', `?${params.toString()}`);
  }, [statusFilter, kategoriFilter, q]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      status: statusFilter,
      kategori: kategoriFilter,
      q,
    });
    fetch(`/api/instansi?${params}`)
      .then((r) => r.json())
      .then((d) => {
        if (active) {
          setItems(d.items || []);
          setLoading(false);
        }
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [statusFilter, kategoriFilter, q]);

  return (
    <div className="space-y-5">
      <div className="border-b border-[var(--border)] pb-4">
        <h1 className="font-display text-2xl font-bold text-[var(--ink)] sm:text-3xl">
          Direktori Instansi Pemerintah
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Gabungan data formasi SSCASN BKN, statistik pendaftar BKN, dan hasil pemindaian portal resmi masing-masing
          instansi.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'Semua Instansi' },
            { id: 'sscasn', label: 'Sudah di SSCASN' },
            { id: 'belum', label: 'Belum Rilis di SSCASN' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="sr-only" htmlFor="instansi-kategori">
            Kategori instansi
          </label>
          <select
            id="instansi-kategori"
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
            className="rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)]"
          >
            <option value="all">Semua Kategori</option>
            <option value="Kementerian">Kementerian</option>
            <option value="Lembaga">Lembaga</option>
            <option value="Pemda">Pemda</option>
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-subtle)]" />
            <label className="sr-only" htmlFor="instansi-search">
              Cari instansi
            </label>
            <input
              id="instansi-search"
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama instansi atau URL..."
              className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] py-2 pr-3 pl-8 text-xs text-[var(--ink)] placeholder:text-[var(--ink-subtle)] sm:w-64"
            />
          </div>
        </div>
      </div>

      <div className="text-xs text-[var(--ink-muted)]">
        Menampilkan <span className="tabular-nums font-semibold text-[var(--ink)]">{items.length}</span> instansi
      </div>

      {/* Directory List / Ledger */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg border border-[var(--border)] bg-[var(--surface)]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--ink-muted)]">
          Tidak ada instansi yang cocok dengan filter pencarian.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((inst) => (
            <div
              key={inst.slug}
              onClick={() => setSelected(inst)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setSelected(inst)}
              className="card-interactive flex cursor-pointer flex-col justify-between gap-4 p-5"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <SscasnStatusTag inSscasn={inst.in_sscasn} />
                    <span className="text-xs font-medium text-[var(--ink-muted)]">{inst.kategori}</span>
                  </div>
                  <PortalStatusText status={inst.website?.portal_status} />
                </div>

                <div className="flex items-start gap-3 pt-1">
                  <InstansiLogo logoUrl={inst.logo_url} nama={inst.nama} size="md" />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-lg font-bold leading-snug text-[var(--ink)]">{inst.nama}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)]">
                      <span className="truncate">{inst.website?.active_url || 'URL portal belum terdaftar'}</span>
                      <span>{inst.website?.casn_links?.length || 0} tautan CASN</span>
                    </div>
                  </div>
                </div>
              </div>

              {inst.in_sscasn ? (
                <div className="grid grid-cols-4 gap-3 rounded-xl bg-[var(--bg)] p-3 text-xs">
                  <div>
                    <div className="text-[var(--ink-subtle)]">Kuota</div>
                    <div className="tabular-nums mt-0.5 font-bold text-[var(--ink)]">
                      {formatNumber(inst.total_kuota)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-subtle)]">Formasi</div>
                    <div className="tabular-nums mt-0.5 font-semibold text-[var(--ink)]">
                      {formatNumber(inst.total_formasi)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-subtle)]">Pelamar</div>
                    <div className="tabular-nums mt-0.5 font-bold text-[var(--accent)]">
                      {inst.pelamar_stats ? formatNumber(inst.pelamar_stats.pelamar) : '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-subtle)]">Rasio</div>
                    <div className="tabular-nums mt-0.5 font-semibold text-[var(--warn)]">
                      {inst.pelamar_stats?.rasio_persaingan != null
                        ? `${inst.pelamar_stats.rasio_persaingan}:1`
                        : '-'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[var(--bg)] p-3 text-xs text-[var(--ink-muted)]">
                  {inst.website?.page_title ? (
                    <span className="line-clamp-2">{inst.website.page_title}</span>
                  ) : (
                    <span>Menunggu sinkronisasi formasi ke SSCASN</span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
              <div className="flex items-start gap-3.5">
                <InstansiLogo logoUrl={selected.logo_url} nama={selected.nama} size="lg" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SscasnStatusTag inSscasn={selected.in_sscasn} />
                    <span className="text-xs font-medium text-[var(--ink-muted)]">{selected.kategori}</span>
                    <PortalStatusText status={selected.website?.portal_status} />
                  </div>
                  <h2 className="font-display mt-2 text-2xl font-bold text-[var(--ink)]">{selected.nama}</h2>
                </div>
              </div>
              <button
                onClick={() => setSelected(null)}
                aria-label="Tutup modal"
                className="rounded-md border border-[var(--border)] p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--ink)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-6">
              {selected.in_sscasn && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-[var(--border)] bg-[var(--bg)] p-4">
                  <div className="flex flex-wrap gap-6 text-xs">
                    <div>
                      <div className="text-[var(--ink-subtle)]">Total Kuota</div>
                      <div className="tabular-nums font-bold text-[var(--ink)]">
                        {formatNumber(selected.total_kuota)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--ink-subtle)]">Baris Formasi</div>
                      <div className="tabular-nums font-bold text-[var(--ink)]">
                        {formatNumber(selected.total_formasi)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--ink-subtle)]">Gaji</div>
                      <div className="tabular-nums font-bold text-[var(--ok)]">
                        {formatRupiahCompact(selected.penghasilan_min)} – {formatRupiahCompact(selected.penghasilan_max)}
                      </div>
                    </div>
                    {selected.pelamar_stats && (
                      <>
                        <div>
                          <div className="text-[var(--ink-subtle)]">Pelamar BKN</div>
                          <div className="tabular-nums font-bold text-[var(--ink)]">
                            {formatNumber(selected.pelamar_stats.pelamar)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[var(--ink-subtle)]">Submit</div>
                          <div className="tabular-nums font-bold text-[var(--ok)]">
                            {formatNumber(selected.pelamar_stats.submit)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[var(--ink-subtle)]">Rasio</div>
                          <div className="tabular-nums font-bold text-[var(--warn)]">
                            {selected.pelamar_stats.rasio_persaingan}:1
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      const slug = selected.slug;
                      setSelected(null);
                      onExploreFormasi({ instansi: slug });
                    }}
                    className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
                  >
                    Lihat Semua Formasi Instansi Ini
                  </button>
                </div>
              )}

              {/* Website Scraped Section */}
              <div className="space-y-3 border-b border-[var(--border)] pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                    Informasi Website Resmi Instansi
                  </h3>
                  {selected.website?.active_url && (
                    <a
                      href={selected.website.active_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                    >
                      Buka Portal Resmi
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {selected.website?.page_title && (
                  <div className="text-xs font-semibold text-[var(--ink)]">{selected.website.page_title}</div>
                )}
                {selected.website?.meta_description && (
                  <p className="text-xs leading-relaxed text-[var(--ink-muted)]">{selected.website.meta_description}</p>
                )}

                {selected.website?.emails?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
                    <Mail className="h-3.5 w-3.5" />
                    {selected.website.emails.map((em) => (
                      <span key={em} className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5">
                        {em}
                      </span>
                    ))}
                  </div>
                )}

                {selected.website?.casn_links?.length > 0 ? (
                  <div>
                    <div className="mb-2 text-xs font-semibold text-[var(--ink)]">
                      Tautan Pengumuman / CASN / PDF Terdeteksi
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {selected.website.casn_links.map((ln, idx) => (
                        <a
                          key={idx}
                          href={ln.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink)] hover:border-[var(--accent)]"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                            <span className="truncate">{ln.title}</span>
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-[var(--ink-subtle)]" />
                        </a>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ink-subtle)]">
                    {selected.website?.error
                      ? `Status akses portal: ${selected.website.error}`
                      : 'Belum ada tautan pengumuman CASN spesifik di halaman utama portal ini.'}
                  </p>
                )}
                <div className="text-xs text-[var(--ink-subtle)]">
                  Terakhir diperiksa: {formatDateTime(selected.website?.scraped_at)}
                </div>
              </div>

              {selected.in_sscasn && (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  <div>
                    <h4 className="font-display mb-2.5 text-base font-bold text-[var(--ink)]">
                      Top Jabatan Dibutuhkan
                    </h4>
                    <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                      {selected.top_jabatan?.slice(0, 10).map((j) => (
                        <div key={j.nama} className="flex items-center justify-between gap-2 py-2 text-xs">
                          <span className="truncate text-[var(--ink)]">{j.nama}</span>
                          <span className="tabular-nums shrink-0 font-semibold text-[var(--ink-muted)]">
                            {formatNumber(j.kuota)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-display mb-2.5 text-base font-bold text-[var(--ink)]">
                      Sebaran Unit / Lokasi Teratas
                    </h4>
                    <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                      {selected.top_lokasi?.slice(0, 10).map((l) => (
                        <div key={l.lokasi} className="flex items-center justify-between gap-2 py-2 text-xs">
                          <span className="truncate text-[var(--ink)]">{l.lokasi}</span>
                          <span className="tabular-nums shrink-0 font-semibold text-[var(--ink-muted)]">
                            {formatNumber(l.kuota)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {selected.sample_persyaratan?.length > 0 && (
                <div className="border-t border-[var(--border)] pt-4">
                  <h4 className="font-display mb-2 text-base font-bold text-[var(--ink)]">
                    Ringkasan Persyaratan Dokumen Umum
                  </h4>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--ink-muted)]">
                    {selected.sample_persyaratan.slice(0, 8).map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
