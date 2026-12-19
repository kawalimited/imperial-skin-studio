'use strict';

module.exports = function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const cloudinaryReady = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );

  return res.status(200).json({
    ok: true,
    service: 'IMPERIAL SKIN STUDIO',
    provider: 'cloudinary',
    storageConfigured: cloudinaryReady,
    maxFileSizeBytes: Number(process.env.MAX_FILE_SIZE_BYTES) || 512 * 1024,
    supportedDimensions: ['64x64', '64x32'],
    skinsRestorerCompatible: true
  });
};
