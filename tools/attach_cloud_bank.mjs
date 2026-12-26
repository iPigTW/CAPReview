#!/usr/bin/env node
/**
 * Attach the cloud question bank to an Expo web export so the same static
 * deployment serves both the SPA and /bank/* (manifest, JSON, atlas images).
 *
 * Usage: node tools/attach_cloud_bank.mjs dist-web
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const destArg = process.argv[2] || path.join(repo, 'mobile', 'dist-web');
const dist = path.resolve(process.cwd(), destArg);
const src = path.join(repo, 'cloud', 'bank');
const dest = path.join(dist, 'bank');

if (!fs.existsSync(path.join(src, 'manifest.json'))) {
  console.error('Missing cloud/bank/manifest.json. Run: python tools/build_cloud_bank.py');
  process.exit(1);
}
if (!fs.existsSync(dist)) {
  console.error(`Web export directory not found: ${dist}`);
  process.exit(1);
}
fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(dest, 'manifest.json'), 'utf8'));
console.log(`attached cloud bank ${manifest.version} -> ${path.relative(repo, dest)}`);
