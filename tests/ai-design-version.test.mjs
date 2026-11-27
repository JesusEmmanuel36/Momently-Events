import test from 'node:test';import assert from 'node:assert/strict';
import {assertDesignClientVersion,DESIGN_CLIENT_VERSION} from '../lib/ai/design-version.js';
test('old design editors stop before generation, with a recoverable update instruction',()=>{
 for(const version of [null,'older']){const request=new Request('https://example.com/api/admin/ai/cover',{headers:version?{'x-momently-design-version':version}:{}});assert.throws(()=>assertDesignClientVersion(request),error=>error.status===409&&error.message.includes('No se inició ninguna generación'));}
 assert.doesNotThrow(()=>assertDesignClientVersion(new Request('https://example.com/api/admin/ai/cover',{headers:{'x-momently-design-version':DESIGN_CLIENT_VERSION}})));
});
