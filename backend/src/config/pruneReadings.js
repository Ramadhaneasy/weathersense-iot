import { getPool, closePool } from './database.js';
const rawDays = process.argv[2];
const days = Number(rawDays);
if (!Number.isInteger(days) || days < 1 || days > 36500) {
  console.error('Penggunaan: npm run db:prune -- 90 [--confirm] (tanpa flag hanya menghitung)');
  process.exit(1);
}
try {
  const cutoff = new Date(Date.now() - days * 86400000);
  const pool = getPool();
  if (process.argv.includes('--confirm')) {
    const result = await pool.query('DELETE FROM sensor_readings WHERE recorded_at < $1', [cutoff]);
    console.log(`Dihapus: ${result.rowCount} pembacaan sebelum ${cutoff.toISOString()}`);
  } else {
    const { rows } = await pool.query('SELECT COUNT(*) AS count FROM sensor_readings WHERE recorded_at < $1', [cutoff]);
    console.log(`Dry-run: ${rows[0].count} pembacaan sebelum ${cutoff.toISOString()}. Backup sebelum menjalankan dengan --confirm.`);
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally { await closePool(); }
