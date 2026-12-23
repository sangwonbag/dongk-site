import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import SEO from "../../components/seo/SEO";
import { sampleBooks } from "../../data/samplebooks.db";
import { supabase } from "../../lib/supabaseClient";
import { getAutoMatchedCover, safeEncodeURI } from "../../utils/samplebookResolver";
import { getProductImageCandidates } from "../../utils/productImageResolver";
import { fetchConstructionPreview } from "../../utils/constructionPreview";
import { getLocalMaterials, mapProductRow } from "../../utils/supabaseFetcher";
import { parseRef, readShare, sharePath, SHARE_PATH } from "../../utils/sharedSamplebook.mjs";
import { useSamplebookDraft } from "../../components/samplebook/SharedSamplebookControls";
import "../../components/samplebook/SharedSamplebook.css";

function publicCover(value) {
  if (typeof value !== "string" || !value) return "";
  if (value.startsWith("/") && !value.startsWith("//")) return safeEncodeURI(value);
  try { const url = new URL(value); return url.protocol === "https:" ? safeEncodeURI(value) : ""; } catch { return ""; }
}
async function loadEntry(ref) {
  const { type, id } = parseRef(ref);
  if (type === "b") {
    let book = sampleBooks.find(item => String(item.id) === id);
    if (!book && supabase) {
      const bySlug = await supabase.from("catalog_samplebooks").select("id,slug,title,brand,category,cover_url").eq("slug", id).maybeSingle();
      if (bySlug.error) throw bySlug.error;
      let row = bySlug.data;
      if (!row && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id)) {
        const byId = await supabase.from("catalog_samplebooks").select("id,slug,title,brand,category,cover_url").eq("id", id).maybeSingle();
        if (byId.error) throw byId.error;
        row = byId.data;
      }
      if (row) book = { id: row.slug || row.id, title: row.title, brand: row.brand, category: row.category, cover: row.cover_url };
    }
    return book ? { ref, title: book.title, brand: book.brand, category: book.category, cover: publicCover(book.cover || book.thumbnail || getAutoMatchedCover(book)), url: "/samplebooks?bookId=" + encodeURIComponent(book.id), type } : null;
  }
  // Explicit public columns only; prices and private product/customer information are never requested.
  let material, dbId;
  const numeric = /^[1-9][0-9]{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n;
  if (supabase) {
    const { data, error } = await supabase.from("products")
      .select("id,slug,name,product_code,thickness,size_text,unit,image_url,is_active,categories(name),brands(name)")
      .eq(numeric ? "id" : "slug", id).maybeSingle();
    if (error) throw error;
    if (data && data.is_active !== true) return null;
    if (data) { material = mapProductRow(data); dbId = data.id; }
    else if (numeric) return null;
  }
  if (!material && !numeric) {
    const items = await getLocalMaterials();
    material = items.find(item => item.active !== false && item.is_active !== false && [item.id, item.slug].some(value => String(value) === id));
  }
  if (!material) return null;
  const cover = getProductImageCandidates(material).find(value => publicCover(value)) || "";
  let casePhoto = "";
  if (supabase && dbId) {
    try { casePhoto = publicCover(await fetchConstructionPreview(supabase, dbId)); } catch { /* optional exact matched photo */ }
  }
  return { ref, type, title: material.name || material.productName || material.code || id, brand: material.brand, category: material.category,
    code: material.code || material.product_code, cover: publicCover(cover), casePhoto, url: "/materials/" + encodeURIComponent(material.id || id) };
}
function Photo({ src, alt }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} /> : <span>이미지 준비 중</span>;
}
export default function SharedSamplebook() {
  const { search } = useLocation();
  const share = useMemo(() => readShare(search), [search]);
  const draft = useSamplebookDraft();
  const refs = share.isShared ? share.refs : draft.refs;
  const refKey = JSON.stringify(refs);
  const [resolved, setResolved] = useState({ key: "", entries: [] });
  const [chosen, setChosen] = useState([]);
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    const ids = JSON.parse(refKey);
    const deadline = (ref) => {
      let timer;
      return Promise.race([loadEntry(ref), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), 9000); })])
        .finally(() => clearTimeout(timer));
    };
    Promise.all(ids.map(async ref => {
      try { return await deadline(ref) || { ref, missing: true }; }
      catch { return { ref, error: true }; }
    })).then(entries => { if (active) setResolved({ key: refKey, entries }); });
    return () => { active = false; };
  }, [refKey, retry]);
  const entries = resolved.key === refKey ? resolved.entries : [];
  const loading = refs.length > 0 && resolved.key !== refKey;
  const available = entries.filter(item => !item.missing && !item.error).map(item => item.ref);
  const selected = available.filter(ref => chosen.includes(ref));
  const forwarding = share.isShared && !share.picked;
  const outgoing = forwarding ? selected : available;
  const url = outgoing.length ? new URL(sharePath(outgoing, forwarding || share.picked), window.location.origin).href : "";
  const shareTitle = forwarding || share.picked ? "고객이 선택한 자재 · 동경바닥재" : "맞춤 공유 샘플북 · 동경바닥재";
  async function copy() {
    try { await navigator.clipboard.writeText(url); setNotice("링크를 복사했습니다. 카카오톡이나 문자에 붙여넣어 주세요."); }
    catch { setNotice("아래 링크를 길게 누르거나 선택해 직접 복사해 주세요."); }
  }
  async function send() {
    if (navigator.share) {
      try { await navigator.share({ title: shareTitle, text: shareTitle, url }); setNotice("공유 화면을 닫았습니다."); }
      catch (error) { if (error.name !== "AbortError") await copy(); }
    } else await copy();
  }
  return <MainLayout>
    <SEO title={shareTitle} description="동경바닥재에서 고른 자재와 브랜드 카탈로그를 함께 확인하세요." canonical={"https://dkfloor.co.kr" + SHARE_PATH} noindex />
    <main className="sharebook-page">
      <h1>{share.picked ? "선택한 자재" : share.isShared ? "추천받은 샘플북" : "나만의 공유 샘플북"}</h1>
      <p>{share.isShared ? (share.picked ? "고객이 선택해 전달한 자재 목록입니다." : "마음에 드는 자재를 선택하고 보내준 분에게 선택 결과를 공유하세요.") : "품번과 카탈로그를 확인한 후 링크를 고객에게 전달하세요."} 이 목록에는 가격이 표시되지 않습니다.</p>
      <nav className="sharebook-nav" aria-label="자재 탐색"><Link className="sharebook-secondary" to="/materials">자재찾기</Link><Link className="sharebook-secondary" to="/samplebooks">브랜드 샘플북</Link>{share.isShared && <Link className="sharebook-secondary" to={SHARE_PATH}>내 샘플북 만들기</Link>}</nav>
      {draft.notice && !share.isShared && <p role="status">{draft.notice}</p>}
      {!refs.length ? <div className="sharebook-empty">{share.isShared ? "유효한 공유 자재가 없습니다." : "아직 담은 자재가 없습니다. 자재찾기나 브랜드 샘플북에서 담아 보세요."}</div> : loading ? <p role="status">자재 정보를 불러오는 중입니다.</p> : <div className="sharebook-grid">
        {entries.map(entry => <article className="sharebook-card" key={entry.ref}>
          {entry.missing || entry.error ? <div className="sharebook-card-body"><h2>{entry.error ? "자재 조회 실패" : "현재 조회할 수 없는 자재"}</h2><p>판매 상태 또는 연결을 확인해 주세요.</p>{entry.error && <button type="button" className="sharebook-secondary" onClick={() => { setResolved({ key: "", entries: [] }); setRetry(n => n + 1); }}>다시 조회</button>}</div> :
            <><figure><Photo src={entry.cover} alt={entry.title + " 표지 또는 자재 사진"} /></figure><div className="sharebook-card-body">
              <p>{[entry.brand, entry.category].filter(Boolean).join(" · ")}{entry.type === "b" ? " · 카탈로그" : ""}</p>
              <h2>{entry.title}</h2>{entry.code && <p>품번 {entry.code}</p>}
              {entry.casePhoto && <div className="sharebook-case"><Photo src={entry.casePhoto} alt={entry.title + " 실제 시공사진"} /><span>실제 시공사진</span></div>}
              <Link className="sharebook-secondary" to={entry.url}>{entry.type === "b" ? "카탈로그 보기" : "상품 상세 보기"}</Link>
              {forwarding && <button type="button" className="sharebook-secondary" aria-pressed={chosen.includes(entry.ref)} onClick={() => setChosen(old => old.includes(entry.ref) ? old.filter(ref => ref !== entry.ref) : [...old, entry.ref])}>{chosen.includes(entry.ref) ? "선택 완료" : "이 자재 선택"}</button>}
            </div></>}
          {!share.isShared && <div className="sharebook-card-body"><button type="button" className="sharebook-secondary" onClick={() => draft.change(entry.ref)}>목록에서 빼기</button></div>}
        </article>)}
      </div>}
      {!!refs.length && <section className="sharebook-sharebox" aria-label="샘플북 링크 만들기">
        <h2>{forwarding ? "선택 결과 보내기" : "샘플북 공유하기"} ({outgoing.length}개)</h2>
        <p>{forwarding ? "선택한 자재만 담긴 링크를 복사하거나 카카오톡으로 보내세요." : "받는 사람은 로그인 없이 링크를 열 수 있습니다."}</p>
        <div className="sharebook-actions"><button type="button" disabled={!url || loading} className="sharebook-primary" onClick={send}>카카오톡 등으로 공유</button><button type="button" disabled={!url || loading} className="sharebook-secondary" onClick={copy}>링크 복사</button></div>
        {url && <><label htmlFor="sharebook-link">공유 링크</label><input id="sharebook-link" readOnly value={url} onFocus={e => e.target.select()} /></>}
        {notice && <p role="status">{notice}</p>}
      </section>}
      {share.isShared && <p><Link className="sharebook-primary" to="/estimate/request">동경바닥재에 견적 문의</Link></p>}
      <p>화면 색상은 실제 자재와 차이가 있을 수 있습니다. 재고와 시공 가능 여부는 문의해 주세요.</p>
    </main>
  </MainLayout>;
}
