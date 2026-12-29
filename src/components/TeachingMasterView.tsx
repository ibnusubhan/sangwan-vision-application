import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Check,
  Edit3,
  Eye,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { MasterSample } from '../types';
import {
  compressSourceToDataUrl,
  createCalibrationMasterImage,
  readFileAsCompressedDataUrl,
} from '../lib/visionEngine';

interface TeachingMasterViewProps {
  masters: MasterSample[];
  onSaveMaster: (sample: MasterSample) => Promise<void>;
  onDeleteMaster: (id: string) => Promise<void>;
  onInspectMaster: (masterId: string) => void;
}

export function TeachingMasterView({
  masters,
  onSaveMaster,
  onDeleteMaster,
  onInspectMaster,
}: TeachingMasterViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [customerFilter, setCustomerFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form fields
  const [partNumber, setPartNumber] = useState('');
  const [partName, setPartName] = useState('');
  const [customer, setCustomer] = useState('');
  const [threshold, setThreshold] = useState(80);
  const [revision, setRevision] = useState('Rev 1.0');
  const [notes, setNotes] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Preview / Delete Modals
  const [previewSample, setPreviewSample] = useState<MasterSample | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MasterSample | null>(null);

  // Inline Webcam capture for teaching directly from camera
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamError, setWebcamError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => stopWebcam();
  }, []);

  function stopWebcam() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
    setWebcamError('');
  }

  async function startWebcam() {
    setWebcamError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setWebcamActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setWebcamError(
        'Camera access is unavailable or blocked. Please upload a master picture file instead.',
      );
    }
  }

  function captureFromWebcam() {
    if (!videoRef.current || !videoRef.current.videoWidth) return;
    const url = compressSourceToDataUrl(videoRef.current, 800, 0.78, false);
    setImageDataUrl(url);
    stopWebcam();
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file (PNG, JPG, or WEBP).');
      return;
    }
    try {
      const compressed = await readFileAsCompressedDataUrl(file, 800, 0.78);
      setImageDataUrl(compressed);
      setFormError('');
      stopWebcam();
    } catch {
      setFormError('Could not process the uploaded image. Please try another file.');
    }
    e.target.value = '';
  }

  function openNewForm() {
    stopWebcam();
    setEditingId(null);
    setPartNumber('');
    setPartName('');
    setCustomer('');
    setThreshold(80);
    setRevision('Rev 1.0');
    setNotes('');
    setImageDataUrl('');
    setFormError('');
    setShowForm(true);
  }

  function openEditForm(sample: MasterSample) {
    stopWebcam();
    setEditingId(sample.id);
    setPartNumber(sample.partNumber);
    setPartName(sample.partName);
    setCustomer(sample.customer);
    setThreshold(sample.threshold);
    setRevision(sample.revision || 'Rev 1.0');
    setNotes(sample.notes || '');
    setImageDataUrl(sample.imageDataUrl);
    setFormError('');
    setShowForm(true);
  }

  function closeForm() {
    stopWebcam();
    setShowForm(false);
    setFormError('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError('');

    const cleanPartNo = partNumber.trim().toUpperCase();
    const cleanPartName = partName.trim();
    const cleanCustomer = customer.trim();

    if (!cleanPartNo) {
      setFormError('Part Number is required.');
      return;
    }
    if (!cleanPartName) {
      setFormError('Part Name is required.');
      return;
    }
    if (!cleanCustomer) {
      setFormError('Customer is required.');
      return;
    }
    if (!imageDataUrl) {
      setFormError('Please upload a Master Picture or capture one with the camera.');
      return;
    }

    const duplicate = masters.find(
      (m) => m.partNumber.toUpperCase() === cleanPartNo && m.id !== editingId,
    );
    if (duplicate) {
      setFormError(`Part Number "${cleanPartNo}" already exists. Use a unique part number.`);
      return;
    }

    setSaving(true);
    const now = new Date().toISOString();
    const existing = editingId ? masters.find((m) => m.id === editingId) : undefined;
    const record: MasterSample = {
      id: existing?.id || crypto.randomUUID(),
      partNumber: cleanPartNo,
      partName: cleanPartName,
      customer: cleanCustomer,
      imageDataUrl,
      threshold,
      revision: revision.trim() || 'Rev 1.0',
      notes: notes.trim(),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      createdBy: existing?.createdBy || 'Operator',
    };
    setSaving(false);
    closeForm();
    setFeedback(
      editingId
        ? `Updated master sample ${record.partNumber}.`
        : `Saved master sample ${record.partNumber}.`,
    );
    window.setTimeout(() => setFeedback(''), 3500);
    void onSaveMaster(record);
  }

  async function handleLoadSampleTemplates() {
    const now = new Date().toISOString();
    const templates: Omit<MasterSample, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>[] = [
      {
        partNumber: 'SW-BRK-401',
        partName: 'Chassis Mounting Bracket',
        customer: 'Hyundai Mobis',
        threshold: 80,
        revision: 'Rev 2.1',
        notes: '4 mounting holes and center slot alignment check',
        imageDataUrl: createCalibrationMasterImage(
          'SW-BRK-401',
          'Chassis Bracket',
          '#f47a20',
          'bracket',
        ),
      },
      {
        partNumber: 'SW-PCB-208',
        partName: 'Sensor Control Board',
        customer: 'Samsung Electro-Mechanics',
        threshold: 82,
        revision: 'Rev 1.4',
        notes: 'Verify main IC presence, capacitor polarity, and solder pads',
        imageDataUrl: createCalibrationMasterImage(
          'SW-PCB-208',
          'Sensor PCB',
          '#e6bd37',
          'pcb',
        ),
      },
      {
        partNumber: 'SW-GSK-115',
        partName: 'Circular Seal Gasket',
        customer: 'LG Electronics',
        threshold: 78,
        revision: 'Rev 1.0',
        notes: '6-bolt pattern integrity and outer ring shape verification',
        imageDataUrl: createCalibrationMasterImage(
          'SW-GSK-115',
          'Seal Gasket',
          '#1e96b8',
          'gasket',
        ),
      },
    ];

    for (const tpl of templates) {
      if (!masters.some((m) => m.partNumber === tpl.partNumber)) {
        await onSaveMaster({
          ...tpl,
          id: crypto.randomUUID(),
          createdAt: now,
          updatedAt: now,
          createdBy: 'Calibration Preset',
        });
      }
    }
    setFeedback('Added calibration master sample templates.');
    window.setTimeout(() => setFeedback(''), 3500);
  }

  const customers = useMemo(() => {
    const unique = Array.from(new Set(masters.map((m) => m.customer))).sort();
    return ['ALL', ...unique];
  }, [masters]);

  const filteredMasters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return masters.filter((m) => {
      if (customerFilter !== 'ALL' && m.customer !== customerFilter) return false;
      if (!q) return true;
      return (
        m.partNumber.toLowerCase().includes(q) ||
        m.partName.toLowerCase().includes(q) ||
        m.customer.toLowerCase().includes(q)
      );
    });
  }, [masters, searchQuery, customerFilter]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Teaching Master Sample
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Register reference master pictures with part number, part name, and customer for real-time matching.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0c1f44] hover:bg-[#132c5e] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Master Sample</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mt-4 px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-sm flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Teaching Form Panel */}
      {showForm && (
        <section className="mt-6 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              {editingId ? 'Edit Master Sample' : 'Teach New Master Sample'}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70 transition-colors cursor-pointer"
              aria-label="Close form"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Master Picture Capture / Upload */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              <label className="text-sm font-semibold text-slate-800">
                Master Picture <span className="text-red-600">*</span>
              </label>

              <div className="relative aspect-[4/3] w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-100 overflow-hidden flex items-center justify-center">
                {webcamActive ? (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2 px-3">
                      <button
                        type="button"
                        onClick={captureFromWebcam}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0c1f44] hover:bg-[#132c5e] rounded-lg shadow cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Capture Frame</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopWebcam}
                        className="px-3 py-2 text-xs font-semibold text-slate-800 bg-white/95 hover:bg-white rounded-lg shadow cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : imageDataUrl ? (
                  <>
                    <img
                      src={imageDataUrl}
                      alt="Master sample preview"
                      className="w-full h-full object-contain bg-slate-900/5"
                    />
                    <button
                      type="button"
                      onClick={() => setImageDataUrl('')}
                      aria-label="Remove master picture"
                      className="absolute top-2.5 right-2.5 p-1.5 bg-slate-900/70 hover:bg-slate-900 text-white rounded-lg cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <div className="text-center px-6 py-8">
                    <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700">
                      Upload reference master image
                    </p>
                    <p className="text-xs text-slate-500 mt-1">PNG, JPG, or WEBP</p>
                  </div>
                )}
              </div>

              {webcamError && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
                  {webcamError}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => (webcamActive ? stopWebcam() : void startWebcam())}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>{webcamActive ? 'Stop Camera' : 'Capture Camera'}</span>
                </button>
              </div>
            </div>

            {/* Right: Metadata Fields */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                {formError && (
                  <div className="px-4 py-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1">
                      Part Number <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={partNumber}
                      onChange={(e) => setPartNumber(e.target.value)}
                      placeholder="e.g. SW-BRK-401"
                      className="w-full px-3.5 py-2.5 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1">
                      Revision
                    </label>
                    <input
                      type="text"
                      value={revision}
                      onChange={(e) => setRevision(e.target.value)}
                      placeholder="Rev 1.0"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Part Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={partName}
                    onChange={(e) => setPartName(e.target.value)}
                    placeholder="e.g. Chassis Mounting Bracket"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Customer <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={customer}
                    onChange={(e) => setCustomer(e.target.value)}
                    placeholder="e.g. Hyundai Mobis"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-sm font-semibold text-slate-800">
                      OK Pass Threshold
                    </label>
                    <span className="text-sm font-mono font-bold text-[#0c1f44] tabular-nums">
                      {threshold}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={98}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full accent-[#0c1f44]"
                  />
                  <p className="text-xs text-slate-500 mt-0.5">
                    Inspections scoring at or above {threshold}% are marked OK (Pass); below are marked NG (Fail).
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Inspection Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Key visual features, lighting instructions, or fixture alignment notes..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e] resize-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeForm}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0c1f44] hover:bg-[#132c5e] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Master Sample' : 'Save Master Sample'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Search & Customer Filter Toolbar */}
      <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by part number, name, or customer..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
          />
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-slate-500 whitespace-nowrap">Customer</label>
          <select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132c5e]"
          >
            {customers.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Customers' : c}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {filteredMasters.length} shown
          </span>
        </div>
      </div>

      {/* Master Sample Grid or Empty State */}
      {masters.length === 0 ? (
        <div className="mt-8 bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center">
          <Upload className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-900">No master samples taught yet</h3>
          <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
            Upload your first golden master picture with its part number, part name, and customer to start inspecting parts with the camera.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0c1f44] hover:bg-[#132c5e] rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Master Sample</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSampleTemplates}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#e6bd37]" />
              <span>Load Calibration Targets</span>
            </button>
          </div>
        </div>
      ) : filteredMasters.length === 0 ? (
        <div className="mt-8 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No master samples match your current search filter.
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredMasters.map((sample) => (
            <article
              key={sample.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-[#132c5e]/50 transition-colors"
            >
              <button
                type="button"
                onClick={() => setPreviewSample(sample)}
                className="relative aspect-[4/3] bg-slate-100 overflow-hidden group cursor-pointer"
              >
                <img
                  src={sample.imageDataUrl}
                  alt={`${sample.partNumber} - ${sample.partName}`}
                  className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                />
                <span className="sr-only">Preview {sample.partNumber}</span>
              </button>

              <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-bold font-mono text-slate-900 truncate">
                      {sample.partNumber}
                    </h3>
                    <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                      Pass &ge; {sample.threshold}%
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-800 mt-0.5 truncate">
                    {sample.partName}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 truncate">
                    {sample.customer}
                    {sample.revision ? ` · ${sample.revision}` : ''}
                  </p>
                  {sample.notes && (
                    <p className="text-xs text-slate-600 mt-2 line-clamp-2">{sample.notes}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectMaster(sample.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0c1f44] hover:bg-[#132c5e] rounded-lg transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Inspect Now</span>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewSample(sample)}
                      aria-label={`View ${sample.partNumber}`}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(sample)}
                      aria-label={`Edit ${sample.partNumber}`}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(sample)}
                      aria-label={`Delete ${sample.partNumber}`}
                      className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      {previewSample && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewSample(null);
          }}
        >
          <div className="w-full max-w-2xl bg-white rounded-xl overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-5 py-3.5 bg-[#0c1f44] text-white flex items-center justify-between">
              <div>
                <h3 className="font-mono font-bold text-base">{previewSample.partNumber}</h3>
                <p className="text-xs text-slate-300">
                  {previewSample.partName} · {previewSample.customer}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSample(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-900 flex items-center justify-center max-h-[60vh] overflow-hidden">
              <img
                src={previewSample.imageDataUrl}
                alt={previewSample.partName}
                className="max-h-[60vh] w-auto object-contain"
              />
            </div>
            <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <span>
                Pass threshold: <strong className="font-mono text-slate-900">{previewSample.threshold}%</strong>
                {' · '}Added by {previewSample.createdBy}
              </span>
              <button
                type="button"
                onClick={() => {
                  const id = previewSample.id;
                  setPreviewSample(null);
                  onInspectMaster(id);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0c1f44] hover:bg-[#132c5e] rounded-lg cursor-pointer"
              >
                Open in Camera Application
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div className="w-full max-w-sm bg-white rounded-xl p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Delete Master Sample?</h3>
            <p className="text-sm text-slate-600 mt-2">
              Remove <strong className="font-mono">{deleteTarget.partNumber}</strong> ({deleteTarget.partName}) from the master library? Past inspection history records will remain intact.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteMaster(deleteTarget.id);
                  setDeleteTarget(null);
                  setFeedback(`Deleted master sample ${deleteTarget.partNumber}.`);
                  window.setTimeout(() => setFeedback(''), 3000);
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
