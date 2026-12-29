import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  FlipHorizontal,
  Grid3x3,
  Layers,
  Pause,
  Play,
  ScanLine,
  Upload,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type {
  InspectionRecord,
  MasterSample,
  MatchMetrics,
  VoiceSettings,
} from '../types';
import { compareFrameToMaster, loadImageElement } from '../lib/visionEngine';
import { formatLocalDateParts } from '../lib/storage';
import { announceInspectionResult } from '../lib/voiceAudio';

interface CameraInspectionViewProps {
  masters: MasterSample[];
  initialMasterId?: string;
  voiceSettings: VoiceSettings;
  onUpdateVoiceSettings: (next: VoiceSettings) => void;
  onRecordSaved: (record: InspectionRecord) => Promise<void>;
  onGoToTeaching: () => void;
}

interface LiveResult {
  status: 'OK' | 'NG';
  metrics: MatchMetrics;
  timestamp: string;
  dateStr: string;
  timeStr: string;
  thresholdUsed: number;
  partNumber: string;
}

export function CameraInspectionView({
  masters,
  initialMasterId,
  voiceSettings,
  onUpdateVoiceSettings,
  onRecordSaved,
  onGoToTeaching,
}: CameraInspectionViewProps) {
  const [selectedMasterId, setSelectedMasterId] = useState<string>(
    initialMasterId || masters[0]?.id || '',
  );
  const [sourceMode, setSourceMode] = useState<'camera' | 'upload'>('camera');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [mirror, setMirror] = useState(false);

  // Uploaded test image state
  const [uploadedTestUrl, setUploadedTestUrl] = useState<string>('');
  const testImageRef = useRef<HTMLImageElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  // Overlay controls
  const [showCrosshair, setShowCrosshair] = useState(true);
  const [ghostOpacity, setGhostOpacity] = useState(25);
  const [showHeatmap, setShowHeatmap] = useState(true);

  // Inspection controls
  const [thresholdOverride, setThresholdOverride] = useState<number>(80);
  const [autoInspect, setAutoInspect] = useState(false);
  const [autoIntervalMs, setAutoIntervalMs] = useState(1500);
  const [isInspecting, setIsInspecting] = useState(false);
  const [lastResult, setLastResult] = useState<LiveResult | null>(null);
  const [sessionStats, setSessionStats] = useState({ total: 0, ok: 0, ng: 0 });
  const [recentSessionLogs, setRecentSessionLogs] = useState<InspectionRecord[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const masterImgCacheRef = useRef<{ url: string; img: HTMLImageElement } | null>(null);
  const inspectingRef = useRef(false);

  const selectedMaster = useMemo(
    () => masters.find((m) => m.id === selectedMasterId) || masters[0] || null,
    [masters, selectedMasterId],
  );

  // Sync initialMasterId when navigated from Home search or Teaching card
  useEffect(() => {
    if (initialMasterId && masters.some((m) => m.id === initialMasterId)) {
      setSelectedMasterId(initialMasterId);
    } else if (!selectedMasterId && masters.length > 0) {
      setSelectedMasterId(masters[0].id);
    }
  }, [initialMasterId, masters, selectedMasterId]);

  // Reset threshold to selected master's default when switching parts
  useEffect(() => {
    if (selectedMaster) {
      setThresholdOverride(selectedMaster.threshold);
      setLastResult(null);
      loadImageElement(selectedMaster.imageDataUrl)
        .then((img) => {
          masterImgCacheRef.current = { url: selectedMaster.imageDataUrl, img };
        })
        .catch(() => {
          masterImgCacheRef.current = null;
        });
    }
  }, [selectedMaster]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setAutoInspect(false);
  }, []);

  const startCamera = useCallback(
    async (deviceId?: string) => {
      setCameraError('');
      stopCamera();

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Your browser does not support camera access. Switch to Upload Test Image to run inspections.',
        );
        return;
      }

      try {
        const videoConstraints: MediaTrackConstraints = deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });
        streamRef.current = stream;
        setCameraActive(true);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        // Refresh camera list after permission is granted
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
        setDevices(videoInputs);
        const activeTrack = stream.getVideoTracks()[0];
        const trackDeviceId = activeTrack?.getSettings()?.deviceId;
        if (trackDeviceId) {
          setSelectedDeviceId(trackDeviceId);
        }
      } catch {
        setCameraError(
          'Camera permission denied or no camera detected. You can switch to "Upload Test Image" mode to inspect photos immediately.',
        );
        setCameraActive(false);
      }
    },
    [stopCamera],
  );

  // Stop camera cleanly on unmount or switching to upload mode
  useEffect(() => {
    if (sourceMode === 'upload') {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [sourceMode, stopCamera]);

  const runInspection = useCallback(
    async (saveLog = true) => {
      if (!selectedMaster || inspectingRef.current) return;

      let probe: HTMLVideoElement | HTMLImageElement | null = null;
      let mirrorProbe = false;

      if (sourceMode === 'camera') {
        if (!videoRef.current || !cameraActive || !videoRef.current.videoWidth) {
          return;
        }
        probe = videoRef.current;
        mirrorProbe = mirror;
      } else {
        if (!testImageRef.current || !uploadedTestUrl) {
          return;
        }
        probe = testImageRef.current;
        mirrorProbe = false;
      }

      inspectingRef.current = true;
      setIsInspecting(true);

      try {
        const masterImg =
          masterImgCacheRef.current?.url === selectedMaster.imageDataUrl
            ? masterImgCacheRef.current.img
            : await loadImageElement(selectedMaster.imageDataUrl);
        masterImgCacheRef.current = { url: selectedMaster.imageDataUrl, img: masterImg };

        const metrics = await compareFrameToMaster(masterImg, probe, mirrorProbe);
        const status: 'OK' | 'NG' = metrics.overallScore >= thresholdOverride ? 'OK' : 'NG';
        const now = new Date();
        const { dateStr, timeStr } = formatLocalDateParts(now);

        setLastResult({
          status,
          metrics,
          timestamp: now.toISOString(),
          dateStr,
          timeStr,
          thresholdUsed: thresholdOverride,
          partNumber: selectedMaster.partNumber,
        });

        announceInspectionResult(status, voiceSettings);

        if (saveLog) {
          const record: InspectionRecord = {
            id: crypto.randomUUID(),
            timestamp: now.toISOString(),
            dateStr,
            timeStr,
            masterId: selectedMaster.id,
            partNumber: selectedMaster.partNumber,
            partName: selectedMaster.partName,
            customer: selectedMaster.customer,
            status,
            matchScore: metrics.overallScore,
            threshold: thresholdOverride,
            structureScore: metrics.structureScore,
            edgeScore: metrics.edgeScore,
            colorScore: metrics.colorScore,
            operator: 'Operator',
            source: sourceMode,
            capturedDataUrl: metrics.capturedDataUrl,
            masterSnapshotUrl: selectedMaster.imageDataUrl,
            heatmapDataUrl: metrics.heatmapDataUrl,
          };
          await onRecordSaved(record);
          setSessionStats((prev) => ({
            total: prev.total + 1,
            ok: prev.ok + (status === 'OK' ? 1 : 0),
            ng: prev.ng + (status === 'NG' ? 1 : 0),
          }));
          setRecentSessionLogs((prev) => [record, ...prev].slice(0, 6));
        }
      } catch {
        // Ignore transient video frame read errors
      } finally {
        inspectingRef.current = false;
        setIsInspecting(false);
      }
    },
    [
      selectedMaster,
      sourceMode,
      cameraActive,
      mirror,
      uploadedTestUrl,
      thresholdOverride,
      voiceSettings,
      onRecordSaved,
    ],
  );

  // Auto-inspection interval timer
  useEffect(() => {
    if (!autoInspect || !cameraActive || sourceMode !== 'camera' || !selectedMaster) return;
    const id = window.setInterval(() => {
      void runInspection(true);
    }, autoIntervalMs);
    return () => window.clearInterval(id);
  }, [autoInspect, cameraActive, sourceMode, selectedMaster, autoIntervalMs, runInspection]);

  // Keyboard shortcut: Spacebar triggers instant manual inspection (foot-pedal friendly)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        void runInspection(true);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [runInspection]);

  function handleUploadTestImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedTestUrl(String(reader.result));
      setLastResult(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  const passRate =
    sessionStats.total > 0 ? ((sessionStats.ok / sessionStats.total) * 100).toFixed(1) : '0.0';

  if (masters.length === 0) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12">
          <Camera className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <h1 className="text-2xl font-bold text-slate-900">No Master Sample Available</h1>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
            Add at least one master picture with its part number in Teaching Master Sample before running camera inspections.
          </p>
          <button
            type="button"
            onClick={onGoToTeaching}
            className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#0c1f44] hover:bg-[#132c5e] rounded-lg transition-colors cursor-pointer"
          >
            Go to Teaching Master Sample
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Camera Application</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Real-time visual matching against master sample part numbers with OK / NG voice alerts.
          </p>
        </div>

        {/* Source Switch & Part Selector */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setSourceMode('camera')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                sourceMode === 'camera'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Live Camera
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('upload')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                sourceMode === 'upload'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Upload Test Image
            </button>
          </div>

          <select
            aria-label="Select master sample part number"
            value={selectedMaster?.id || ''}
            onChange={(e) => setSelectedMasterId(e.target.value)}
            className="px-3.5 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e] min-w-[240px]"
          >
            {masters.map((m) => (
              <option key={m.id} value={m.id}>
                {m.partNumber} — {m.partName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Camera / Test Viewport (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Viewport Frame */}
          <div
            className={`relative aspect-[4/3] w-full bg-slate-950 rounded-xl overflow-hidden border-4 transition-colors ${
              !lastResult
                ? 'border-slate-800'
                : lastResult.status === 'OK'
                  ? 'border-emerald-500'
                  : 'border-red-500'
            }`}
          >
            {sourceMode === 'camera' ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${mirror ? '-scale-x-100' : ''} ${
                    cameraActive ? 'block' : 'hidden'
                  }`}
                />
                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-white bg-slate-900">
                    <CameraOff className="w-12 h-12 text-slate-500 mb-3" />
                    <h2 className="text-lg font-semibold">Camera feed is off</h2>
                    <p className="text-sm text-slate-400 mt-1 max-w-md">
                      {cameraError ||
                        'Click Start Camera to connect your webcam or USB inspection camera, or switch to Upload Test Image.'}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => void startCamera(selectedDeviceId || undefined)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#f47a20] hover:bg-[#e06a14] rounded-lg transition-colors cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Start Camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSourceMode('upload')}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-200 bg-white/10 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Use Test Image</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-slate-900 relative">
                {uploadedTestUrl ? (
                  <img
                    ref={testImageRef}
                    src={uploadedTestUrl}
                    alt="Uploaded test part"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center px-6 text-white">
                    <Upload className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                    <h2 className="text-lg font-semibold">Upload a part photo to match</h2>
                    <p className="text-sm text-slate-400 mt-1 max-w-md">
                      Compare any captured photo against{' '}
                      <span className="font-mono text-white">{selectedMaster?.partNumber}</span>.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => uploadInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#f47a20] hover:bg-[#e06a14] rounded-lg transition-colors cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Choose Test Photo</span>
                      </button>
                      {selectedMaster && (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedTestUrl(selectedMaster.imageDataUrl);
                            setLastResult(null);
                          }}
                          className="px-4 py-2.5 text-sm font-medium text-slate-200 bg-white/10 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
                        >
                          Test With Master Copy
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadTestImage}
                  className="hidden"
                />
              </div>
            )}

            {/* Master Ghost Alignment Overlay */}
            {selectedMaster &&
              ghostOpacity > 0 &&
              ((sourceMode === 'camera' && cameraActive) ||
                (sourceMode === 'upload' && uploadedTestUrl)) && (
                <img
                  src={selectedMaster.imageDataUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
                  style={{ opacity: ghostOpacity / 100 }}
                />
              )}

            {/* Difference Heatmap Overlay */}
            {showHeatmap &&
              lastResult?.metrics.heatmapDataUrl &&
              ((sourceMode === 'camera' && cameraActive) ||
                (sourceMode === 'upload' && uploadedTestUrl)) && (
                <img
                  src={lastResult.metrics.heatmapDataUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
                />
              )}

            {/* Alignment Crosshair Grid */}
            {showCrosshair &&
              ((sourceMode === 'camera' && cameraActive) ||
                (sourceMode === 'upload' && uploadedTestUrl)) && (
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 400 300"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <rect
                    x="24"
                    y="20"
                    width="352"
                    height="260"
                    fill="none"
                    stroke="rgba(255,255,255,0.4)"
                    strokeWidth="1.2"
                    strokeDasharray="8 6"
                  />
                  <line
                    x1="200"
                    y1="20"
                    x2="200"
                    y2="280"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="1"
                  />
                  <line
                    x1="24"
                    y1="150"
                    x2="376"
                    y2="150"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="1"
                  />
                </svg>
              )}

            {/* Floating Result Verdict Overlay (large, high-visibility OK / NG sign) */}
            {lastResult && (
              <div
                className={`absolute top-4 left-4 px-5 sm:px-7 py-3.5 sm:py-4 rounded-2xl border-4 border-white/90 flex items-center gap-3.5 sm:gap-4 shadow-2xl ${
                  lastResult.status === 'OK'
                    ? 'bg-emerald-600/95 text-white'
                    : 'bg-red-600/95 text-white'
                }`}
              >
                {lastResult.status === 'OK' ? (
                  <CheckCircle2 className="w-12 h-12 sm:w-16 sm:h-16 shrink-0" strokeWidth={2.5} />
                ) : (
                  <XCircle className="w-12 h-12 sm:w-16 sm:h-16 shrink-0" strokeWidth={2.5} />
                )}
                <div className="leading-none">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-4xl sm:text-6xl font-black tracking-tight tabular-nums">
                      {lastResult.status}
                    </span>
                    <span className="text-base sm:text-xl font-bold uppercase opacity-95">
                      {lastResult.status === 'OK' ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  <div className="text-xs sm:text-sm font-mono font-semibold opacity-95 mt-1.5 tabular-nums">
                    Match {lastResult.metrics.overallScore}% (min {lastResult.thresholdUsed}%)
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Primary Action & Camera Controls Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {sourceMode === 'camera' ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      cameraActive ? stopCamera() : void startCamera(selectedDeviceId || undefined)
                    }
                    className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                      cameraActive
                        ? 'bg-slate-200 text-slate-900 hover:bg-slate-300'
                        : 'bg-[#f47a20] text-white hover:bg-[#e06a14]'
                    }`}
                  >
                    {cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                    <span>{cameraActive ? 'Stop Camera' : 'Start Camera'}</span>
                  </button>

                  {devices.length > 1 && (
                    <select
                      aria-label="Select camera device"
                      value={selectedDeviceId}
                      onChange={(e) => {
                        setSelectedDeviceId(e.target.value);
                        if (cameraActive) {
                          void startCamera(e.target.value);
                        }
                      }}
                      className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg max-w-[180px] truncate"
                    >
                      {devices.map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Camera ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => setAutoInspect((v) => !v)}
                    disabled={!cameraActive}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      autoInspect
                        ? 'bg-amber-600 text-white hover:bg-amber-700'
                        : 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {autoInspect ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>{autoInspect ? 'Pause Auto' : 'Auto Inspect'}</span>
                  </button>

                  <select
                    aria-label="Auto inspection interval"
                    value={autoIntervalMs}
                    onChange={(e) => setAutoIntervalMs(Number(e.target.value))}
                    className="px-3 py-2.5 text-xs font-mono font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
                  >
                    <option value={500}>0.5s</option>
                    <option value={1000}>1s</option>
                    <option value={1500}>1.5s</option>
                    <option value={2000}>2s</option>
                    <option value={3000}>3s</option>
                    <option value={5000}>5s</option>
                    <option value={10000}>10s</option>
                    <option value={15000}>15s</option>
                    <option value={20000}>20s</option>
                    <option value={30000}>30s</option>
                    <option value={45000}>45s</option>
                    <option value={60000}>1 min</option>
                    <option value={120000}>2 min</option>
                    <option value={180000}>3 min</option>
                    <option value={300000}>5 min</option>
                    <option value={420000}>7 min</option>
                    <option value={600000}>10 min</option>
                  </select>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploadedTestUrl ? 'Replace Test Photo' : 'Upload Test Photo'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => void runInspection(true)}
              disabled={
                isInspecting ||
                (sourceMode === 'camera' ? !cameraActive : !uploadedTestUrl)
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#0c1f44] hover:bg-[#132c5e] disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
            >
              <ScanLine className="w-4 h-4" />
              <span>{isInspecting ? 'Matching...' : 'Inspect Now (Space)'}</span>
            </button>
          </div>

          {/* Overlay Tuning Strip */}
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setShowCrosshair((v) => !v)}
                className={`inline-flex items-center gap-1.5 font-medium cursor-pointer ${
                  showCrosshair ? 'text-[#0c1f44]' : 'text-slate-500'
                }`}
              >
                <Grid3x3 className="w-4 h-4" />
                <span>Guide Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setShowHeatmap((v) => !v)}
                className={`inline-flex items-center gap-1.5 font-medium cursor-pointer ${
                  showHeatmap ? 'text-red-700' : 'text-slate-500'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Mismatch Heatmap</span>
              </button>
              {sourceMode === 'camera' && (
                <button
                  type="button"
                  onClick={() => setMirror((v) => !v)}
                  className={`inline-flex items-center gap-1.5 font-medium cursor-pointer ${
                    mirror ? 'text-[#0c1f44]' : 'text-slate-500'
                  }`}
                >
                  <FlipHorizontal className="w-4 h-4" />
                  <span>Mirror</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 min-w-[200px]">
              <span className="text-slate-600 font-medium whitespace-nowrap">
                Master Ghost Overlay
              </span>
              <input
                type="range"
                min={0}
                max={65}
                value={ghostOpacity}
                onChange={(e) => setGhostOpacity(Number(e.target.value))}
                className="flex-1 accent-[#0c1f44]"
              />
              <span className="font-mono text-slate-700 w-9 text-right tabular-nums">
                {ghostOpacity}%
              </span>
            </div>
          </div>
        </div>

        {/* Right: Master Reference, Verdict, Voice & Shift Stats (4 cols) */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Active Verdict Card */}
          <div
            className={`rounded-xl border-2 p-5 transition-colors ${
              !lastResult
                ? 'bg-white border-slate-200'
                : lastResult.status === 'OK'
                  ? 'bg-emerald-50 border-emerald-500'
                  : 'bg-red-50 border-red-500'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">Inspection Result</span>
              {lastResult && (
                <span className="text-xs font-mono text-slate-600 tabular-nums">
                  {lastResult.timeStr}
                </span>
              )}
            </div>

            {!lastResult ? (
              <div className="py-6 text-center">
                <p className="text-3xl font-bold text-slate-400 tracking-tight">Ready</p>
                <p className="text-xs text-slate-500 mt-1">
                  Start the camera or upload a photo, then press Inspect Now.
                </p>
              </div>
            ) : (
              <div className="mt-3">
                <div
                  className={`rounded-xl py-5 px-4 flex flex-col items-center justify-center text-center text-white shadow-inner ${
                    lastResult.status === 'OK' ? 'bg-emerald-600' : 'bg-red-600'
                  }`}
                >
                  <div className="flex items-center justify-center gap-3">
                    {lastResult.status === 'OK' ? (
                      <CheckCircle2 className="w-14 h-14 shrink-0" strokeWidth={2.5} />
                    ) : (
                      <XCircle className="w-14 h-14 shrink-0" strokeWidth={2.5} />
                    )}
                    <div className="text-7xl font-black tracking-tight leading-none">
                      {lastResult.status}
                    </div>
                  </div>
                  <div className="text-base font-bold mt-2 tracking-wide">
                    {lastResult.status === 'OK' ? 'PASS — Matches Master' : 'NG — Mismatch Detected'}
                  </div>
                </div>

                {/* Numeric Match Breakdown */}
                <div className="mt-4 pt-4 border-t border-slate-900/10 space-y-2.5">
                  <ScoreRow
                    label="Overall Match"
                    value={lastResult.metrics.overallScore}
                    threshold={lastResult.thresholdUsed}
                    highlight
                  />
                  <ScoreRow label="Structure (NCC)" value={lastResult.metrics.structureScore} />
                  <ScoreRow label="Edge Geometry" value={lastResult.metrics.edgeScore} />
                  <ScoreRow label="Color Distribution" value={lastResult.metrics.colorScore} />
                </div>
              </div>
            )}
          </div>

          {/* Reference Master Picture Card */}
          {selectedMaster && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">Master Reference</div>
                  <div className="text-sm font-bold font-mono text-slate-900 truncate">
                    {selectedMaster.partNumber}
                  </div>
                </div>
                <span className="text-xs text-slate-500 truncate max-w-[140px]">
                  {selectedMaster.customer}
                </span>
              </div>
              <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                <img
                  src={selectedMaster.imageDataUrl}
                  alt={`Master reference ${selectedMaster.partNumber}`}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="p-4 space-y-3">
                <div className="text-xs text-slate-700 font-medium">{selectedMaster.partName}</div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-600">OK Threshold</span>
                    <span className="font-mono font-bold text-[#0c1f44] tabular-nums">
                      {thresholdOverride}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={98}
                    value={thresholdOverride}
                    onChange={(e) => setThresholdOverride(Number(e.target.value))}
                    className="w-full accent-[#0c1f44]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Voice Alert Settings (OK / NG) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                {voiceSettings.enabled ? (
                  <Volume2 className="w-4 h-4 text-[#0c1f44]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
                <span>Voice Alert (OK / NG)</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateVoiceSettings({ ...voiceSettings, enabled: !voiceSettings.enabled })
                }
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  voiceSettings.enabled
                    ? 'bg-[#0c1f44] text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {voiceSettings.enabled ? 'On' : 'Muted'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => onUpdateVoiceSettings({ ...voiceSettings, language: 'en' })}
                className={`py-1.5 font-medium rounded-md cursor-pointer ${
                  voiceSettings.language === 'en'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                English (OK / NG)
              </button>
              <button
                type="button"
                onClick={() => onUpdateVoiceSettings({ ...voiceSettings, language: 'ko' })}
                className={`py-1.5 font-medium rounded-md cursor-pointer ${
                  voiceSettings.language === 'ko'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                한국어 (양품 / 불량)
              </button>
            </div>

            <div className="flex items-center gap-2.5 text-xs">
              <span className="text-slate-600">Volume</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(voiceSettings.volume * 100)}
                onChange={(e) =>
                  onUpdateVoiceSettings({
                    ...voiceSettings,
                    volume: Number(e.target.value) / 100,
                  })
                }
                className="flex-1 accent-[#0c1f44]"
              />
              <span className="font-mono text-slate-700 w-9 text-right tabular-nums">
                {Math.round(voiceSettings.volume * 100)}%
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => announceInspectionResult('OK', voiceSettings)}
                className="py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
              >
                Test Voice: OK
              </button>
              <button
                type="button"
                onClick={() => announceInspectionResult('NG', voiceSettings)}
                className="py-1.5 text-xs font-semibold text-red-800 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
              >
                Test Voice: NG
              </button>
            </div>
          </div>

          {/* Session Counter Strip */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-900">Current Session</span>
              <button
                type="button"
                onClick={() => {
                  setSessionStats({ total: 0, ok: 0, ng: 0 });
                  setRecentSessionLogs([]);
                }}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Reset
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <div>
                <div className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                  {sessionStats.total}
                </div>
                <div className="text-[11px] text-slate-500">Total</div>
              </div>
              <div>
                <div className="text-lg font-bold font-mono text-emerald-700 tabular-nums">
                  {sessionStats.ok}
                </div>
                <div className="text-[11px] text-slate-500">OK</div>
              </div>
              <div>
                <div className="text-lg font-bold font-mono text-red-700 tabular-nums">
                  {sessionStats.ng}
                </div>
                <div className="text-[11px] text-slate-500">NG</div>
              </div>
              <div>
                <div className="text-lg font-bold font-mono text-[#0c1f44] tabular-nums">
                  {passRate}%
                </div>
                <div className="text-[11px] text-slate-500">Pass Rate</div>
              </div>
            </div>

            {recentSessionLogs.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5">
                {recentSessionLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between text-xs py-1 gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={log.capturedDataUrl}
                        alt=""
                        className="w-7 h-5 rounded object-cover border border-slate-200 shrink-0"
                      />
                      <span className="font-mono text-slate-600 tabular-nums">{log.timeStr}</span>
                      <span className="text-slate-900 truncate font-mono">{log.partNumber}</span>
                    </div>
                    <span
                      className={`font-bold font-mono tabular-nums shrink-0 ${
                        log.status === 'OK' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {log.status} · {log.matchScore}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}

function ScoreRow({
  label,
  value,
  threshold,
  highlight = false,
}: {
  label: string;
  value: number;
  threshold?: number;
  highlight?: boolean;
}) {
  const passed = threshold !== undefined ? value >= threshold : undefined;
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className={highlight ? 'font-semibold text-slate-900' : 'text-slate-600'}>
          {label}
        </span>
        <span
          className={`font-mono font-bold tabular-nums ${
            passed === true
              ? 'text-emerald-700'
              : passed === false
                ? 'text-red-700'
                : 'text-slate-800'
          }`}
        >
          {value.toFixed(1)}%
        </span>
      </div>
      <div className="h-1.5 w-full bg-slate-900/10 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            passed === true
              ? 'bg-emerald-600'
              : passed === false
                ? 'bg-red-600'
                : 'bg-[#132c5e]'
          }`}
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}
