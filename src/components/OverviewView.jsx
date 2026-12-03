import { ArrowUpRight } from 'lucide-react';
import { formatNumber, formatRupiahCompact, formatRupiah } from '../utils/format';
import InstansiLogo from './InstansiLogo';

export default function OverviewView({ overview, onNavigateFormasi, onNavigateInstansi }) {
  if (!overview) {
    return (
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-lg border border-[var(--border)] bg-[var(--surface)]" />
        <div className="h-72 animate-pulse rounded-lg border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  const {
    summary,
    pelamar_summary,
    top_pelamar_instansi,
    jenis_formasi_breakdown,
    pendidikan_breakdown,
    top_instansi,
    top_jabatan,
    gaji_stats,
    dasar_hukum,
  } = overview;

  const maxInstKuota = top_instansi?.[0]?.total_kuota || 1;
  const maxPendKuota = pendidikan_breakdown?.[0]?.kuota || 1;

  return (
    <div className="space-y-8">
      {/* Editorial Intro + Primary Action (visible above the fold) */}
      <section className="flex flex-col justify-between gap-5 border-b border-[var(--border)] pb-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl">
            Peta Ketersediaan Formasi &amp; Pendaftar CPNS 2026
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-muted)]">
            Rekapitulasi langsung formasi jabatan, kualifikasi pendidikan, lokasi penempatan, rentang penghasilan, dan
            statistik pendaftar resmi BKN di seluruh instansi pemerintah.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => onNavigateFormasi({})}
            className="rounded-md bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            Telusuri Semua Formasi
          </button>
          <button
            onClick={() => onNavigateInstansi('belum')}
            className="rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-alt)]"
          >
            Pantau Instansi Belum Rilis
          </button>
        </div>
      </section>

      {/* Summary Cards with breathing room */}
      <section
        aria-label="Ringkasan angka nasional"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="card-surface p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Total Kuota CPNS</div>
          <div className="tabular-nums mt-2 text-3xl font-bold text-[var(--ink)]">
            {formatNumber(summary.total_kuota)}
          </div>
          <div className="mt-1.5 text-xs text-[var(--ink-subtle)]">
            {formatNumber(summary.total_formasi_rows)} baris formasi jabatan
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Total Pelamar BKN</div>
          <div className="tabular-nums mt-2 text-3xl font-bold text-[var(--accent)]">
            {formatNumber(pelamar_summary?.total_pelamar)}
          </div>
          <div className="mt-1.5 text-xs text-[var(--ink-subtle)]">
            {formatNumber(pelamar_summary?.total_submit)} sudah submit ({pelamar_summary?.as_of})
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Cakupan Instansi</div>
          <div className="tabular-nums mt-2 text-3xl font-bold text-[var(--ink)]">
            {summary.instansi_in_sscasn}
            <span className="text-base font-normal text-[var(--ink-subtle)]"> / {summary.total_instansi_tracked}</span>
          </div>
          <div className="mt-1.5 text-xs text-[var(--ink-subtle)]">
            {summary.portals_online} portal resmi aktif dipantau
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Rata-Rata Penghasilan</div>
          <div className="tabular-nums mt-2 text-xl font-bold text-[var(--ok)]">
            {formatRupiahCompact(gaji_stats.avg_min)} – {formatRupiahCompact(gaji_stats.avg_max)}
          </div>
          <div className="mt-1.5 text-xs text-[var(--ink-subtle)]">
            Rentang {formatRupiahCompact(gaji_stats.global_min)} s/d {formatRupiah(gaji_stats.global_max)}
          </div>
        </div>
      </section>

      {/* Main Ledger Grid: Top Kuota + Jenis Formasi & Pendidikan */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Top 10 Instansi Kuota */}
        <section className="card-surface p-6 lg:col-span-7">
          <div className="mb-5 flex items-baseline justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                Instansi dengan Kuota Terbanyak
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">Pilih instansi untuk menyaring daftar formasi</p>
            </div>
            <button
              onClick={() => onNavigateInstansi('sscasn')}
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Lihat semua instansi
            </button>
          </div>

          <div className="space-y-3.5">
            {top_instansi.map((inst, idx) => {
              const pct = Math.max(4, Math.round((inst.total_kuota / maxInstKuota) * 100));
              return (
                <button
                  key={inst.slug}
                  onClick={() => onNavigateFormasi({ instansi: inst.slug })}
                  className="group block w-full rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--surface-alt)]"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-4 text-xs">
                    <span className="flex min-w-0 items-center gap-2.5 truncate font-semibold text-[var(--ink)] group-hover:text-[var(--accent)]">
                      <InstansiLogo logoUrl={inst.logo_url} nama={inst.nama} size="sm" />
                      <span className="truncate">
                        {idx + 1}. {inst.nama}
                      </span>
                    </span>
                    <span className="tabular-nums shrink-0 font-semibold text-[var(--ink-muted)]">
                      {formatNumber(inst.total_kuota)} kuota
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-opacity group-hover:opacity-90"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right Column: Jenis Formasi + Jenjang Pendidikan */}
        <div className="space-y-6 lg:col-span-5">
          <section className="card-surface p-6">
            <h2 className="font-display mb-4 text-xl font-bold text-[var(--ink)]">
              Jenis Formasi
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {jenis_formasi_breakdown.map((jf) => {
                const pct = ((jf.kuota / summary.total_kuota) * 100).toFixed(1);
                return (
                  <button
                    key={jf.nama}
                    onClick={() => onNavigateFormasi({ jenis_formasi: jf.nama })}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-alt)]"
                  >
                    <div className="text-xs font-semibold text-[var(--ink)]">{jf.nama}</div>
                    <div className="tabular-nums mt-1.5 text-lg font-bold text-[var(--accent)]">
                      {formatNumber(jf.kuota)}
                    </div>
                    <div className="text-xs text-[var(--ink-subtle)]">
                      {formatNumber(jf.formasi)} posisi ({pct}%)
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card-surface p-6">
            <h2 className="font-display mb-4 text-xl font-bold text-[var(--ink)]">
              Jenjang Pendidikan
            </h2>
            <div className="space-y-3">
              {pendidikan_breakdown.slice(0, 7).map((p) => {
                const pct = Math.max(4, Math.round((p.kuota / maxPendKuota) * 100));
                return (
                  <button
                    key={p.nama}
                    onClick={() => onNavigateFormasi({ pendidikan: p.nama })}
                    className="group block w-full text-left"
                  >
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--ink)] group-hover:text-[var(--accent)]">{p.nama}</span>
                      <span className="tabular-nums font-semibold text-[var(--ink-muted)]">{formatNumber(p.kuota)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg)]">
                      <div className="h-full rounded-full bg-[var(--ok)]" style={{ width: `${pct}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Statistik Pendaftar Resmi BKN Table + Top Jabatan */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {top_pelamar_instansi?.length > 0 && (
          <section className="card-surface p-6 lg:col-span-6">
            <div className="mb-4 flex items-baseline justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                  Pendaftar Terbanyak (Data BKN)
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  {pelamar_summary?.granularity_note}
                </p>
              </div>
              {pelamar_summary?.source_url && (
                <a
                  href={pelamar_summary.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  Sumber BKN
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                    <th className="py-2.5 pr-3 font-semibold">Instansi</th>
                    <th className="py-2.5 px-2 text-right font-semibold">Pelamar</th>
                    <th className="py-2.5 px-2 text-right font-semibold">Submit</th>
                    <th className="py-2.5 pl-2 text-right font-semibold">Rasio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {top_pelamar_instansi.slice(0, 8).map((inst) => (
                    <tr
                      key={inst.slug}
                      onClick={() => onNavigateFormasi({ instansi: inst.slug })}
                      className="cursor-pointer transition-colors hover:bg-[var(--surface-alt)]"
                    >
                      <td className="py-3 pr-3 font-medium text-[var(--ink)]">
                        <span className="flex items-center gap-2.5">
                          <InstansiLogo logoUrl={inst.logo_url} nama={inst.nama} size="sm" />
                          <span className="truncate">{inst.nama}</span>
                        </span>
                      </td>
                      <td className="tabular-nums py-3 px-2 text-right font-semibold text-[var(--ink)]">
                        {formatNumber(inst.pelamar)}
                      </td>
                      <td className="tabular-nums py-3 px-2 text-right text-[var(--ink-muted)]">
                        {formatNumber(inst.submit)}
                      </td>
                      <td className="tabular-nums py-3 pl-2 text-right font-semibold text-[var(--warn)]">
                        {inst.rasio_persaingan != null ? `${inst.rasio_persaingan}:1` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="card-surface p-6 lg:col-span-6">
          <div className="mb-4 flex items-baseline justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                Top 10 Jabatan Nasional
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                Dari {formatNumber(summary.unique_jabatan)} jabatan unik di SSCASN
              </p>
            </div>
            <button
              onClick={() => onNavigateFormasi({})}
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Cari jabatan
            </button>
          </div>
          <div className="space-y-1.5">
            {top_jabatan.slice(0, 10).map((jab) => (
              <button
                key={jab.nama}
                onClick={() => onNavigateFormasi({ q: jab.nama })}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[var(--surface-alt)]"
              >
                <span className="truncate text-xs font-medium text-[var(--ink)]">{jab.nama}</span>
                <span className="tabular-nums shrink-0 text-xs font-semibold text-[var(--ink-muted)]">
                  {formatNumber(jab.kuota)} kuota ({formatNumber(jab.formasi)} lokasi)
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Dasar Hukum & Regulasi Resmi SSCASN */}
      {dasar_hukum?.length > 0 && (
        <section className="card-surface p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                Dasar Hukum &amp; Regulasi Resmi (SSCASN)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                Peraturan resmi dari endpoint dasar hukum BKN beserta dokumen PDF lampiran
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {dasar_hukum.map((grp) => (
              <div
                key={grp.event_id}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4"
              >
                <h3 className="text-xs font-bold text-[var(--accent)]">{grp.event_nama}</h3>
                <ul className="mt-3 space-y-2.5">
                  {grp.dasar_hukum.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex items-start justify-between gap-3 border-t border-[var(--border)] pt-2.5 first:border-t-0 first:pt-0 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink)]">{doc.nama}</div>
                        {doc.tentang && (
                          <div className="mt-0.5 text-[var(--ink-muted)]">{doc.tentang}</div>
                        )}
                        {doc.tanggal && (
                          <div className="tabular-nums mt-0.5 text-[var(--ink-subtle)]">
                            Tanggal: {doc.tanggal}
                          </div>
                        )}
                      </div>
                      {doc.pdf_url && (
                        <a
                          href={doc.pdf_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                        >
                          PDF
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
