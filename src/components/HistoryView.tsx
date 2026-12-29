import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { InspectionRecord } from '../types';
import { exportHistoryToExcel } from '../lib/excelExport';
import { formatLocalDateParts } from '../lib/storage';

interface HistoryViewProps {
  history: InspectionRecord[];
  onDeleteRecord: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onGoToCamera: () => void;
}

export function HistoryView({
  history,
  onDeleteRecord,
  onClearAll,
  onGoToCamera,
}: HistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OK' | 'NG'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [timeFrom, setTimeFrom] = useState('');
  const [timeTo, setTimeTo] = useState('');

  const [selectedRecord, setSelectedRecord] = useState<InspectionRecord | null>(null);
  const [showHeatmapInModal, setShowHeatmapInModal] = useState(true);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [exportNotice, setExportNotice] = useState('');

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (dateFrom && r.dateStr < dateFrom) return false;
      if (dateTo && r.dateStr > dateTo) return false;

      // Compare HH:mm (timeStr is HH:mm:ss)
      const recordHHMM = r.timeStr.slice(0, 5);
      if (timeFrom && recordHHMM < timeFrom) return false;
      if (timeTo && recordHHMM > timeTo) return false;

      if (!q) return true;
      return (
        r.partNumber.toLowerCase().includes(q) ||
        r.partName.toLowerCase().includes(q) ||
        r.customer.toLowerCase().includes(q) ||
        r.operator.toLowerCase().includes(q)
      );
    });
  }, [history, searchQuery, statusFilter, dateFrom, dateTo, timeFrom, timeTo]);

  const stats = useMemo(() => {
    const total = filteredRecords.length;
    const ok = filteredRecords.filter((r) => r.status === 'OK').length;
    const ng = total - ok;
    const passRate = total > 0 ? ((ok / total) * 100).toFixed(1) : '0.0';
    return { total, ok, ng, passRate };
  }, [filteredRecords]);

  function applyQuickDate(preset: 'today' | 'week' | 'all') {
    const now = new Date();
    const { dateStr: today } = formatLocalDateParts(now);
    if (preset === 'today') {
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === 'week') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setDateFrom(formatLocalDateParts(start).dateStr);
      setDateTo(today);
    } else {
      setDateFrom('');
      setDateTo('');
      setTimeFrom('');
      setTimeTo('');
    }
  }

  function resetFilters() {
    setSearchQuery('');
    setStatusFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setTimeFrom('');
    setTimeTo('');
  }

  function handleDownloadExcel() {
    if (filteredRecords.length === 0) return;
    const parts: string[] = [];
    if (dateFrom || dateTo) parts.push(`Date: ${dateFrom || 'Start'} to ${dateTo || 'Now'}`);
    if (timeFrom || timeTo) parts.push(`Time: ${timeFrom || '00:00'} to ${timeTo || '23:59'}`);
    if (statusFilter !== 'ALL') parts.push(`Status: ${statusFilter}`);
    if (searchQuery.trim()) parts.push(`Search: "${searchQuery.trim()}"`);

    const { filename, count } = exportHistoryToExcel(
      filteredRecords,
      parts.length > 0 ? parts.join(' | ') : 'All Records',
    );
    setExportNotice(`Downloaded ${filename} (${count} records).`);
    window.setTimeout(() => setExportNotice(''), 4000);
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Result History Check
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Open inspection log accessible to everyone. Filter by date and time, inspect side-by-side images, or export to Excel.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:text-red-700 bg-white border border-slate-300 hover:border-red-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Clear History
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={filteredRecords.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="mt-4 px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-sm">
          {exportNotice}
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Filtered Inspections</div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {stats.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs font-medium text-slate-500">OK (Pass)</div>
          <div className="text-2xl font-bold font-mono text-emerald-700 mt-1 tabular-nums">
            {stats.ok}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs font-medium text-slate-500">NG (Fail)</div>
          <div className="text-2xl font-bold font-mono text-red-700 mt-1 tabular-nums">
            {stats.ng}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Pass Rate</div>
          <div className="text-2xl font-bold font-mono text-[#0c1f44] mt-1 tabular-nums">
            {stats.passRate}%
          </div>
        </div>
      </div>

      {/* Date, Time & Status Filter Panel */}
      <section className="mt-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Search Part / Customer / Operator
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Part number, name, customer..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Date From</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Date To</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Time From</label>
            <input
              type="time"
              value={timeFrom}
              onChange={(e) => setTimeFrom(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Time To</label>
            <input
              type="time"
              value={timeTo}
              onChange={(e) => setTimeTo(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 bg-slate-100 rounded-lg text-xs">
              {(['ALL', 'OK', 'NG'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 font-semibold rounded-md transition-colors cursor-pointer ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status === 'ALL' ? 'All Results' : status}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => applyQuickDate('today')}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => applyQuickDate('week')}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => applyQuickDate('all')}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
            >
              All Time
            </button>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        </div>
      </section>

      {/* Records Table */}
      {history.length === 0 ? (
        <div className="mt-6 bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center">
          <h3 className="text-lg font-bold text-slate-900">No inspection history yet</h3>
          <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
            Run an inspection in the Camera Application and every OK or NG result will appear here with date, time, score, and image proof.
          </p>
          <button
            type="button"
            onClick={onGoToCamera}
            className="mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-[#0c1f44] hover:bg-[#132c5e] rounded-lg cursor-pointer"
          >
            Open Camera Application
          </button>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="mt-6 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No records match the selected date, time, or search filters.
        </div>
      ) : (
        <div className="mt-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap">Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Time</th>
                  <th className="py-3 px-4 whitespace-nowrap">Image</th>
                  <th className="py-3 px-4 whitespace-nowrap">Part Number</th>
                  <th className="py-3 px-4 whitespace-nowrap">Part Name</th>
                  <th className="py-3 px-4 whitespace-nowrap">Customer</th>
                  <th className="py-3 px-4 whitespace-nowrap">Result</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Score</th>
                  <th className="py-3 px-4 whitespace-nowrap">Operator</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                      {r.dateStr}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                      {r.timeStr}
                    </td>
                    <td className="py-2 px-4">
                      <button
                        type="button"
                        onClick={() => setSelectedRecord(r)}
                        className="block w-12 h-9 rounded overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer"
                      >
                        <img
                          src={r.capturedDataUrl}
                          alt={`${r.partNumber} capture`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {r.partNumber}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 max-w-[200px] truncate">
                      {r.partName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-[160px] truncate">
                      {r.customer}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-bold text-xs ${
                          r.status === 'OK' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {r.status === 'OK' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{r.status}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs whitespace-nowrap tabular-nums">
                      <span className="font-bold text-slate-900">{r.matchScore.toFixed(1)}%</span>
                      <span className="text-slate-400"> / {r.threshold}%</span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 max-w-[150px] truncate">
                      {r.operator}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(r)}
                          aria-label="Compare images"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteRecord(r.id)}
                          aria-label="Delete record"
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Side-by-side Detail Comparison Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedRecord(null);
          }}
        >
          <div className="w-full max-w-4xl bg-white rounded-xl overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-6 py-4 bg-[#0c1f44] text-white flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold font-mono flex items-center gap-2.5">
                  <span>{selectedRecord.partNumber}</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded font-sans font-bold ${
                      selectedRecord.status === 'OK'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-red-600 text-white'
                    }`}
                  >
                    {selectedRecord.status} · {selectedRecord.matchScore.toFixed(1)}%
                  </span>
                </h3>
                <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
                  {selectedRecord.dateStr} {selectedRecord.timeStr} · {selectedRecord.partName} ·{' '}
                  {selectedRecord.customer}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                aria-label="Close detail modal"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-600 mb-1.5">
                    Master Reference
                  </div>
                  <div className="aspect-[4/3] bg-slate-100 rounded-lg overflow-hidden border border-slate-200 flex items-center justify-center">
                    {selectedRecord.masterSnapshotUrl ? (
                      <img
                        src={selectedRecord.masterSnapshotUrl}
                        alt="Master reference"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">Master snapshot unavailable</span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-slate-600">Captured Frame</span>
                    {selectedRecord.heatmapDataUrl && (
                      <button
                        type="button"
                        onClick={() => setShowHeatmapInModal((v) => !v)}
                        className="text-xs font-medium text-[#132c5e] hover:underline cursor-pointer"
                      >
                        {showHeatmapInModal ? 'Hide Heatmap' : 'Show Heatmap'}
                      </button>
                    )}
                  </div>
                  <div className="relative aspect-[4/3] bg-slate-100 rounded-lg overflow-hidden border border-slate-200">
                    <img
                      src={selectedRecord.capturedDataUrl}
                      alt="Captured part"
                      className="w-full h-full object-cover"
                    />
                    {showHeatmapInModal && selectedRecord.heatmapDataUrl && (
                      <img
                        src={selectedRecord.heatmapDataUrl}
                        alt="Mismatch heatmap"
                        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500">Structure Score</span>
                  <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                    {selectedRecord.structureScore.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Edge Geometry</span>
                  <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                    {selectedRecord.edgeScore.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Color Distribution</span>
                  <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                    {selectedRecord.colorScore.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Operator · Source</span>
                  <div className="font-medium text-slate-900 mt-0.5 truncate">
                    {selectedRecord.operator} ·{' '}
                    {selectedRecord.source === 'camera' ? 'Camera' : 'Upload'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {showClearConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowClearConfirm(false);
          }}
        >
          <div className="w-full max-w-sm bg-white rounded-xl p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Clear All Inspection History?</h3>
            <p className="text-sm text-slate-600 mt-2">
              This permanently removes all {history.length} logged inspection records from this browser. Download an Excel backup first if needed.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onClearAll();
                  setShowClearConfirm(false);
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                Clear All
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
