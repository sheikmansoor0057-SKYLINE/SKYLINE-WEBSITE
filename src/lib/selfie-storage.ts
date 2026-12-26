import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SELFIE_DIR } from './db';
import { getSelfieBucket, getSupabaseAdmin, isSupabaseConfigured } from './supabase';

const MAX_SELFIE_BYTES = 4 * 1024 * 1024; // 4 MB

/**
 * Persists a live selfie snapshot to private Supabase Storage (`skyline-selfies`)
 * when configured, otherwise to local disk (`data/uploads/selfies/`).
 */
export async function saveSelfieDataUrl(
  dataUrl: string | null | undefined,
  empId: string
): Promise<string | null> {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;

  const ext = match[1] === 'jpg' ? 'jpeg' : match[1];
  const contentType = `image/${ext}`;
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > MAX_SELFIE_BYTES) return null;

  const filename = `${empId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.storage
      .from(getSelfieBucket())
      .upload(filename, buf, {
        contentType,
        upsert: false,
      });
    if (error) {
      throw new Error(`Selfie upload failed: ${error.message}`);
    }
    return filename;
  }

  if (!fs.existsSync(SELFIE_DIR)) fs.mkdirSync(SELFIE_DIR, { recursive: true });
  fs.writeFileSync(path.join(SELFIE_DIR, filename), buf);
  return filename;
}

/**
 * Reads a private selfie image buffer from Supabase Storage or local disk.
 * Caller MUST verify authentication & RBAC before invoking.
 */
export async function readSelfieBuffer(
  safeName: string
): Promise<{ buffer: Buffer; mime: string } | null> {
  const ext = path.extname(safeName).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.storage
      .from(getSelfieBucket())
      .download(safeName);
    if (error || !data) return null;
    const ab = await data.arrayBuffer();
    return { buffer: Buffer.from(ab), mime };
  }

  const filePath = path.join(SELFIE_DIR, safeName);
  if (!fs.existsSync(filePath)) return null;
  return { buffer: fs.readFileSync(filePath), mime };
}
