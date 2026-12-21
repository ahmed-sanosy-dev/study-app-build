// درايف من ناحية التطبيق: قائمة فولدرات، ملفات PDF جوّه فولدر، وتنزيل ملف.
// في الإنتاج بيتكلم مع Google Drive API باعتماد المستخدم.
// على الـCI (مفيش اعتماد جوجل) بيقرا فولدر محلي بنفس الشكل، عشان المسار نفسه يتجرب.
import fs from 'node:fs/promises';
import path from 'node:path';
import { driveConfig } from './drive.mjs';
import { query } from './db.mjs';

const API = 'https://www.googleapis.com/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const FAKE_DIR = process.env.DRIVE_FAKE_DIR || path.join(process.cwd(), 'test', 'fixtures', 'drive');

export function driveMode() {
  const configured = driveConfig().configured;
  if (process.env.DRIVE_FAKE_DIR) return 'fake';
  if (!configured && process.env.CI) return 'fake';
  return configured ? 'real' : 'off';
}

async function accessToken({ userId }) {
  const rows = await query(
    `select access_token, refresh_token, expires_at from drive_credentials where owner_id = $1::uuid limit 1`,
    [userId],
  );
  const cred = rows[0];
  if (!cred) return null;
  const soon = cred.expires_at && new Date(cred.expires_at).getTime() - Date.now() < 60000;
  if (!soon || !cred.refresh_token) return cred.access_token;
  const cfg = driveConfig();
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: cred.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.access_token) return cred.access_token;
  const expiresAt = json.expires_in ? new Date(Date.now() + json.expires_in * 1000) : null;
  await query(
    `update drive_credentials set access_token = $2, expires_at = $3 where owner_id = $1::uuid`,
    [userId, json.access_token, expiresAt],
  );
  return json.access_token;
}

export async function listFolders({ userId }) {
  const mode = driveMode();
  if (mode === 'off') return { mode, folders: [] };
  if (mode === 'fake') {
    const entries = await fs.readdir(FAKE_DIR, { withFileTypes: true });
    const folders = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const files = (await fs.readdir(path.join(FAKE_DIR, entry.name))).filter((f) => /\.pdf$/i.test(f));
      // الفولدر الفاضي مش فولدر محاضرات؛ مش بيظهر في القايمة.
      if (!files.length) continue;
      folders.push({ id: entry.name, name: entry.name, count: files.length });
    }
    return { mode, folders };
  }
  const token = await accessToken({ userId });
  if (!token) return { mode: 'real', folders: [], error: 'اعتماد درايف مش موجود' };
  const url = `${API}/files?q=${encodeURIComponent(`mimeType = '${FOLDER_MIME}' and trashed = false`)}&fields=files(id,name)&pageSize=100&orderBy=name`;
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  const json = await res.json().catch(() => ({}));
  const folders = (json.files || []).map((f) => ({ id: f.id, name: f.name, count: null }));
  return { mode, folders };
}

export async function listPdfs({ userId, folderId }) {
  const mode = driveMode();
  if (mode === 'off') return { mode, files: [] };
  if (mode === 'fake') {
    const dir = path.join(FAKE_DIR, folderId);
    const names = (await fs.readdir(dir)).filter((f) => /\.pdf$/i.test(f));
    const files = [];
    for (const name of names) {
      const full = path.join(dir, name);
      const stat = await fs.stat(full);
      files.push({ id: folderId + '/' + name, name, size: stat.size });
    }
    return { mode, files };
  }
  const token = await accessToken({ userId });
  if (!token) return { mode: 'real', files: [], error: 'اعتماد درايف مش موجود' };
  const q = `'${folderId}' in parents and mimeType = 'application/pdf' and trashed = false`;
  const url = `${API}/files?q=${encodeURIComponent(q)}&fields=files(id,name,size)&pageSize=100&orderBy=name`;
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  const json = await res.json().catch(() => ({}));
  return { mode, files: (json.files || []).map((f) => ({ id: f.id, name: f.name, size: Number(f.size || 0) })) };
}

export async function downloadPdf({ userId, fileId }) {
  const mode = driveMode();
  if (mode === 'fake') {
    return fs.readFile(path.join(FAKE_DIR, fileId));
  }
  const token = await accessToken({ userId });
  if (!token) throw new Error('اعتماد درايف مش موجود');
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('مش قادرين ننزّل الملف من درايف');
  return Buffer.from(await res.arrayBuffer());
}
