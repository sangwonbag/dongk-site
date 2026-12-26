import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Check, Plus, ArrowUpRight, Share2, Copy, MessageCircle, Phone, Trash2, Layers, Columns2 } from "lucide-react";
import { KAKAO_CHAT_URL, OFFICE_PHONE } from "../../constants/contact";
import MainLayout from "../../components/layout/MainLayout";
import SEO from "../../components/seo/SEO";
import { sampleBooks } from "../../data/samplebooks.db";
import { supabase } from "../../lib/supabaseClient";
import { getAutoMatchedCover, safeEncodeURI } from "../../utils/samplebookResolver";
import { getProductUnit } from "../../utils/brandUtils";
import { getProductImageCandidates } from "../../utils/productImageResolver";
import { fetchConstructionPreview } from "../../utils/constructionPreview";
import { getLocalMaterials, mapProductRow } from "../../utils/supabaseFetcher";
import { parseRef, readShare, sharePath, SHARE_PATH, publicComparisonFacts, comparableEntries } from "../../utils/sharedSamplebook.mjs";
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
    ...publicComparisonFacts(material), unit: getProductUnit(material), cover: publicCover(cover), casePhoto, url: "/materials/" + encodeURIComponent(material.id || id) };
}
function Photo({ src, alt }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} /> : <span>이미지 준비 중</span>;
}
const comparisonRows = [
  ["브랜드", "brand"], ["분류", "category"], ["품번", "code"],
  ["두께", "thickness"], ["규격", "size"], ["포장·단위", "packing"]
];
function MaterialComparison({ entries }) {
  const [showCases, setShowCases] = useState(false);
  const hasCases = entries.some(entry => entry.casePhoto);
  return <section className="sharebook-compare-panel" id="sharebook-comparison" aria-label="자재 비교">
    <div className="sharebook-compare-heading">
      <h2>자재 비교 <span>{entries.length}개</span></h2>
      {hasCases && <div className="sharebook-compare-switch" role="group" aria-label="비교 이미지">
        <button type="button" aria-pressed={!showCases} onClick={() => setShowCases(false)}>자재 사진</button>
        <button type="button" aria-pressed={showCases} onClick={() => setShowCases(true)}>시공사진</button>
      </div>}
    </div>
    <p className="sharebook-compare-hint">표를 좌우로 움직여 사진과 규격을 비교하세요. 미등록 정보는 ‘정보 없음’으로 표시합니다.</p>
    <div className="sharebook-compare-scroll" role="region" aria-label="자재별 사진 및 규격 비교표" tabIndex={0}>
      <table className="sharebook-compare-table">
        <thead><tr><th scope="col">자재</th>{entries.map(entry => <th scope="col" key={entry.ref}>
          <div className="sharebook-compare-photo">
            {showCases && !entry.casePhoto ? <span>등록된 시공사진 없음</span> : <Photo key={showCases ? "case" : "cover"} src={showCases ? entry.casePhoto : entry.cover} alt={entry.title + (showCases ? " 시공사진" : " 자재 사진")} />}
          </div>
          <div className="sharebook-compare-name">{entry.title}</div>
        </th>)}</tr></thead>
        <tbody>
          {comparisonRows.map(([label, key]) => <tr key={key}><th scope="row">{label}</th>{entries.map(entry => <td key={entry.ref}>{entry[key] || <span className="sharebook-compare-missing">정보 없음</span>}</td>)}</tr>)}
          <tr><th scope="row">상세 정보</th>{entries.map(entry => <td key={entry.ref}><Link className="sharebook-secondary" to={entry.url}>상품 상세 <ArrowUpRight size={13} aria-hidden="true" /></Link></td>)}</tr>
        </tbody>
      </table>
    </div>
  </section>;
}

