import test from 'node:test';
import assert from 'node:assert/strict';
import {migrationImages, migrationWidths, migrationKey} from '../lib/media/r2-migration.js';
const base = {id: 'abc', url: 'https://res.cloudinary.com/demo/image/upload/v1/test.png', resourceType: 'image', deliveryType: 'upload', format: 'png', bytes: 100, publicId: 'cover/test'};
test('only plans referenced public originals; excludes QR, private, special and foreign assets', () => {
 const candidates = [base, {...base, id: 'qr', publicId: 'events/a/guest-photos/photo'}, {...base, id: 'private', deliveryType: 'private'}, {...base, id: 'foreign', url: base.url.replace('/demo/', '/other/')}, {...base, id: 'special', url: base.url.replace('/v1/', '/c_fill,w_800/v1/')}];
 const refs = candidates.map(a => ({url: a.url, references: ['event:123:publicData.cover']}));
 assert.deepEqual(migrationImages(candidates, refs, 'demo').map(a => a.id), ['abc']);
 assert.deepEqual(migrationImages([base], [{url: base.url, references: ['cloudinary-library']}], 'demo'), []);
});
test('does not upscale or generate duplicate widths, and refuses unsafe object identities', () => {
 assert.deepEqual(migrationWidths(300), [300]);
 assert.deepEqual(migrationWidths(1000), [480, 800, 1000]);
 assert.deepEqual(migrationWidths(4000), [480, 800, 1200, 1600]);
 assert.equal(migrationKey(base), 'cloudinary/image/abc/original.png');
 assert.throws(() => migrationKey({...base, id: '../test'}));
});
