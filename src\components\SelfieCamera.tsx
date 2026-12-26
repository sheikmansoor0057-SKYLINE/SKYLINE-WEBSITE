'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';

interface SelfieCameraProps {
  onCapture: (dataUrl: string | null) => void;
  capturedDataUrl: string | null;
}

/**
 * Live-only camera selfie capture using WebRTC getUserMedia.
 * Gallery / file upload is strictly disabled to ensure live presence verification.
 */
export function SelfieCamera({ onCapture, capturedDataUrl }: SelfieCameraProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Camera API unavailable on this browser. Please open in HTTPS/Chrome/Safari.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setError('Camera permission denied or unavailable. Please allow camera access (gallery upload is disabled).');
    }
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    const targetW = 480;
    const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW) || 360;
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mirror selfie horizontally so it matches user preview
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, targetW, targetH);

    // Stamp live timestamp watermark onto the selfie
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, targetH - 28, targetW, 28);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`SKYLINE LIVE • ${new Date().toLocaleString('en-IN')}`, 10, targetH - 10);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    onCapture(dataUrl);
    stopCamera();
  };

  const handleRetake = () => {
    onCapture(null);
    startCamera();
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border-2 border-slate-300 bg-slate-900 aspect-[4/3] flex items-center justify-center">
        {capturedDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={capturedDataUrl} alt="Captured live selfie" className="h-full w-full object-cover" />
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover -scale-x-100 ${cameraActive ? 'block' : 'hidden'}`}
          />
        )}

        {!capturedDataUrl && !cameraActive && (
          <div className="px-6 text-center text-slate-200 space-y-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 border border-slate-700">
              <Camera className="h-7 w-7 text-amber-400" />
            </div>
            <p className="text-sm font-semibold">Live Selfie Required</p>
            <p className="text-xs text-slate-300">లైవ్ సెల్ఫీ మాత్రమే • గ్యాలరీ అనుమతించబడదు</p>
          </div>
        )}

        {capturedDataUrl && (
          <div className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white shadow">
            <CheckCircle2 className="h-3.5 w-3.5" /> Captured
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <p className="font-semibold">{error}</p>
            <p className="mt-0.5 text-amber-800">
              Tip: On desktop without a webcam, ask your supervisor to use Supervisor Override if needed.
            </p>
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {!capturedDataUrl && !cameraActive && (
          <button
            type="button"
            onClick={startCamera}
            className="flex-1 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full frost-btn-primary px-4 text-sm font-bold"
          >
            <Camera className="h-5 w-5" />
            Open Live Camera (కెమెరా ఓపెన్ చేయండి)
          </button>
        )}

        {!capturedDataUrl && cameraActive && (
          <button
            type="button"
            onClick={handleCapture}
            className="flex-1 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full frost-btn-primary px-4 text-sm font-bold"
          >
            <Camera className="h-5 w-5" />
            Take Selfie (ఫోటో తీయండి)
          </button>
        )}

        {capturedDataUrl && (
          <button
            type="button"
            onClick={handleRetake}
            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 active:scale-[0.98] hover:bg-slate-50 transition"
          >
            <RefreshCw className="h-4 w-4" />
            Retake Selfie (మళ్ళీ తీయండి)
          </button>
        )}
      </div>

      <p className="text-[11px] text-center font-medium text-slate-500">
        Security policy: Gallery upload is disabled. Only real-time camera capture is accepted.
      </p>
    </div>
  );
}