export default function SharedSamplebook() {
  const { search } = useLocation();
  const share = useMemo(() => readShare(search), [search]);
  const draft = useSamplebookDraft();
  const refs = share.isShared ? share.refs : draft.refs;
  const refKey = JSON.stringify(refs);
  const [resolved, setResolved] = useState({ key: "", entries: [] });
  // App keys this page by search. Keep only recipient choices in this tab.
  const choiceKey = share.isShared && !share.picked ? "dk:recipient:v1:" + refKey : null;
  const [chosen, setChosen] = useState(() => {
    if (!choiceKey) return [];
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(choiceKey));
      return Array.isArray(saved) ? refs.filter(ref => saved.includes(ref)) : [];
    } catch { return []; }
  });
  useEffect(() => {
    if (!choiceKey) return;
    try {
      if (chosen.length) window.sessionStorage.setItem(choiceKey, JSON.stringify(chosen));
      else window.sessionStorage.removeItem(choiceKey);
    } catch { /* Storage blocked. In-memory selection still works. */ }
  }, [choiceKey, chosen]);
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const [compareOpen, setCompareOpen] = useState(false);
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
  const compareEntries = comparableEntries(entries);
  const available = entries.filter(item => !item.missing && !item.error).map(item => item.ref);
  const selected = available.filter(ref => chosen.includes(ref));
  const forwarding = share.isShared && !share.picked;
  const outgoing = forwarding ? selected : available;
  const url = outgoing.length ? new URL(sharePath(outgoing, forwarding || share.picked), window.location.origin).href : "";
  const quoteEntries = entries.filter(entry => outgoing.includes(entry.ref) && !entry.error && !entry.missing);
  const quoteItems = quoteEntries.filter(entry => entry.type === "p").map(entry => ({
    id: parseRef(entry.ref).id, name: entry.title, brand: entry.brand, category: entry.category,
    code: entry.code, spec: entry.size, thickness: entry.thickness, unit: entry.unit,
    thumbnail: entry.cover, quantity: 1
  }));
  const catalogueNames = quoteEntries.filter(entry => entry.type === "b").map(entry => [entry.brand, entry.title].filter(Boolean).join(" "));
  const quoteState = { quoteItems, workType: "상담 후 결정", requestMemo: catalogueNames.length ? "[관심 카탈로그] " + catalogueNames.join(", ") : "" };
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
  return <MainLayout hideFloatingContact>
    <SEO title={share.picked ? "고객이 선택한 자재 · 동경바닥재" : forwarding ? "추천받은 샘플북 · 동경바닥재" : "맞춤 공유 샘플북 · 동경바닥재"} description="동경바닥재에서 고른 자재와 브랜드 카탈로그를 함께 확인하세요." canonical={"https://dkfloor.co.kr" + SHARE_PATH} noindex />
    <section className="sharebook-page">
      <header className="sharebook-heading">
        <div>
          <h1>{share.picked ? "선택한 자재" : share.isShared ? "추천받은 샘플북" : "나만의 공유 샘플북"}</h1>
          <p>{share.picked ? "고객이 전달한 자재 목록입니다." : forwarding ? "마음에 드는 자재를 골라 선택 결과를 보내세요." : "고른 자재와 카탈로그를 한 번에 공유하세요."}</p>
        </div>
        {!!refs.length && <span className="sharebook-count"><Layers size={15} aria-hidden="true" /> {refs.length}개</span>}
      </header>
      <nav className="sharebook-nav" aria-label="자재 탐색">
        <Link to="/materials">자재찾기 <ArrowUpRight size={13} aria-hidden="true" /></Link>
        <Link to="/samplebooks">브랜드 샘플북 <ArrowUpRight size={13} aria-hidden="true" /></Link>
        {share.isShared && <Link to={SHARE_PATH}>내 샘플북 만들기 <ArrowUpRight size={13} aria-hidden="true" /></Link>}
      </nav>
      {draft.notice && !share.isShared && <p role="status">{draft.notice}</p>}
      {compareEntries.length >= 2 && <div className="sharebook-compare-control">
        <button type="button" className="sharebook-primary" aria-expanded={compareOpen} aria-controls="sharebook-comparison" onClick={() => setCompareOpen(open => !open)}><Columns2 size={17} aria-hidden="true" /> {compareOpen ? "비교 닫기" : `자재 ${compareEntries.length}개 나란히 비교`}</button>
        {!compareOpen && <span>사진, 품번, 두께, 규격, 포장·단위를 한눈에</span>}
      </div>}
      {compareOpen && compareEntries.length >= 2 && <MaterialComparison entries={compareEntries} />}

      {!refs.length ? <div className="sharebook-empty">{share.isShared ? "유효한 공유 자재가 없습니다." : "아직 담은 자재가 없습니다. 자재찾기나 브랜드 샘플북에서 담아 보세요."}</div> : loading ? <p role="status">자재 정보를 불러오는 중입니다.</p> : <div className="sharebook-grid">
        {entries.map(entry => {
          const isChosen = chosen.includes(entry.ref);
          return <article className={`sharebook-card${forwarding && isChosen ? " is-chosen" : ""}`} key={entry.ref}>
            {entry.missing || entry.error ? <div className="sharebook-card-body"><h2>{entry.error ? "자재 조회 실패" : "현재 조회할 수 없는 자재"}</h2><p>판매 상태 또는 연결을 확인해 주세요.</p>{entry.error && <button type="button" className="sharebook-secondary" onClick={() => { setResolved({ key: "", entries: [] }); setRetry(n => n + 1); }}>다시 조회</button>}</div> :
              <><div className={`sharebook-media${entry.casePhoto ? " has-case" : ""}`}>
                <figure className="sharebook-cover"><Photo src={entry.cover} alt={entry.title + " 표지 또는 자재 사진"} /></figure>
                {entry.casePhoto && <figure className="sharebook-case"><Photo src={entry.casePhoto} alt={entry.title + " 실제 시공사진"} /><figcaption>실제 시공사진</figcaption></figure>}
              </div>
              <div className="sharebook-card-body">
                <p className="sharebook-meta">{[entry.brand, entry.category].filter(Boolean).join(" · ")}{entry.type === "b" ? " · 카탈로그" : ""}</p>
                <h2>{entry.title}</h2>
                {entry.code && String(entry.code).trim() !== String(entry.title).trim() && <p className="sharebook-code">품번 {entry.code}</p>}
                <div className="sharebook-card-actions">
                  <Link className="sharebook-secondary" to={entry.url}>{entry.type === "b" ? "카탈로그 보기" : "상품 상세 보기"} <ArrowUpRight size={15} aria-hidden="true" /></Link>
                  {forwarding && <button type="button" className="sharebook-select" aria-pressed={isChosen} onClick={() => setChosen(old => old.includes(entry.ref) ? old.filter(ref => ref !== entry.ref) : [...old, entry.ref])}>{isChosen ? <Check size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}{isChosen ? "선택 완료" : entry.type === "b" ? "카탈로그 선택" : "이 자재 선택"}</button>}
                  {!share.isShared && <button type="button" className="sharebook-secondary sharebook-remove" onClick={() => draft.change(entry.ref)}><Trash2 size={15} aria-hidden="true" /> 목록에서 빼기</button>}
                </div>
              </div></>}
            {!share.isShared && (entry.missing || entry.error) && <div className="sharebook-card-body"><button type="button" className="sharebook-secondary sharebook-remove" onClick={() => draft.change(entry.ref)}>목록에서 빼기</button></div>}
          </article>;
        })}
      </div>}
      {!!refs.length && <section className="sharebook-sharebox" aria-label="샘플북 링크 만들기">
        <div className="sharebook-share-heading"><h2>{forwarding ? "선택 결과 보내기" : "샘플북 공유하기"}</h2><span className="sharebook-count">{outgoing.length}개</span></div>
        <p>{forwarding ? "선택한 자재만 링크에 담아 보낼 수 있어요." : "받는 사람은 로그인 없이 링크를 열 수 있어요."}</p>
        <div className="sharebook-actions"><button type="button" disabled={!url || loading} className="sharebook-primary" onClick={send}><Share2 size={17} aria-hidden="true" /> 카카오톡 등으로 공유</button><button type="button" disabled={!url || loading} className="sharebook-secondary" onClick={copy}><Copy size={16} aria-hidden="true" /> 링크 복사</button></div>
        {url && <><label htmlFor="sharebook-link">공유 링크</label><input id="sharebook-link" readOnly value={url} onFocus={e => e.target.select()} /></>}
        {notice && <p className="sharebook-feedback" role="status">{notice}</p>}
      </section>}
      {(share.isShared || refs.length > 0) && <section className="sharebook-contact" aria-label="동경바닥재 문의">
        <h2>자재·시공 상담</h2>
        <div className="sharebook-contact-actions"><Link className="sharebook-primary" to="/estimate/request" state={quoteState}>{quoteEntries.length > 0 ? `선택 자재 견적문의 (${quoteEntries.length})` : "무료 견적문의"} <ArrowUpRight size={15} aria-hidden="true" /></Link><a className="sharebook-secondary" href={KAKAO_CHAT_URL} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} aria-hidden="true" /> 카톡 문의</a><a className="sharebook-secondary" href={"tel:" + OFFICE_PHONE.replace(/-/g, "")}><Phone size={16} aria-hidden="true" /> 전화 문의</a></div>
      </section>}
      <p className="sharebook-footnote">공유 목록에는 가격이 표시되지 않습니다. 화면 색상은 실제 자재와 다를 수 있으니 재고 및 시공 가능 여부는 문의해 주세요.</p>
    </section>
  </MainLayout>;
}


