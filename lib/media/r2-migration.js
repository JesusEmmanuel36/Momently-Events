// Migration planning only. Never changes saved event URLs.
import {plainCloudinaryUpload} from './cloudinary.js';
export const MIGRATION_WIDTHS = Object.freeze([480, 800, 1200, 1600]);
export function migrationImages(assets, references, cloud) {
 const used = new Set(references.filter(item => item.references?.some(ref => ref.startsWith('event:'))).map(item => item.url));
 return assets.filter(asset => {
  const parsed = plainCloudinaryUpload(asset.url);
  return used.has(asset.url) && asset.resourceType === 'image' && asset.deliveryType === 'upload'
   && /^[a-zA-Z0-9_-]+$/.test(asset.id) && /^(jpe?g|png|webp|avif)$/i.test(asset.format)
   && asset.bytes > 0 && asset.bytes <= 25_000_000 && parsed?.prefix === `https://res.cloudinary.com/${cloud}/image/upload/`
   && !/(?:^|\/)guest-photos(?:\/|$)/i.test(asset.publicId || '');
 });
}
export function migrationWidths(width) {
 if (!Number.isInteger(width) || width < 1) throw Error('Invalid image width');
 return [...new Set(MIGRATION_WIDTHS.map(value => Math.min(value, width)))];
}
export function migrationKey(asset) {
 if (!/^[a-zA-Z0-9_-]+$/.test(asset.id) || !/^(jpe?g|png|webp|avif)$/i.test(asset.format)) throw Error('Invalid asset identity');
 return `cloudinary/image/${asset.id}/original.${asset.format.toLowerCase()}`;
}
