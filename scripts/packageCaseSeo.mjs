import fs from 'node:fs';
import {loadSeoCatalog} from './lib/seoCatalog.mjs';

// Package only the verified non-case sitemap and public product link fields.
const products=(await loadSeoCatalog(process.cwd())).map(({id,_seoAliases,brand,name,code})=>({id,_seoAliases,brand,name,code}));
const xml=fs.readFileSync('dist/sitemap.xml','utf8').replace(/<url>\s*<loc>https:\/\/dkfloor\.co\.kr\/knowledge\/cases\/c-[a-f0-9]+<\/loc>[\s\S]*?<\/url>\s*/g,'');
if(xml.includes('/knowledge/cases/c-')||!xml.includes('/knowledge/cases</loc>'))throw Error('Unexpected sitemap format');
fs.writeFileSync('case-runtime.json',JSON.stringify({xml,products}));
// Static files take precedence over rewrites. Remove only generated outputs.
fs.unlinkSync('dist/sitemap.xml');
fs.unlinkSync('dist/knowledge/cases.html');
fs.rmSync('dist/knowledge/cases',{recursive:true,force:true});
