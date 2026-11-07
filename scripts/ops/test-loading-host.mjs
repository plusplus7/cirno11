import {test} from 'node:test';
import assert from 'node:assert/strict';
import {policyErrors,isHashedGenerated} from './verify-loading-host.mjs';

test('recognizes only known content-addressed public generated paths',()=>{
 assert.equal(isHashedGenerated('/generated/covers/0123456789abcdefabcd-960.avif'),true);
 assert.equal(isHashedGenerated('/generated/images/home-entry-0123456789-960.avif'),true);
 assert.equal(isHashedGenerated('/generated/carriage/photos/'+'a'.repeat(64)+'.webp'),true);
 for(const p of ['/generated/covers/current.avif','/generated/images/home-entry.jpg','/generated/stable.json','/.cache/article-covers/a.bin'])assert.equal(isHashedGenerated(p),false);
});
test('requires revalidation for stable documents and private API responses',()=>{
 assert(policyErrors('/',200,{}).length);
 assert.deepEqual(policyErrors('/',200,{'cache-control':'no-cache'}),[]);
 assert(policyErrors('/data/carriage-scene.json',200,{'cache-control':'max-age=31536000, immutable'}).length);
 assert(policyErrors('/api/session',200,{'cache-control':'public, max-age=100'}).length);
 assert(policyErrors('/api/carriage-map',401,{}).length);
 assert.deepEqual(policyErrors('/api/carriage-map',401,{'cache-control':'private, no-store'}),[]);
});
test('requires immutable caching only for hashed content and bounded mutable media',()=>{
 assert(policyErrors('/generated/covers/0123456789abcdefabcd-960.webp',200,{}).length);
 assert.deepEqual(policyErrors('/generated/covers/0123456789abcdefabcd-960.webp',200,{'cache-control':'max-age=31536000, public, immutable'}),[]);
 assert(policyErrors('/media/photos/thumbnails/current.webp',200,{'cache-control':'public, max-age=31536000, immutable'}).length);
 assert.deepEqual(policyErrors('/media/photos/thumbnails/current.webp',200,{'cache-control':'public, max-age=3600, must-revalidate'}),[]);
});
