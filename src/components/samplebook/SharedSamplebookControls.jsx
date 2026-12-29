import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { BookmarkPlus, BookmarkCheck, Share2, MessageCircle, Phone, FileText } from "lucide-react";
import { cleanRefs, toggleRef, MAX_SHARE_ITEMS, SHARE_PATH, DRAFT_KEY } from "../../utils/sharedSamplebook.mjs";
import "./SharedSamplebook.css";
import { KAKAO_CHAT_URL, OFFICE_PHONE } from "../../constants/contact";
const EVENT = "dkfloor:samplebook-draft";
let memory = [];
function readDraft() {
  try {
    const value = localStorage.getItem(DRAFT_KEY);
    if (value !== null) memory = cleanRefs(JSON.parse(value));
  } catch { /* in-memory fallback */ }
  return memory;
}
export function useSamplebookDraft() {
  const [refs, setRefs] = useState(readDraft);
  const [notice, setNotice] = useState("");
  const change = useCallback((ref) => {
    const old = readDraft();
    const next = toggleRef(old, ref);
    if (next.length === old.length && !old.includes(ref)) {
      setNotice("공유 목록은 최대 12개까지 담을 수 있습니다. 기존 자재를 빼고 다시 시도해 주세요.");
      return;
    }
    memory = next;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(next)); } catch { /* in-memory fallback */ }
    setRefs(next);
    setNotice("");
    window.dispatchEvent(new Event(EVENT));
  }, []);
  useEffect(() => {
    const sync = () => setRefs(readDraft());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  return { refs, change, notice };
}
export function CatalogContactLinks({ quoteState, label = "자재·시공 상담" }) {
  return <nav className="catalog-contact-links" aria-label={label}>
    <Link to="/estimate/request" state={quoteState}><FileText size={15} aria-hidden="true" /> 견적 문의</Link>
    <a href={KAKAO_CHAT_URL} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} aria-hidden="true" /> 카톡 문의</a>
    <a href={"tel:" + OFFICE_PHONE.replace(/-/g, "")}><Phone size={15} aria-hidden="true" /> 전화 문의</a>
  </nav>;
}
export function SamplebookDraftBar({ draft }) {
  return <section className="sharebook-bar" aria-label="공유 샘플북">
    <div className="sharebook-bar-copy"><strong>나만의 공유 샘플북</strong><p>자재를 담아 사진·규격을 비교하고 공유하세요. 공유 목록에는 가격이 표시되지 않습니다.</p>
      {draft.notice && <p role="status" className="sharebook-notice">{draft.notice}</p>}
    </div>
    <Link className="sharebook-primary" to={SHARE_PATH}><Share2 size={17} aria-hidden="true" /> 담은 목록 {draft.refs.length}/{MAX_SHARE_ITEMS}</Link>
    <CatalogContactLinks />
  </section>;
}
export function SamplebookToggle({ selected, onToggle, compact = false }) {
  if (!onToggle) return null;
  const Icon = selected ? BookmarkCheck : BookmarkPlus;
  return <button type="button" className="sharebook-toggle" aria-pressed={!!selected} aria-label={compact ? (selected ? "샘플북 담김" : "샘플북 담기") : undefined} onClick={e => { e.stopPropagation(); onToggle(); }}>
    <Icon size={16} aria-hidden="true" /> {compact ? (selected ? "담김" : "담기") : (selected ? "샘플북 담김" : "샘플북 담기")}
  </button>;
}

