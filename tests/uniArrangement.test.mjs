import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { addDecoGrid, getUniArrangement } from '../src/utils/decoGrid.js';
import { previewLabel } from '../src/utils/carpetGallery.js';
import { scenesLast } from '../src/utils/scenesLast.js';

const catalog=JSON.parse(readFileSync(new URL('../public/images/catalog/uni/manifest.json', import.meta.url), 'utf8')).products;
test('all 116 literal Uni Deco SKUs receive exactly one correctly shaped second native SVG preview',()=>{
  assert.equal(catalog.length,116);
  for(const row of catalog){
    const product = {brand:'유니',category:'데코타일',code:row.code};
    const original='/images/catalog/uni/'+row.file;
    const scene='/images/cases/real-job.webp';
    const suffix=row.shape==='우드'?'plank':row.shape==='헤링본'?'herringbone':'2x2';
    const preview='/images/deco-grids/uni/'+row.code.toLowerCase().replace(/\s+/g,'')+'_'+suffix+'.svg';
    assert.equal(getUniArrangement(product),preview);
    assert.ok(existsSync(new URL('../public'+preview,import.meta.url)),preview);
    const ordered=addDecoGrid(product,[original,scene],{},new Set(),'');
    assert.deepEqual(ordered,[original,preview,scene]);
    assert.deepEqual(addDecoGrid(product,[original,preview,scene],{},new Set(),''),[original,preview,scene]);
    assert.deepEqual(scenesLast(ordered,[],[{url:scene}]),ordered);
    assert.deepEqual(addDecoGrid(product,[original,scene],{},new Set([preview]),''),[original,scene]);
    assert.match(previewLabel(preview),/예시/);
    assert.match(previewLabel(preview),/아님/);
  }
});
test('unverified brand/sku and other categories retain the existing gallery',()=>{
  for(const item of [{brand:'LX',category:'데코타일',code:'KWP 8745'},{brand:'유니',category:'마루',code:'KWP 8745'},{brand:'유니',category:'데코타일',code:'UNKNOWN'}]){
    assert.equal(getUniArrangement(item),null);
    assert.deepEqual(addDecoGrid(item,['original','scene'],{},new Set(),''),['original','scene']);
  }
  assert.deepEqual(addDecoGrid({brand:'유니',category:'데코타일',code:'KWP 8745'},['/images/no-image.svg'],{},new Set(),''),['/images/no-image.svg']);
});
