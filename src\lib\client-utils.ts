export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatShortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${match[3]} ${months[Number(match[2]) - 1]} ${match[1]}`;
}

export function triggerDownload(content: string | Blob, filename: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function maskTail(value: string, visible = 4): string {
  const s = (value || '').trim();
  if (!s) return 'Not set';
  if (s.length <= visible) return s;
  return `${'•'.repeat(Math.min(8, s.length - visible))}${s.slice(-visible)}`;
}

// Offline punch queue helpers (localStorage-backed for zero-dependency PWA resilience)
export interface QueuedPunch {
  localId: string;
  shiftDate: string;
  shiftCode: 'A' | 'B' | 'C' | 'OT';
  otHours: number;
  latitude: number | null;
  longitude: number | null;
  selfieDataUrl: string | null;
  queuedAt: string;
}

const OFFLINE_QUEUE_KEY = 'skyline_offline_punches_v1';

export function getOfflinePunchQueue(): QueuedPunch[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedPunch[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflinePunch(item: QueuedPunch) {
  if (typeof window === 'undefined') return;
  const list = getOfflinePunchQueue();
  list.push(item);
  window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list));
}

export function removeOfflinePunch(localId: string) {
  if (typeof window === 'undefined') return;
  const list = getOfflinePunchQueue().filter((x) => x.localId !== localId);
  window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list));
}
