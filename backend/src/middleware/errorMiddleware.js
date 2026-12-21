export function notFoundHandler(_req, res) {
  res.status(404).json({
    success: false,
    message: 'Endpoint API tidak ditemukan.',
  });
}

export function errorHandler(err, _req, res, _next) {
  const status = err.status || (err.code === '23505' ? 409 : ['22P02', '23503'].includes(err.code) ? 400 : 500);
  let message = err.message || 'Terjadi kesalahan internal pada server.';

  if (err.code === '23505') {
    message = 'Data duplikat terdeteksi (misalnya Device ID atau email sudah digunakan).';
  } else if (err.code === '22P02') {
    message = 'Format parameter atau ID tidak valid.';
  } else if (err.code === '23503') {
    message = 'Operasi ditolak karena data masih terhubung dengan riwayat pengukuran.';
  }

  if (status >= 500) {
    console.error('[Server Error]', err);
    message = 'Terjadi kesalahan internal pada server.';
  }

  res.status(status).json({
    success: false,
    message,
  });
}

