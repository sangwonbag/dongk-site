const norm=v=>String(v??'').normalize('NFC').replace(/[\s-]/g,'').toUpperCase();
export function lookupProducts(rows, code, brand='') {
  const q=norm(code),b=norm(brand);
  if(!q)return {exact:[],candidates:[]};
  const exact=rows.filter(p=>norm(p.code)===q&&(!b||norm(p.brand)===b));
  const candidates=exact.length===1?rows.filter(p=>p.id!==exact[0].id&&norm(p.brand)===norm(exact[0].brand)&&norm(p.category)===norm(exact[0].category)&&(
    (norm(exact[0].line)&&norm(p.line)===norm(exact[0].line))||
    (norm(exact[0].size)&&norm(p.size)===norm(exact[0].size)&&norm(exact[0].thickness)&&norm(p.thickness)===norm(exact[0].thickness))
  )).slice(0,12):[];
  return {exact,candidates};
}
if(typeof document!=='undefined'){
  const form=document.querySelector('#lookup'),status=document.querySelector('#lookup-status'),matches=document.querySelector('#matches');
  let data,sequence=0;
  const list=(title,rows)=>{const h=document.createElement('h2'),ul=document.createElement('ul');h.textContent=title;ul.className='products';for(const p of rows){const li=document.createElement('li'),a=document.createElement('a'),small=document.createElement('small');a.href='/materials/'+encodeURIComponent(p.id);a.textContent=[p.brand,p.name,p.code].filter(Boolean).join(' ');small.textContent=[p.category,p.line,p.thickness,p.size].filter(Boolean).join(' · ');li.append(a,small);ul.append(li)}matches.append(h,ul)};
  form?.addEventListener('submit',async e=>{e.preventDefault();const seq=++sequence;matches.replaceChildren();status.textContent='공개 등록 목록 조회 중';const d=Object.fromEntries(new FormData(form));try{if(!data){const r=await fetch('/knowledge-assets/products.json');if(!r.ok)throw Error('상품 목록 연결 실패');data=await r.json()}if(seq!==sequence)return;const result=lookupProducts(data,d.code,d.brand);
    if(!result.exact.length){status.textContent='정확히 일치하는 공개 등록 품번이 없습니다. 미등록·공급 중단·단종 여부는 미확인입니다.';return;}
    status.textContent=result.exact.length+'개 등록 품번 확인 · 실제 재고와 제조사 생산 여부는 별도 확인 필요';
    list('등록된 정확한 품번',result.exact);if(result.candidates.length)list('같은 브랜드·종류의 비교 후보 (공식 대체품 아님)',result.candidates);
  }catch(error){if(seq===sequence)status.textContent='조회에 실패했습니다. 잠시 후 다시 시도해 주세요.'}});
}
