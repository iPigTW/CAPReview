#!/usr/bin/env node
/**
 * Cloudflare Pages uploader always ignores paths containing `node_modules`,
 * but Expo web exports keep fonts and images under `assets/node_modules/...`.
 * Rename that folder to `assets/vendor` and rewrite the literal references in
 * the exported bundles so every asset is deployed.
 *
 * Usage: node tools/fix_pages_assets.mjs mobile/dist-web
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] || 'mobile/dist-web';
const FROM = 'assets/node_modules';
const TO = 'assets/vendor';

const srcDir = path.join(root, FROM);
const dstDir = path.join(root, TO);
if (fs.existsSync(srcDir)) {
  fs.rmSync(dstDir, { recursive: true, force: true });
  fs.renameSync(srcDir, dstDir);
  console.log(`moved ${FROM} -> ${TO}`);
} else {
  console.log(`no ${FROM} directory (already processed?)`);
}

let rewrites = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(p);
    } else if (/\.(js|json|html)$/.test(entry.name)) {
      const text = fs.readFileSync(p, 'utf8');
      if (text.includes(FROM)) {
        fs.writeFileSync(p, text.split(FROM).join(TO));
        rewrites += 1;
      }
    }
  }
}
walk(root);
console.log(`rewrote references in ${rewrites} file(s)`);
