import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getCaseImageUrl, getCaseImageSrcSet } from '../src/utils/caseImageUtils.js';

const base = 'https://raw.githubusercontent.com/sangwonbag/dongk-site/';
for (const [sha, stem, count] of [
  ['1545be85098cdb9c5bfd817be429a8eaaac25d75', 'gongse-lx-53603', 5],
  ['f4f422e2568db19e344caae4e78e23792a5b3480', 'banggyo-kcc-ts5535m', 3],
]) {
  test(stem + ' complete gallery', () => {
    for (let i = 1; i <= count; i++) {
      const path = '/images/cases/' + stem + '-20261229-0' + i + '.webp';
      const url = base + sha + '/public' + path;
      for (const size of ['400','800','1600','original']) assert.equal(getCaseImageUrl(url,size),path);
      assert.equal(getCaseImageSrcSet(url),'');
      const bytes = readFileSync(new URL('../public' + path, import.meta.url));
      assert.equal(bytes.toString('ascii',8,12),'WEBP');
      assert.equal(bytes.readUInt32LE(4)+8,bytes.length);
      for (const other of [url.replace(sha,'main'),url+'?version=2',url.replace('githubusercontent','example'),path])
        assert.equal(getCaseImageUrl(other),other);
    }
  });
}
test('preserve legacy and storage variants',()=>{
  assert.equal(getCaseImageUrl(null),'/images/no-image.svg');
  assert.match(getCaseImageSrcSet('/images/시공사례/2025.07.14/photo.jpg'),/thumb-400.*thumb-800/);
  assert.match(getCaseImageSrcSet('https://example.org/storage/v1/object/public/x/a.jpg'),/width=400.*width=800/);
});
