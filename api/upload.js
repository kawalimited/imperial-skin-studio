'use strict';

const crypto = require('crypto');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const DEFAULT_MAX_BYTES = 512 * 1024; // 512 KB
const DEFAULT_RATE_MAX = 10;
const DEFAULT_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 menit

// In-memory rate limiter (berjalan per instance serverless Vercel)
const rateBuckets = new Map();

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const maxRequests = Math.max(1, Number(process.env.RATE_LIMIT_MAX) || DEFAULT_RATE_MAX);
  const windowMs = Math.max(10000, Number(process.env.RATE_LIMIT_WINDOW_MS) || DEFAULT_RATE_WINDOW_MS);
  const now = Date.now();

  const existing = rateBuckets.get(ip);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1, resetAt: now + windowMs };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return { allowed: true, remaining: maxRequests - existing.count, resetAt: existing.resetAt };
}

function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error('FILE_TOO_LARGE');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parsePngDimensions(buffer) {
  if (!buffer || buffer.length < 24) {
    return { valid: false, reason: 'File terlalu kecil atau rusak untuk format PNG.' };
  }

  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { valid: false, reason: 'Signature file tidak valid. Pastikan file benar-benar gambar PNG asli.' };
  }

  const ihdrType = buffer.subarray(12, 16).toString('ascii');
  if (ihdrType !== 'IHDR') {
    return { valid: false, reason: 'Header IHDR PNG tidak ditemukan.' };
  }

  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  const isValidSkinSize = (width === 64 && height === 64) || (width === 64 && height === 32);

  if (!isValidSkinSize) {
    return {
      valid: false,
      width,
      height,
      reason: `Dimensi skin tidak didukung (${width}x${height}px). Gunakan skin Minecraft Java Edition 64x64 atau 64x32.`
    };
  }

  return { valid: true, width, height };
}

async function uploadToCloudinary(buffer, publicId, folder) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    const err = new Error('STORAGE_NOT_CONFIGURED');
    err.statusCode = 503;
    throw err;
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const params = {
    folder,
    format: 'png',
    overwrite: 'false',
    public_id: publicId,
    timestamp
  };

  const signatureBase =
    Object.keys(params)
      .sort()
      .map((key) => `${key}=${params[key]}`)
      .join('&') + apiSecret;

  const signature = crypto.createHash('sha1').update(signatureBase).digest('hex');

  const formData = new FormData();
  const blob = new Blob([buffer], { type: 'image/png' });
  formData.append('file', blob, `${publicId}.png`);
  formData.append('api_key', apiKey);
  formData.append('timestamp', timestamp);
  formData.append('folder', folder);
  formData.append('format', 'png');
  formData.append('overwrite', 'false');
  formData.append('public_id', publicId);
  formData.append('signature', signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
    method: 'POST',
    body: formData
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || !payload.secure_url) {
    const detail = payload?.error?.message || 'Gagal menyimpan file ke storage.';
    const err = new Error(detail);
    err.statusCode = 502;
    throw err;
  }

  let directUrl = String(payload.secure_url);
  if (!directUrl.startsWith('https://')) {
    directUrl = directUrl.replace(/^http:\/\//i, 'https://');
  }
  if (!directUrl.toLowerCase().endsWith('.png')) {
    const err = new Error('Storage tidak mengembalikan direct PNG URL.');
    err.statusCode = 502;
    throw err;
  }

  return directUrl;
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method tidak diizinkan. Gunakan POST.' });
  }

  const clientIp = getClientIp(req);
  const rate = checkRateLimit(clientIp);
  res.setHeader('X-RateLimit-Remaining', String(rate.remaining));
  if (!rate.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      ok: false,
      error: `Terlalu banyak upload. Silakan coba lagi dalam ${retryAfterSec} detik.`
    });
  }

  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.startsWith('image/png')) {
    return res.status(400).json({
      ok: false,
      error: 'Upload harus berupa file PNG langsung (Content-Type: image/png). URL eksternal tidak diterima.'
    });
  }

  const maxBytes = Math.max(10240, Number(process.env.MAX_FILE_SIZE_BYTES) || DEFAULT_MAX_BYTES);
  const rawModel = String(req.headers['x-skin-model'] || 'classic').toLowerCase();
  const model = rawModel === 'slim' ? 'slim' : 'classic';

  try {
    const buffer = await readRawBody(req, maxBytes);
    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ ok: false, error: 'File kosong. Silakan pilih file skin PNG.' });
    }

    const check = parsePngDimensions(buffer);
    if (!check.valid) {
      return res.status(400).json({ ok: false, error: check.reason });
    }

    const uniqueId = `ih_${Date.now().toString(36)}_${crypto.randomBytes(8).toString('hex')}`;
    const folder = (process.env.CLOUDINARY_FOLDER || 'imperial-skins').replace(/[^a-zA-Z0-9/_-]/g, '') || 'imperial-skins';
    const directUrl = await uploadToCloudinary(buffer, uniqueId, folder);

    return res.status(200).json({
      ok: true,
      id: uniqueId,
      url: directUrl,
      model,
      width: check.width,
      height: check.height,
      size: buffer.length,
      commands: {
        set: `/skin set "${directUrl}"`,
        url: `/skin url "${directUrl}" ${model}`
      }
    });
  } catch (err) {
    if (err.message === 'FILE_TOO_LARGE' || err.statusCode === 413) {
      return res.status(413).json({
        ok: false,
        error: `Ukuran file melebihi batas maksimal ${Math.round(maxBytes / 1024)} KB.`
      });
    }
    if (err.message === 'STORAGE_NOT_CONFIGURED' || err.statusCode === 503) {
      return res.status(503).json({
        ok: false,
        error: 'Penyimpanan Cloudinary belum dikonfigurasi di server. Hubungi administrator Imperial Hardcore.'
      });
    }
    return res.status(err.statusCode || 500).json({
      ok: false,
      error: err.message || 'Terjadi kesalahan saat memproses upload skin.'
    });
  }
};
