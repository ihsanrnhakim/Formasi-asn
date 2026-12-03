import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Building2, Search } from 'lucide-react';
import OverviewView from './components/OverviewView';
import InstansiView from './components/InstansiView';
import FormasiView from './components/FormasiView';
import { formatDateTime } from './utils/format';

function readInitialUrlState() {
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get('tab');
  const tab = rawTab === 'instansi' || rawTab === 'formasi' ? rawTab : 'overview';
  const instansiStatus = params.get('status') || 'all';
  return { tab, instansiStatus };
}

export default function App() {
  const [initialState] = useState(readInitialUrlState);
  const [tab, setTab] = useState(initialState.tab);
  const [overview, setOverview] = useState(null);
  const [filterOptions, setFilterOptions] = useState(null);
  const [instansiInitialStatus, setInstansiInitialStatus] = useState(initialState.instansiStatus);
  const [formasiPatch, setFormasiPatch] = useState(null);

  useEffect(() => {
    fetch('/api/overview')
      .then((r) => r.json())
      .then(setOverview)
      .catch(() => {});

    fetch('/api/filters')
      .then((r) => r.json())
      .then(setFilterOptions)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = readInitialUrlState();
      setTab(next.tab);
      setInstansiInitialStatus(next.instansiStatus);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncTabUrl = useCallback((nextTab, extraParams = {}) => {
    const params = new URLSearchParams();
    if (nextTab !== 'overview') {
      params.set('tab', nextTab);
    }
    for (const [k, v] of Object.entries(extraParams)) {
      if (v && v !== 'all') {
        params.set(k, String(v));
      }
    }
    const qs = params.toString();
    const target = qs ? `?${qs}` : window.location.pathname;
    window.history.pushState(null, '', target);
  }, []);

  const handleSelectOverview = useCallback(() => {
    setTab('overview');
    syncTabUrl('overview');
  }, [syncTabUrl]);

  const handleNavigateFormasi = useCallback(
    (patch) => {
      const nextPatch = patch || {};
      setFormasiPatch(nextPatch);
      setTab('formasi');
      syncTabUrl('formasi', nextPatch);
      window.scrollTo({ top: 0 });
    },
    [syncTabUrl]
  );

  const handleNavigateInstansi = useCallback(
    (status = 'all') => {
      setInstansiInitialStatus(status);
      setTab('instansi');
      syncTabUrl('instansi', status !== 'all' ? { status } : {});
      window.scrollTo({ top: 0 });
    },
    [syncTabUrl]
  );

  const clearPatch = useCallback(() => {
    setFormasiPatch(null);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      {/* Solid Civic Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3.5">
            <div
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-xs font-bold tracking-tight text-[var(--accent-ink)]"
            >
              ASN
            </div>
            <div>
              <span className="font-display block text-xl font-bold leading-tight text-[var(--ink)]">
                FormasiASN 2026
              </span>
              <span className="block text-xs text-[var(--ink-muted)]">
                Direktori Formasi SSCASN &amp; Portal Instansi
              </span>
            </div>
          </div>

          <nav aria-label="Navigasi utama" className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg)] p-1">
            <button
              onClick={handleSelectOverview}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                tab === 'overview'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--ink)]'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Ringkasan
            </button>
            <button
              onClick={() => handleNavigateInstansi('all')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                tab === 'instansi'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--ink)]'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Direktori Instansi
            </button>
            <button
              onClick={() => handleNavigateFormasi({})}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                tab === 'formasi'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--ink)]'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              Cari Formasi
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6">
        {tab === 'overview' && (
          <OverviewView
            overview={overview}
            onNavigateFormasi={handleNavigateFormasi}
            onNavigateInstansi={handleNavigateInstansi}
          />
        )}
        {tab === 'instansi' && (
          <InstansiView
            initialStatus={instansiInitialStatus}
            onExploreFormasi={handleNavigateFormasi}
          />
        )}
        {tab === 'formasi' && (
          <FormasiView
            filterOptions={filterOptions}
            initialFilterPatch={formasiPatch}
            onClearPatch={clearPatch}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-[var(--border)] bg-[var(--surface)] py-5 text-xs text-[var(--ink-muted)]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 sm:flex-row sm:items-center sm:px-6">
          <span>Sumber data: API Resmi SSCASN BKN, Statistik Pelamar BKN, dan 51 Portal Resmi Instansi</span>
          <span className="tabular-nums">Pembaruan terakhir: {formatDateTime(overview?.meta?.scraped_at)}</span>
        </div>
      </footer>
    </div>
  );
}
