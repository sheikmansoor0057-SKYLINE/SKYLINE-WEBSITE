'use client';

import React, { useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, X, Loader2 } from 'lucide-react';

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'U';
}

export function UserAvatar({
  name,
  avatarFilename,
  size = 'md',
  shape = 'circle',
  showCameraBadge = false,
  onClick,
  title,
  className = '',
}: {
  name: string;
  avatarFilename?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'rounded';
  showCameraBadge?: boolean;
  onClick?: () => void;
  title?: string;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  const sizeClasses: Record<string, string> = {
    sm: 'h-9 w-9 text-xs',
    md: 'h-10 w-10 text-xs',
    lg: 'h-14 w-14 text-base',
    xl: 'h-24 w-24 text-2xl',
  };
  const radiusClass = shape === 'rounded' ? 'rounded-xl' : 'rounded-full';
  const showImage = Boolean(avatarFilename) && !imgError;

  const inner = (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${sizeClasses[size]} ${radiusClass} ${
        showImage
          ? 'bg-white ring-2 ring-white shadow-sm'
          : 'bg-gradient-to-br from-[#005EB8] to-[#E65100] text-white font-bold shadow-frost-glow'
      } ${className}`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/profile/avatar/${encodeURIComponent(avatarFilename!)}`}
          alt={`${name} profile photo`}
          className="h-full w-full object-cover"
          onError={() => setImgError(true)}
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </span>
  );

  if (!onClick) return inner;

  return (
    <button
      type="button"
      onClick={onClick}
      title={title || 'Update profile photo'}
      aria-label={title || 'Update profile photo'}
      className="relative inline-flex shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005EB8] rounded-full"
    >
      {inner}
      {showCameraBadge && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[#005EB8] ring-1 ring-[#dbe6fa] shadow-sm group-hover:bg-[#005EB8] group-hover:text-white transition">
          <Camera className="h-2.5 w-2.5" />
        </span>
      )}
    </button>
  );
}

/**
 * Center-crops and compresses any chosen photo into a lightweight 256×256 JPEG data URL.
 */
async function compressAvatarFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file'));
    el.src = dataUrl;
  });

  const target = 256;
  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

  const canvas = document.createElement('canvas');
  canvas.width = target;
  canvas.height = target;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not available');
  ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function AvatarPickerModal({
  open,
  onClose,
  name,
  roleLabel,
  avatarFilename,
  onUpdated,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  roleLabel: string;
  avatarFilename?: string | null;
  onUpdated: (nextFilename: string | null) => void;
}) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const compressed = await compressAvatarFile(file);
      const res = await fetch('/api/profile/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: compressed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not upload photo.');
        return;
      }
      onUpdated(data.avatarFilename ?? null);
      onClose();
    } catch {
      setError('Unable to process this image. Please try another photo.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/profile/avatar', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not remove photo.');
        return;
      }
      onUpdated(null);
      onClose();
    } catch {
      setError('Unable to remove photo right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-[#121d33]/40 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div className="relative z-10 w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-[#dbe6fa] space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-navy-900">Profile Photo</h2>
            <p className="text-xs text-[#526787]">
              {name} • {roleLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f1f5fb] text-[#526787] hover:text-navy-900"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-2 py-2">
          <UserAvatar
            key={avatarFilename || 'initials'}
            name={name}
            avatarFilename={avatarFilename}
            size="xl"
          />
          <p className="text-[11.5px] text-[#526787] text-center">
            Your photo replaces the header icon and is auto-resized for fast loading.
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="user"
          className="hidden"
          onChange={handleFile}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFile}
        />

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => cameraInputRef.current?.click()}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#005EB8] hover:bg-[#004b93] text-white text-sm font-bold transition disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            Take Selfie Photo
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => galleryInputRef.current?.click()}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#eef4ff] hover:bg-[#e1ecff] text-[#005EB8] text-sm font-bold transition disabled:opacity-60"
          >
            <ImagePlus className="h-4 w-4" />
            Upload from Gallery
          </button>
          {avatarFilename && (
            <button
              type="button"
              disabled={busy}
              onClick={handleRemove}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Photo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
