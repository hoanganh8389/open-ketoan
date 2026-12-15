// [2026-12-13 01:35 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-8: pg_dump / pg_restore chạy TRONG container máy thử (TEST_PG_CONTAINER), máy test không cần cài công cụ PostgreSQL.
import { spawnSync } from 'node:child_process';

const CT = process.env.TEST_PG_CONTAINER;
const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const chay = (r, viec) => { if (r.status !== 0) throw new Error(`${viec} (mã ${r.status}): ${(r.stderr || r.stdout || '').trim().slice(0, 300)}`); };
const trongCt = (conn) => {
  const u = new URL(conn);
  return { db: decodeURIComponent(u.pathname.slice(1)), env: ['-e', `PGPASSWORD=${decodeURIComponent(u.password)}`], args: ['--host=127.0.0.1', '--port=5432', `--username=${decodeURIComponent(u.username)}`] };
};
const tam = () => `/tmp/okt_sao_luu_${process.pid}_${Date.now()}.dump`;

export const coCongCu = () => !!CT && docker('exec', CT, 'pg_dump', '--version').status === 0;

export default {
  async dumpAt(conn, file, snapshot) { await this.dump(conn, file, snapshot); },
  async dump(conn, file, snapshot) {
    const c = trongCt(conn); const t = tam();
    try {
      chay(docker('exec', ...c.env, CT, 'pg_dump', '--format=custom', `--file=${t}`, ...(snapshot ? [`--snapshot=${snapshot}`] : []), ...c.args, c.db), 'pg_dump');
      chay(docker('cp', `${CT}:${t}`, file), 'docker cp ra');
    } finally { docker('exec', CT, 'rm', '-f', t); }
  },
  async restore(conn, file) {
    const c = trongCt(conn); const t = tam();
    chay(docker('cp', file, `${CT}:${t}`), 'docker cp vào');
    try { chay(docker('exec', ...c.env, CT, 'pg_restore', '--exit-on-error', '--no-owner', '--no-acl', `--dbname=${c.db}`, ...c.args, t), 'pg_restore'); }
    finally { docker('exec', CT, 'rm', '-f', t); }
  },
};
