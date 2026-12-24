import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildSeoCatalog,getSeoProductKeys} from '../scripts/lib/seoCatalog.mjs';
const rows = [
  {
    "id": 101939,
    "slug": "마루-동화-강마루_진테라_진-테라-맥스-브라운",
    "name": "브라운",
    "product_code": "브라운",
    "brand_id": 11,
    "category_id": 3,
    "thickness": "7.5T",
    "size_text": "190x1615mm",
    "unit": "1박스 (1.84 m²)",
    "image_url": "/images/Thumbnail_Image/materials/%EB%A7%88%EB%A3%A8/%EB%8F%99%ED%99%94/%EA%B0%95%EB%A7%88%EB%A3%A8/%EC%A7%84%ED%85%8C%EB%9D%BC/%EC%A7%84%20%ED%85%8C%EB%9D%BC%20%EB%A7%A5%EC%8A%A4/%EB%B8%8C%EB%9D%BC%EC%9A%B4.jpg",
    "description": "강마루_진테라_진 테라 맥스",
    "is_active": true,
    "brands": {
      "id": 11,
      "name": "동화"
    },
    "categories": {
      "id": 3,
      "name": "마루"
    }
  },
  {
    "id": 101938,
    "slug": "마루-동화-강마루_진테라_진-테라-맥스-브라운-2",
    "name": "브라운 (2)",
    "product_code": "브라운 (2)",
    "brand_id": 11,
    "category_id": 3,
    "thickness": "7.5T",
    "size_text": "190x1615mm",
    "unit": "1박스 (1.84 m²)",
    "image_url": "/images/Thumbnail_Image/materials/%EB%A7%88%EB%A3%A8/%EB%8F%99%ED%99%94/%EA%B0%95%EB%A7%88%EB%A3%A8/%EC%A7%84%ED%85%8C%EB%9D%BC/%EC%A7%84%20%ED%85%8C%EB%9D%BC%20%EB%A7%A5%EC%8A%A4/%EB%B8%8C%EB%9D%BC%EC%9A%B4%20(2).jpg",
    "description": "강마루_진테라_진 테라 맥스",
    "is_active": true,
    "brands": {
      "id": 11,
      "name": "동화"
    },
    "categories": {
      "id": 3,
      "name": "마루"
    }
  },
  {
    "id": 102902,
    "slug": "벽지-개나리-합지-장폭-39382-3",
    "name": "39382-3 (2)",
    "product_code": "39382-3",
    "brand_id": 14,
    "category_id": 4,
    "thickness": null,
    "size_text": "93cm × 17.75m",
    "unit": "1롤",
    "image_url": "/images/Thumbnail_Image/materials/%EB%B2%BD%EC%A7%80/%EA%B0%9C%EB%82%98%EB%A6%AC/%ED%95%A9%EC%A7%80(%EC%9E%A5%ED%8F%AD)/39382-3.jpg",
    "description": "합지(장폭)",
    "is_active": true,
    "brands": {
      "id": 14,
      "name": "개나리"
    },
    "categories": {
      "id": 4,
      "name": "벽지"
    }
  },
  {
    "id": 102901,
    "slug": "벽지-개나리-합지-장폭-39382-3-2",
    "name": "39382-3 (2)",
    "product_code": "39382-3 (2)",
    "brand_id": 14,
    "category_id": 4,
    "thickness": null,
    "size_text": "93cm × 17.75m",
    "unit": "1롤",
    "image_url": "/images/Thumbnail_Image/materials/%EB%B2%BD%EC%A7%80/%EA%B0%9C%EB%82%98%EB%A6%AC/%ED%95%A9%EC%A7%80(%EC%9E%A5%ED%8F%AD)/39382-3%20(2).jpg",
    "description": "합지(장폭)",
    "is_active": true,
    "brands": {
      "id": 14,
      "name": "개나리"
    },
    "categories": {
      "id": 4,
      "name": "벽지"
    }
  },
  {
    "id": 102976,
    "slug": "벽지-개나리-합지-장폭-39394-2",
    "name": "39394-2 (2)",
    "product_code": "39394-2",
    "brand_id": 14,
    "category_id": 4,
    "thickness": null,
    "size_text": "93cm × 17.75m",
    "unit": "1롤",
    "image_url": "/images/Thumbnail_Image/materials/%EB%B2%BD%EC%A7%80/%EA%B0%9C%EB%82%98%EB%A6%AC/%ED%95%A9%EC%A7%80(%EC%9E%A5%ED%8F%AD)/39394-2.jpg",
    "description": "합지(장폭)",
    "is_active": true,
    "brands": {
      "id": 14,
      "name": "개나리"
    },
    "categories": {
      "id": 4,
      "name": "벽지"
    }
  },
  {
    "id": 102975,
    "slug": "벽지-개나리-합지-장폭-39394-2-2",
    "name": "39394-2 (2)",
    "product_code": "39394-2 (2)",
    "brand_id": 14,
    "category_id": 4,
    "thickness": null,
    "size_text": "93cm × 17.75m",
    "unit": "1롤",
    "image_url": "/images/Thumbnail_Image/materials/%EB%B2%BD%EC%A7%80/%EA%B0%9C%EB%82%98%EB%A6%AC/%ED%95%A9%EC%A7%80(%EC%9E%A5%ED%8F%AD)/39394-2%20(2).jpg",
    "description": "합지(장폭)",
    "is_active": true,
    "brands": {
      "id": 14,
      "name": "개나리"
    },
    "categories": {
      "id": 4,
      "name": "벽지"
    }
  }
];
const config=JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
const pairs=[[101938,101939],[102901,102902],[102975,102976]];
test('three observed photo-copy pairs consolidate to original SEO routes',()=>{
 const catalog=buildSeoCatalog({localProducts:[],databaseRows:rows});
 assert.equal(catalog.length,3);
 for(const [copyId,originalId] of pairs){
  const copy=rows.find(row=>row.id===copyId), original=rows.find(row=>row.id===originalId);
  const p=catalog.find(row=>row.id===original.slug);
  assert.ok(p);
  assert.equal(p.code,original.product_code);
  assert.ok(!p.name.endsWith('(2)'));
  assert.ok(getSeoProductKeys(p).includes(copy.slug));
  assert.ok(getSeoProductKeys(p).includes(String(copyId)));
  assert.ok(!catalog.some(row=>row.id===copy.slug));
  assert.ok(config.redirects.some(rule=>rule.source==='/materials/'+encodeURIComponent(copy.slug) && rule.destination==='/materials/'+encodeURIComponent(original.slug) && rule.permanent));
 }
});
test('changed dimensions on a reviewed pair fail closed',()=>{
 const changed=rows.map(row=>row.id===102901?{...row,size_text:'different'}:row);
 assert.throws(()=>buildSeoCatalog({localProducts:[],databaseRows:changed}),/Review SEO product pair/);
});
test('unreviewed suffix stays a separate product',()=>{
 const example=rows[0];
 const distinct=[{...example,id:900001,slug:'unreviewed-product',name:'Test',product_code:'TEST'},{...example,id:900002,slug:'unreviewed-product-2',name:'Test (2)',product_code:'TEST (2)'}];
 assert.equal(buildSeoCatalog({localProducts:[],databaseRows:distinct}).length,2);
});

import { REVIEWED_PHOTO_COPIES, seoCanonicalProductId } from '../src/data/seoCanonicalProduct.mjs';
test('hydrated SEO resolves original/copy slugs and numeric IDs to the same original',()=>{
 for(const {original,copy,originalId,copyId} of REVIEWED_PHOTO_COPIES){
  for(const route of [original,copy,originalId,copyId]) assert.equal(seoCanonicalProductId(route),original);
 }
 assert.equal(seoCanonicalProductId('unreviewed-product-2'),'unreviewed-product-2');
});
