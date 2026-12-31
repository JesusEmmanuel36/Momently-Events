// Offline, resumable image migration. No Firebase writes or Cloudinary deletions.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFile, writeFile, rename, mkdir, open, unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import {S3Client, HeadObjectCommand, PutObjectCommand, GetObjectCommand} from '@aws-sdk/client-s3';
import {migrationImages, migrationWidths, migrationKey} from '../../lib/media/r2-migration.js';
const root = fileURLToPath(new URL('../../', import.meta.url));
createRequire(import.meta.url)('@next/env').loadEnvConfig(root);
const args = process.argv.slice(2), apply = args.includes('--apply');
function option(name, fallback) { const index = args.indexOf(name); return index < 0 ? fallback : args[index + 1]; }
const limit = Number(option('--limit', '25'));
if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw Error('--limit must be 1..500');
const folder = path.resolve(option('--inventory', path.join(root, '.media-migration/inventory')));
const state = path.join(root, '.media-migration'), manifestPath = path.join(state, 'images-manifest.json');
const [assets, references] = await Promise.all(['cloudinary-originals.json', 'references.json'].map(name => readFile(path.join(folder, name), 'utf8').then(JSON.parse)));
const eligible = migrationImages(assets, references, process.env.CLOUDINARY_CLOUD_NAME);
const Bucket = process.env.R2_BUCKET?.trim(), account = process.env.R2_ACCOUNT_ID?.trim();
const base = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/$/, '');
if (!/^[a-f0-9]{32}$/i.test(account || '') || !Bucket || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) throw Error('Missing R2 configuration');
const publicUrl = new URL(base || 'https://invalid.invalid');
if (publicUrl.protocol !== 'https:' || publicUrl.username || publicUrl.password || publicUrl.search || publicUrl.hash || publicUrl.pathname !== '/' || !base) throw Error('Invalid R2_PUBLIC_BASE_URL');
let manifest = {version: 1, bucket: Bucket, publicBaseUrl: base, files: [], skipped: []};
try { manifest = JSON.parse(await readFile(manifestPath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
if (manifest.bucket !== Bucket || manifest.publicBaseUrl !== base || manifest.version !== 1) throw Error('Migration destination differs from the saved checkpoint');
const done = new Set(manifest.files.map(item => item.source)), skipped = new Set(manifest.skipped.map(item => item.source));
const pending = eligible.filter(item => !done.has(item.url) && !skipped.has(item.url));
console.log(JSON.stringify({dryRun: !apply, eligible: eligible.length, verified: done.size, review: skipped.size, pending: pending.length, batch: Math.min(limit, pending.length), batchSourceBytes: pending.slice(0, limit).reduce((n, a) => n + a.bytes, 0)}));
if (!apply) process.exit(0);
await mkdir(state, {recursive: true, mode: 0o700});
const lockPath = path.join(state, 'images.lock');
const lock = await open(lockPath, 'wx', 0o600).catch(error => { if (error.code === 'EEXIST') throw Error('Another migration may be running. Check before removing .media-migration/images.lock'); throw error; });
const client = new S3Client({region: 'auto', endpoint: `https://${account}.r2.cloudflarestorage.com`, credentials: {accessKeyId: process.env.R2_ACCESS_KEY_ID.trim(), secretAccessKey: process.env.R2_SECRET_ACCESS_KEY.trim()}, maxAttempts: 3});
const sha = value => createHash('sha256').update(value).digest('hex');
async function checkpoint() { await writeFile(manifestPath + '.tmp', JSON.stringify(manifest, null, 2), {mode: 0o600}); await rename(manifestPath + '.tmp', manifestPath); }
async function fetchOriginal(asset) {
 const response = await fetch(asset.url, {redirect: 'error', signal: AbortSignal.timeout(90000)});
 if (!response.ok) throw Error(`Source HTTP ${response.status}`);
 const chunks = []; let bytes = 0;
 for await (const chunk of response.body) { bytes += chunk.length; if (bytes > 25_000_000) throw Error('Source exceeded size limit'); chunks.push(chunk); }
 const body = Buffer.concat(chunks);
 if (body.length !== asset.bytes) throw Error('Source size changed since inventory; refresh inventory');
 return body;
}
async function store(Key, body, ContentType) {
 const digest = sha(body); let head;
 try { head = await client.send(new HeadObjectCommand({Bucket, Key})); } catch (error) { if (error.$metadata?.httpStatusCode !== 404) throw error; }
 if (head && (head.Metadata?.sha256 !== digest || head.ContentLength !== body.length)) throw Error('Destination conflict; no object overwritten');
 if (!head) await client.send(new PutObjectCommand({Bucket, Key, Body: body, ContentType, CacheControl: 'public,max-age=31536000,immutable', Metadata: {sha256: digest}, IfNoneMatch: '*'}));
 const result = await client.send(new GetObjectCommand({Bucket, Key}));
 if (sha(await result.Body.transformToByteArray()) !== digest) throw Error('R2 content hash mismatch');
 const delivery = await fetch(base + '/' + Key, {method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(30000)});
 if (!delivery.ok || Number(delivery.headers.get('content-length')) !== body.length || delivery.headers.get('content-type')?.split(';')[0] !== ContentType) throw Error('Public delivery verification failed');
 return {key: Key, bytes: body.length, sha256: digest, contentType: ContentType};
}
let completed = 0, sourceBytes = 0, largestBytes = 0;
try {
 await lock.writeFile(JSON.stringify({pid: process.pid, startedAt: new Date().toISOString()}));
 for (const asset of pending.slice(0, limit)) {
  const body = await fetchOriginal(asset);
  const metadata = await sharp(body, {limitInputPixels: 80_000_000, animated: true}).metadata();
  if ((metadata.pages || 1) > 1 || !metadata.width || !metadata.height) {
   manifest.skipped.push({source: asset.url, reason: 'Animated or unsupported metadata; original delivery preserved'}); await checkpoint(); continue;
  }
  const key = migrationKey(asset), mime = {jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif'}[asset.format.toLowerCase()];
  const original = await store(key, body, mime);
  const variants = [];
  for (const width of migrationWidths(metadata.autoOrient?.width || metadata.width)) {
   const optimized = await sharp(body, {limitInputPixels: 80_000_000}).rotate().resize({width, withoutEnlargement: true}).webp({quality: 85, alphaQuality: 100, effort: 4}).toBuffer();
   const info = await sharp(optimized).metadata();
   variants.push({...await store(key.replace(/original\.[^.]+$/, `webp-v1-${width}.webp`), optimized, 'image/webp'), width: info.width, height: info.height});
  }
  manifest.files.push({source: asset.url, assetId: asset.id, original, variants, verifiedAt: new Date().toISOString()});
  await checkpoint(); completed++; sourceBytes += body.length; largestBytes += variants.at(-1).bytes;
  console.log(JSON.stringify({completed, format: asset.format, sourceBytes: body.length, largestVariantBytes: variants.at(-1).bytes, alpha: Boolean(metadata.hasAlpha)}));
 }
 console.log(JSON.stringify({completed, sourceBytes, largestVariantBytes: largestBytes, reductionPercent: sourceBytes ? Math.round((1 - largestBytes / sourceBytes) * 100) : 0, deliveryChanged: false}));
} finally { client.destroy(); await lock.close(); await unlink(lockPath); }
