/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import type { AppView, InspectionRecord, MasterSample, VoiceSettings } from './types';
import {
  addHistoryRecord,
  clearAllHistory,
  deleteHistoryRecord,
  deleteMaster,
  getAllHistory,
  getAllMasters,
  loadVoiceSettings,
  saveMaster,
  saveVoiceSettings,
} from './lib/storage';
import { TopNav } from './components/TopNav';
import { HomeView } from './components/HomeView';
import { TeachingMasterView } from './components/TeachingMasterView';
import { CameraInspectionView } from './components/CameraInspectionView';
import { HistoryView } from './components/HistoryView';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [masters, setMasters] = useState<MasterSample[]>([]);
  const [history, setHistory] = useState<InspectionRecord[]>([]);
  const [selectedMasterId, setSelectedMasterId] = useState<string | undefined>(undefined);
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(() => loadVoiceSettings());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([getAllMasters(), getAllHistory()]).then(([m, h]) => {
      if (!active) return;
      setMasters(m);
      setHistory(h);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleNavigate = useCallback((nextView: AppView, masterId?: string) => {
    if (masterId) {
      setSelectedMasterId(masterId);
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleUpdateVoiceSettings = useCallback((next: VoiceSettings) => {
    setVoiceSettings(next);
    saveVoiceSettings(next);
  }, []);

  const handleSaveMaster = useCallback(async (sample: MasterSample) => {
    setMasters((prev) => {
      const next = prev.filter((item) => item.id !== sample.id);
      next.unshift(sample);
      return next;
    });
    try {
      await saveMaster(sample);
    } catch {
      // Keep sample active in current session even if browser storage is restricted
    }
  }, []);

  const handleDeleteMaster = useCallback(
    async (id: string) => {
      setMasters((prev) => {
        const updated = prev.filter((item) => item.id !== id);
        if (selectedMasterId === id) {
          setSelectedMasterId(updated[0]?.id);
        }
        return updated;
      });
      try {
        await deleteMaster(id);
      } catch {
        // Ignore storage errors during delete
      }
    },
    [selectedMasterId],
  );

  const handleRecordSaved = useCallback(async (record: InspectionRecord) => {
    await addHistoryRecord(record);
    setHistory((prev) => [record, ...prev]);
  }, []);

  const handleDeleteHistoryRecord = useCallback(async (id: string) => {
    await deleteHistoryRecord(id);
    setHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleClearAllHistory = useCallback(async () => {
    await clearAllHistory();
    setHistory([]);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0c1f44] text-white">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-white/30 border-t-[#e6bd37] rounded-full animate-spin mx-auto" />
          <p className="mt-3 text-sm text-slate-200">Loading Sangwan Vision Application...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {view === 'home' ? (
        <HomeView
          masters={masters}
          history={history}
          onNavigate={handleNavigate}
        />
      ) : (
        <>
          <TopNav
            currentView={view}
            onNavigate={(next) => handleNavigate(next)}
          />
          <div className="flex-1">
            {view === 'teaching' && (
              <TeachingMasterView
                masters={masters}
                onSaveMaster={handleSaveMaster}
                onDeleteMaster={handleDeleteMaster}
                onInspectMaster={(id) => handleNavigate('camera', id)}
              />
            )}
            {view === 'camera' && (
              <CameraInspectionView
                masters={masters}
                initialMasterId={selectedMasterId}
                voiceSettings={voiceSettings}
                onUpdateVoiceSettings={handleUpdateVoiceSettings}
                onRecordSaved={handleRecordSaved}
                onGoToTeaching={() => handleNavigate('teaching')}
              />
            )}
            {view === 'history' && (
              <HistoryView
                history={history}
                onDeleteRecord={handleDeleteHistoryRecord}
                onClearAll={handleClearAllHistory}
                onGoToCamera={() => handleNavigate('camera')}
              />
            )}
          </div>
          <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 text-xs text-slate-500 border-t border-slate-200 mt-10 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>Developed by: Innovation Department</span>
            <span>Sangwan Vision Application</span>
          </footer>
        </>
      )}
    </div>
  );
}
