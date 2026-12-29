import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { AppView, InspectionRecord, MasterSample } from '../types';
import { CameraAppIcon, HistoryCheckIcon, TeachingSampleIcon } from './PortalIcons';

interface HomeViewProps {
  masters: MasterSample[];
  history: InspectionRecord[];
  onNavigate: (view: AppView, selectedMasterId?: string) => void;
}

export function HomeView({ masters, history, onNavigate }: HomeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { masters: [], history: [] };
    return {
      masters: masters
        .filter(
          (m) =>
            m.partNumber.toLowerCase().includes(q) ||
            m.partName.toLowerCase().includes(q) ||
            m.customer.toLowerCase().includes(q),
        )
        .slice(0, 5),
      history: history
        .filter(
          (h) =>
            h.partNumber.toLowerCase().includes(q) ||
            h.partName.toLowerCase().includes(q) ||
            h.customer.toLowerCase().includes(q) ||
            h.status.toLowerCase().includes(q) ||
            h.dateStr.includes(q),
        )
        .slice(0, 4),
    };
  }, [searchQuery, masters, history]);

  const hasResults = searchResults.masters.length > 0 || searchResults.history.length > 0;
  const showDropdown = searchFocused && searchQuery.trim().length > 0;

  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* Top Navy Hero Banner matching attached Vision_Kamera PDF */}
      <div className="sangwan-hero-bg relative text-white pt-16 sm:pt-20 pb-36 sm:pb-44 px-4 sm:px-6">
        {/* Centered Bilingual Greeting */}
        <div className="max-w-3xl mx-auto text-center">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Hello User,
          </h1>
          <p className="text-xl sm:text-2xl font-normal text-slate-100 mt-1">
            안녕하세요, 사용자님
          </p>

          <p className="text-lg sm:text-2xl font-normal text-white mt-6 sm:mt-8 leading-snug">
            Welcome to Sangwan Vision Application
          </p>
          <p className="text-lg sm:text-2xl font-normal text-slate-100 mt-1 leading-snug">
            Sangwan 비전 애플리케이션에 오신 것을 환영합니다
          </p>
        </div>

        {/* Centered Translucent Search Bar */}
        <div className="max-w-3xl mx-auto mt-10 sm:mt-12 relative z-20">
          <div className="relative">
            <Search
              className="w-5 h-5 text-white/75 absolute left-5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
              placeholder="search"
              aria-label="Search master samples or inspection history"
              className="w-full h-12 sm:h-14 pl-13 pr-5 rounded-xl bg-white/40 hover:bg-white/45 focus:bg-white focus:text-slate-900 placeholder:text-white/90 focus:placeholder:text-slate-400 text-white text-base sm:text-lg transition-colors outline-none focus:ring-2 focus:ring-[#e6bd37]"
            />
          </div>

          {showDropdown && (
            <div className="absolute left-0 right-0 mt-2 bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xl overflow-hidden text-left">
              {!hasResults ? (
                <div className="px-5 py-4 text-sm text-slate-500">
                  No master samples or inspection records match &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {searchResults.masters.length > 0 && (
                    <div className="p-2">
                      <div className="px-3 py-1 text-xs font-semibold text-slate-500">
                        Master Samples
                      </div>
                      {searchResults.masters.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onMouseDown={() => onNavigate('camera', m.id)}
                          className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg hover:bg-slate-50 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={m.imageDataUrl}
                              alt={m.partName}
                              className="w-10 h-10 rounded object-cover border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate font-mono">
                                {m.partNumber}
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                {m.partName} · {m.customer}
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-medium text-[#132c5e] shrink-0">
                            Inspect
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.history.length > 0 && (
                    <div className="p-2">
                      <div className="px-3 py-1 text-xs font-semibold text-slate-500">
                        Inspection History
                      </div>
                      {searchResults.history.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onMouseDown={() => onNavigate('history')}
                          className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg hover:bg-slate-50 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 truncate">
                              <span className="font-mono font-semibold">{h.partNumber}</span>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="tabular-nums text-xs text-slate-600">
                                {h.dateStr} {h.timeStr}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 truncate">
                              {h.partName} · {h.customer}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-bold tabular-nums shrink-0 ${
                              h.status === 'OK' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {h.status} · {h.matchScore}%
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Overlapping White Shelf with 3 Signature Module Cards */}
      <main className="flex-1 flex flex-col justify-between bg-white px-4 sm:px-6">
        <div className="max-w-4xl w-full mx-auto -mt-24 sm:-mt-28 relative z-10 bg-white rounded-t-[28px] px-4 sm:px-7 pt-6 sm:pt-7 pb-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
            {/* Card 1: Teaching Master Sample */}
            <button
              type="button"
              onClick={() => onNavigate('teaching')}
              className="group bg-white border border-slate-400/70 hover:border-[#0c1f44] rounded-[2px] flex flex-col overflow-hidden text-center transition-all duration-200 hover:-translate-y-1 hover:shadow-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132c5e]"
            >
              <div className="flex-1 flex flex-col items-center justify-center px-5 pt-7 pb-6">
                <div className="transition-transform duration-200 group-hover:scale-105">
                  <TeachingSampleIcon className="w-28 h-28 sm:w-32 sm:h-32" />
                </div>
                <h2 className="mt-6 text-lg font-medium text-slate-900 leading-tight">
                  Teaching Master
                  <br />
                  Sample
                </h2>
                <p className="mt-2 text-xs text-slate-500 tabular-nums">
                  {masters.length} {masters.length === 1 ? 'sample' : 'samples'} saved
                </p>
              </div>
              <div className="h-6 bg-[#1b325f] group-hover:bg-[#0c1f44] transition-colors mt-auto mb-3 w-full" />
            </button>

            {/* Card 2: Camera Application */}
            <button
              type="button"
              onClick={() => onNavigate('camera')}
              className="group bg-white border border-slate-400/70 hover:border-[#0c1f44] rounded-[2px] flex flex-col overflow-hidden text-center transition-all duration-200 hover:-translate-y-1 hover:shadow-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132c5e]"
            >
              <div className="flex-1 flex flex-col items-center justify-center px-5 pt-7 pb-6">
                <div className="transition-transform duration-200 group-hover:scale-105">
                  <CameraAppIcon className="w-28 h-28 sm:w-32 sm:h-32" />
                </div>
                <h2 className="mt-6 text-lg font-medium text-slate-900 leading-tight">
                  Camera
                  <br />
                  Application
                </h2>
                <p className="mt-2 text-xs text-slate-500">Real-time OK / NG check</p>
              </div>
              <div className="h-6 bg-[#1b325f] group-hover:bg-[#0c1f44] transition-colors mt-auto mb-3 w-full" />
            </button>

            {/* Card 3: Result History Check */}
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="group bg-white border border-slate-400/70 hover:border-[#0c1f44] rounded-[2px] flex flex-col overflow-hidden text-center transition-all duration-200 hover:-translate-y-1 hover:shadow-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132c5e]"
            >
              <div className="flex-1 flex flex-col items-center justify-center px-5 pt-7 pb-6">
                <div className="transition-transform duration-200 group-hover:scale-105">
                  <HistoryCheckIcon className="w-28 h-28 sm:w-32 sm:h-32" />
                </div>
                <h2 className="mt-6 text-lg font-medium text-slate-900 leading-tight">
                  Result History
                  <br />
                  Check
                </h2>
                <p className="mt-2 text-xs text-slate-500 tabular-nums">
                  {history.length} {history.length === 1 ? 'record' : 'records'} logged
                </p>
              </div>
              <div className="h-6 bg-[#1b325f] group-hover:bg-[#0c1f44] transition-colors mt-auto mb-3 w-full" />
            </button>
          </div>
        </div>

        {/* Quiet Footer matching attached PDF */}
        <footer className="max-w-7xl w-full mx-auto py-5 px-2 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-slate-600">
          <span>Developed by: Innovation Department</span>
          <span className="text-xs text-slate-400">
            Open access — no login required to teach samples, inspect, or download Excel history
          </span>
        </footer>
      </main>
    </div>
  );
}
