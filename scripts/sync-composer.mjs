#!/usr/bin/env node
// Chép bộ ghép luận giải từ repo hororacle (NGUỒN DUY NHẤT) vào lib/composer/ ở một commit GHIM.
//   node scripts/sync-composer.mjs [<sha>] [--repo /path/to/hororacle]
// Mặc định sha = HEAD của checkout hororacle. Đọc bằng `git show <sha>:<path>`, KHÔNG đọc thư mục đang làm việc,
// nên sửa dở chưa commit không bao giờ lọt vào. Ghi lib/composer/SOURCE.json (commit + sha256 từng file) — chiều ngược
// của scripts/sync-engine.mjs bên hororacle. KHÔNG sửa tay các file đã chép: `npm run check:composer` đòi sha256 khớp.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const OUT = join(process.cwd(), 'lib', 'composer');

/** [đường dẫn trong hororacle, đường dẫn đích dưới lib/composer/]. Giữ cấu trúc tương đối để import chéo không phải sửa. */
export function composerFiles(lsTree) {
  const comp = lsTree.filter((p) => /^composer\/(?:locale\/)?[^/]+\.(?:mjs|d\.mts)$/.test(p));
  const list = [...comp, 'lib/engine-core.mjs', 'lib/engine-core.d.mts'].map((p) => [
    p,
    `vendor/${p}`,
  ]);
  list.push(
    ['library/vi/thu-vien.json', 'data/vi/thu-vien.json'],
    ['library/sources/cach_cuc_all.json', 'data/sources/cach_cuc_all.json']
  );
  return list;
}

function main() {
  const args = process.argv.slice(2);
  let repo = process.env.HORORACLE_DIR || '/home/user/hororacle';
  let sha = '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--repo') repo = args[++i];
    else if (!args[i].startsWith('-')) sha = args[i];
  }
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { maxBuffer: 256 * 1024 * 1024 });
  const commit = git('rev-parse', sha || 'HEAD')
    .toString()
    .trim();
  const tree = git('ls-tree', '-r', '--name-only', commit).toString().split('\n').filter(Boolean);
  const files = {};
  for (const [src, dest] of composerFiles(tree)) {
    if (!tree.includes(src)) throw new Error(`hororacle@${commit.slice(0, 7)} không có ${src}`);
    const buf = git('show', `${commit}:${src}`);
    const to = join(OUT, dest);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, buf);
    files[dest] = {
      path: src,
      sha256: createHash('sha256').update(buf).digest('hex'),
      bytes: buf.length,
    };
  }
  const meta = {
    repo: 'hororacle',
    commit,
    note: 'Chép nguyên văn bằng scripts/sync-composer.mjs. KHÔNG sửa tay — sửa ở hororacle rồi sync lại.',
    files,
  };
  writeFileSync(join(OUT, 'SOURCE.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(`✓ composer ← hororacle@${commit.slice(0, 7)} (${Object.keys(files).length} file)`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
