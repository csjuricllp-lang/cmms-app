import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { 
  X, Camera, Zap, ZapOff, Loader2, Maximize, AlertCircle,
  Wrench, Package, ClipboardList, Plus, ChevronRight, RefreshCcw, CheckCircle2, ArrowRight,
  MapPin, Building2, Upload, Image as ImageIcon
} from 'lucide-react';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { toast } from 'react-hot-toast';

type ScanResult = 
  | { type: 'ASSET'; data: any; code: string }
  | { type: 'PART'; data: any; code: string }
  | { type: 'WORK_ORDER'; data: any; code: string }
  | { type: 'LOCATION'; data: any; code: string }
  | { type: 'UNRESOLVED'; code: string };

export const MobileScanner = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const autoCode = searchParams.get('code');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [torchActive, setTorchActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolvingCode, setResolvingCode] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isStartingRef = useRef(false);
  const shouldStopRef = useRef(false);

  useEffect(() => {
    if (autoCode) {
      handleScannedCode(autoCode);
    } else {
      shouldStopRef.current = false;
      startScanner();
    }
    return () => {
      shouldStopRef.current = true;
      stopScanner();
    };
  }, [autoCode]);

  const startScanner = async (cameraId?: string) => {
    try {
      setError(null);
      isStartingRef.current = true;
      const readerElement = document.getElementById("mobile-qr-reader");
      if (!readerElement) return;

      const html5QrCode = new Html5Qrcode("mobile-qr-reader");
      scannerRef.current = html5QrCode;

      const config = { 
        fps: 10, 
        qrbox: { width: 260, height: 260 },
        aspectRatio: 1.0
      };

      const deviceId = cameraId || { facingMode: "environment" };

      await html5QrCode.start(
        deviceId, 
        config, 
        (decodedText) => {
          handleScannedCode(decodedText);
        },
        () => {} // Silent on intermediate non-decode frame
      );
      isStartingRef.current = false;
      setIsCameraActive(true);

      if (shouldStopRef.current) {
        stopScanner();
      }
    } catch (err: any) {
      isStartingRef.current = false;
      console.error("Scanner Error:", err);
      setError("Could not access camera. Please ensure camera permissions are granted.");
    }
  };

  const stopScanner = async () => {
    shouldStopRef.current = true;
    if (isStartingRef.current) {
      return;
    }
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current = null;
        setIsCameraActive(false);
        setTorchActive(false);
      } catch (err) {
        console.error("Failed to stop scanner", err);
      }
    }
  };

  const toggleTorch = async () => {
    if (scannerRef.current && isCameraActive) {
      try {
        const track = (scannerRef.current as any).getRunningTrack();
        if (track && 'applyConstraints' in track) {
          await (track as any).applyConstraints({
            advanced: [{ torch: !torchActive }]
          });
          setTorchActive(!torchActive);
        }
      } catch (err) {
        console.error("Torch failed", err);
      }
    }
  };

  const handleScannedCode = async (code: string) => {
    if (resolvingCode || scanResult) return;
    setResolvingCode(true);
    
    // Stop scanner to pause feed while showing result
    await stopScanner();

    const cleanCode = code.trim();
    toast.loading(`Identifying: ${cleanCode}...`, { id: 'scan-resolve' });

    // 0. Try Location Lookup (URL deep-link or LOC prefix)
    let possibleLocId: string | null = null;
    if (cleanCode.includes('/locations/')) {
      const parts = cleanCode.split('/locations/');
      possibleLocId = parts[1]?.split('?')[0]?.split('#')[0]?.replace(/\/$/, '') || null;
    } else if (/^loc[:-]/i.test(cleanCode)) {
      possibleLocId = cleanCode.replace(/^loc[:-]/i, '').trim();
    }

    if (possibleLocId) {
      try {
        const locRes = await api.get(`/locations/${possibleLocId}`);
        if (locRes.data && locRes.data.id) {
          toast.success(`Location identified: ${locRes.data.name}`, { id: 'scan-resolve' });
          setScanResult({ type: 'LOCATION', data: locRes.data, code: cleanCode });
          setResolvingCode(false);
          return;
        }
      } catch {}
    }

    // 1. Try Asset Lookup by barcode / QR
    try {
      const response = await api.get(`/assets/scan/${encodeURIComponent(cleanCode)}`);
      if (response.data && response.data.id) {
        toast.success(`Asset identified: ${response.data.name}`, { id: 'scan-resolve' });
        setScanResult({ type: 'ASSET', data: response.data, code: cleanCode });
        setResolvingCode(false);
        return;
      }
    } catch {
      // Continue to check spare parts
    }

    // 2. Try Spare Part Lookup by barcode
    try {
      const partRes = await api.get(`/parts/barcode/${encodeURIComponent(cleanCode)}`);
      if (partRes.data && partRes.data.id) {
        toast.success(`Spare Part identified: ${partRes.data.name}`, { id: 'scan-resolve' });
        setScanResult({ type: 'PART', data: partRes.data, code: cleanCode });
        setResolvingCode(false);
        return;
      }
    } catch {
      // Continue to check direct ID or search
    }

    // 3. Check direct UUID for Asset, Work Order, or Location
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanCode);
    if (isUuid) {
      try {
        const res = await api.get(`/locations/${cleanCode}`);
        if (res.data && res.data.id) {
          toast.success(`Location identified: ${res.data.name}`, { id: 'scan-resolve' });
          setScanResult({ type: 'LOCATION', data: res.data, code: cleanCode });
          setResolvingCode(false);
          return;
        }
      } catch {}

      try {
        const res = await api.get(`/assets/${cleanCode}`);
        if (res.data && res.data.id) {
          toast.success(`Asset identified: ${res.data.name}`, { id: 'scan-resolve' });
          setScanResult({ type: 'ASSET', data: res.data, code: cleanCode });
          setResolvingCode(false);
          return;
        }
      } catch {}

      try {
        const res = await api.get(`/work-orders/${cleanCode}`);
        if (res.data && res.data.id) {
          toast.success(`Work Order identified: ${res.data.title || res.data.id}`, { id: 'scan-resolve' });
          setScanResult({ type: 'WORK_ORDER', data: res.data, code: cleanCode });
          setResolvingCode(false);
          return;
        }
      } catch {}
    }

    // 4. Try searching parts by keyword or SKU
    try {
      const partsSearch = await api.get('/parts', { params: { search: cleanCode } });
      const items = Array.isArray(partsSearch.data) ? partsSearch.data : (partsSearch.data?.items || []);
      if (items.length > 0) {
        const match = items.find((p: any) => 
          (p.barcode && p.barcode.toLowerCase() === cleanCode.toLowerCase()) ||
          (p.partNumber && p.partNumber.toLowerCase() === cleanCode.toLowerCase())
        ) || items[0];
        
        toast.success(`Part matched: ${match.name}`, { id: 'scan-resolve' });
        setScanResult({ type: 'PART', data: match, code: cleanCode });
        setResolvingCode(false);
        return;
      }
    } catch {}

    // 5. Unresolved code
    toast.error('Unregistered Barcode', { id: 'scan-resolve' });
    setScanResult({ type: 'UNRESOLVED', code: cleanCode });
    setResolvingCode(false);
  };

  const handleScanAgain = () => {
    setScanResult(null);
    setResolvingCode(false);
    startScanner();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setResolvingCode(true);
      toast.loading('Analyzing QR Code image...', { id: 'scan-resolve' });
      await stopScanner();
      const html5QrCode = new Html5Qrcode("mobile-qr-reader");
      const decodedText = await html5QrCode.scanFile(file, true);
      handleScannedCode(decodedText);
    } catch (err) {
      setResolvingCode(false);
      toast.error('Could not detect a QR code in this image. Please ensure the code is clear.', { id: 'scan-resolve' });
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-[#0d0d10] text-white flex flex-col pb-20 select-none">
      {/* Header */}
      <div className="p-4 flex items-center justify-between border-b border-white/5 bg-background/20 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/20 border border-primary/40 flex items-center justify-center">
            <Maximize className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-[15px] font-black italic uppercase tracking-wider text-white">Universal Scanner</h2>
            <p className="text-white/40 text-[9px] font-bold uppercase tracking-widest leading-none mt-0.5">Assets • Parts • Work Orders</p>
          </div>
        </div>
        <button 
          onClick={() => navigate(-1)}
          className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-white/40 hover:bg-white/10 hover:text-white active:scale-95 transition-all cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Reader Container */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 gap-6 relative">
        <div className="relative aspect-square w-full max-w-[320px] bg-black rounded-[36px] border-2 border-white/5 overflow-hidden flex items-center justify-center shadow-2xl">
          <div id="mobile-qr-reader" className="w-full h-full object-cover" />
          
          {!isCameraActive && !error && !scanResult && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/60 backdrop-blur-sm">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-white/40 text-[10px] font-black uppercase tracking-widest">Activating Camera...</p>
            </div>
          )}

          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-red-500/10">
              <Camera className="w-10 h-10 text-red-500 mb-3 opacity-65 animate-pulse" />
              <p className="text-red-400 font-bold text-[12px] leading-relaxed">{error}</p>
              <button 
                onClick={() => startScanner()}
                className="mt-4 px-5 py-2.5 bg-white/5 hover:bg-white/10 text-white rounded-xl text-[10px] font-black uppercase tracking-widest border border-white/10 cursor-pointer"
              >
                Retry Sensor
              </button>
            </div>
          )}

          {/* Target Scanning Overlay */}
          {isCameraActive && !resolvingCode && !scanResult && (
            <>
              <div className="absolute inset-0 border-[40px] border-black/40 pointer-events-none" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 border-2 border-primary rounded-2xl shadow-[0_0_40px_rgba(59,130,246,0.25)] pointer-events-none">
                <div className="absolute inset-0 bg-primary/5 animate-pulse" />
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-[1px] bg-primary shadow-[0_0_10px_#3b82f6] animate-[scan_2s_infinite_linear]" />
              </div>
            </>
          )}

          {resolvingCode && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 backdrop-blur-sm">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-white/70 text-[11px] font-black uppercase tracking-widest">Resolving CMMS Tag...</p>
            </div>
          )}
        </div>

        {/* Manual Keyboard Entry */}
        {!scanResult && (
          <div className="w-full max-w-[320px]">
            <input 
              type="text"
              placeholder="OR TYPE BARCODE MANUALLY"
              className="w-full h-12 bg-white/5 border border-white/10 rounded-2xl px-5 text-[11px] font-bold text-white placeholder:text-white/30 focus:outline-none focus:border-primary/50 transition-all text-center tracking-wider"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleScannedCode((e.target as HTMLInputElement).value);
                }
              }}
            />
          </div>
        )}

        {/* Controls: Upload Image & Flash Light */}
        {!scanResult && (
          <div className="flex items-center gap-2.5 w-full max-w-[320px]">
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileUpload} 
              accept="image/*" 
              className="hidden" 
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={resolvingCode}
              className="flex-1 h-12 rounded-2xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 shadow-sm"
              title="Upload QR Code Screenshot or Image file from your laptop"
            >
              <Upload className="w-4 h-4 text-primary" />
              <span>Upload QR Image</span>
            </button>
            <button 
              type="button"
              onClick={toggleTorch}
              disabled={!isCameraActive || resolvingCode}
              className={cn(
                "w-12 h-12 rounded-2xl flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0 border border-white/10",
                torchActive 
                  ? "bg-amber-400 text-black shadow-lg shadow-amber-400/20" 
                  : "bg-white/5 text-white/40 hover:bg-white/10 hover:text-white"
              )}
              title="Toggle Flash"
            >
              {torchActive ? <Zap className="w-5 h-5" /> : <ZapOff className="w-5 h-5" />}
            </button>
          </div>
        )}

        {/* Identified Result Drawer / Action Card */}
        {scanResult && (
          <div className="w-full max-w-[360px] bg-slate-900 border border-slate-700/80 rounded-2xl p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200">
            {scanResult.type === 'ASSET' && (
              <>
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center">
                    <Wrench className="w-4.5 h-4.5 text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-400 block">Asset Identified</span>
                    <h3 className="text-[16px] font-bold text-white truncate">{scanResult.data.name}</h3>
                  </div>
                </div>

                <div className="bg-white/5 rounded-xl p-3 text-[12px] space-y-1 text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Model:</span>
                    <span className="font-semibold text-white">{scanResult.data.model || 'Standard'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Location:</span>
                    <span className="font-semibold text-white">{scanResult.data.location?.name || 'Unassigned'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Barcode Tag:</span>
                    <span className="font-mono text-xs text-primary">{scanResult.code}</span>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    onClick={() => navigate(`/assets/${scanResult.data.id}`)}
                    className="w-full py-2.5 px-4 bg-primary text-white font-bold text-[13px] rounded-xl flex items-center justify-center gap-2 hover:bg-primary/90 transition-all shadow-md cursor-pointer"
                  >
                    <span>View Asset & History</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => navigate(`/work-orders?create=true&assetId=${scanResult.data.id}`)}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[13px] rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Work Order for Machine</span>
                  </button>
                </div>
              </>
            )}

            {scanResult.type === 'PART' && (
              <>
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center">
                    <Package className="w-4.5 h-4.5 text-purple-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-400 block">Spare Part Identified</span>
                    <h3 className="text-[16px] font-bold text-white truncate">{scanResult.data.name}</h3>
                  </div>
                </div>

                <div className="bg-white/5 rounded-xl p-3 text-[12px] space-y-1 text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Part #:</span>
                    <span className="font-semibold text-white">{scanResult.data.partNumber || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Stock on Hand:</span>
                    <span className="font-bold text-emerald-400">{scanResult.data.quantity ?? scanResult.data.availableQuantity ?? 0} units</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Area / Bin:</span>
                    <span className="font-semibold text-white">{scanResult.data.area || scanResult.data.location?.name || 'Main Stockroom'}</span>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    onClick={() => navigate(`/inventory?partId=${scanResult.data.id}`)}
                    className="w-full py-2.5 px-4 bg-primary text-white font-bold text-[13px] rounded-xl flex items-center justify-center gap-2 hover:bg-primary/90 transition-all shadow-md cursor-pointer"
                  >
                    <span>View Part in Inventory</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => navigate(`/work-orders`)}
                    className="w-full py-2.5 px-4 bg-purple-600 hover:bg-purple-500 text-white font-bold text-[13px] rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <span>Charge to Work Order</span>
                  </button>
                </div>
              </>
            )}

            {scanResult.type === 'WORK_ORDER' && (
              <>
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
                    <ClipboardList className="w-4.5 h-4.5 text-amber-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400 block">Work Order Identified</span>
                    <h3 className="text-[16px] font-bold text-white truncate">{scanResult.data.title || scanResult.data.id}</h3>
                  </div>
                </div>

                <div className="bg-white/5 rounded-xl p-3 text-[12px] space-y-1 text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Status:</span>
                    <span className="font-semibold text-white">{scanResult.data.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Priority:</span>
                    <span className="font-semibold text-amber-400">{scanResult.data.priority}</span>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    onClick={() => navigate(`/work-orders?id=${scanResult.data.id}`)}
                    className="w-full py-2.5 px-4 bg-primary text-white font-bold text-[13px] rounded-xl flex items-center justify-center gap-2 hover:bg-primary/90 transition-all shadow-md cursor-pointer"
                  >
                    <span>Open Work Order</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}

            {scanResult.type === 'LOCATION' && (
              <>
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
                    <MapPin className="w-4.5 h-4.5 text-emerald-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400 block">
                      {scanResult.data.type || 'Location Placard'} Identified
                    </span>
                    <h3 className="text-[16px] font-bold text-white truncate">{scanResult.data.name}</h3>
                  </div>
                </div>

                <div className="bg-white/5 rounded-xl p-3 text-[12px] space-y-1.5 text-slate-300">
                  {scanResult.data.parent && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400">Parent Area:</span>
                      <span className="font-semibold text-white truncate max-w-[200px]">{scanResult.data.parent.name}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Machines in Room:</span>
                    <span className="font-bold text-emerald-400">
                      {scanResult.data.assets?.length ?? scanResult.data._count?.assets ?? 0} active
                    </span>
                  </div>
                  {scanResult.data.teams && scanResult.data.teams.length > 0 && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400">Maintenance Team:</span>
                      <span className="font-semibold text-white truncate max-w-[180px]">{scanResult.data.teams[0].name}</span>
                    </div>
                  )}
                  {scanResult.data.address && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400">Address:</span>
                      <span className="font-semibold text-white truncate max-w-[180px]">{scanResult.data.address}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    onClick={() => navigate(`/locations/${scanResult.data.id}`)}
                    className="w-full py-2.5 px-4 bg-primary text-white font-bold text-[13px] rounded-xl flex items-center justify-center gap-2 hover:bg-primary/90 transition-all shadow-md cursor-pointer"
                  >
                    <span>View Room & Equipment</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => navigate(`/work-orders?create=true&locationId=${scanResult.data.id}`)}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[13px] rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Work Order Here</span>
                  </button>
                </div>
              </>
            )}

            {scanResult.type === 'UNRESOLVED' && (
              <>
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-slate-700/50 border border-slate-600 flex items-center justify-center">
                    <AlertCircle className="w-4.5 h-4.5 text-slate-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">Unregistered Barcode</span>
                    <h3 className="text-[15px] font-mono text-white truncate">"{scanResult.code}"</h3>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  This barcode is not linked to any machine, part, or work order. Would you like to register it now?
                </p>

                <div className="space-y-2 pt-1">
                  <button
                    onClick={() => navigate(`/assets?create=true&barcode=${encodeURIComponent(scanResult.code)}`)}
                    className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-bold text-[12px] rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Register as New Asset</span>
                  </button>
                  <button
                    onClick={() => navigate(`/inventory?create=true&barcode=${encodeURIComponent(scanResult.code)}`)}
                    className="w-full py-2.5 px-4 bg-purple-600 hover:bg-purple-500 text-white font-bold text-[12px] rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Register as New Spare Part</span>
                  </button>
                </div>
              </>
            )}

            <button
              onClick={handleScanAgain}
              className="w-full py-2 text-slate-400 hover:text-white text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCcw className="w-3.5 h-3.5" />
              <span>Scan Another Code</span>
            </button>
          </div>
        )}
      </div>

      {/* Info footer */}
      {!scanResult && (
        <div className="bg-white/5 p-4 border-t border-white/5 flex items-start gap-3 mx-4 rounded-2xl mb-4">
          <AlertCircle className="w-4 h-4 text-white/20 shrink-0 mt-0.5" />
          <p className="text-[11px] text-white/40 font-medium leading-relaxed italic">
            Point camera at any equipment sticker, part bin label, or work order traveler. Smart Resolver will automatically detect the entity and open one-touch actions.
          </p>
        </div>
      )}

      <style>{`
        @keyframes scan {
          0% { top: 0; }
          50% { top: 100%; }
          100% { top: 0; }
        }
        #mobile-qr-reader video {
          object-fit: cover !important;
          width: 100% !important;
          height: 100% !important;
        }
      `}</style>
    </div>
  );
};
