import React, { useState } from "react";
import { Copy, MessageCircle, Phone } from "lucide-react";
import { KAKAO_CHAT_URL, OFFICE_PHONE } from "../../constants/contact";
import "./ConsultationLinks.css";

// Only the public selection is copied, and only on explicit request.
export default function ConsultationLinks({ items = [] }) {
  const [result, setResult] = useState(null);
  const text = items.map(item => {
    const product = [item.brand, item.code || item.product_code || item.name, item.selectedSize].filter(Boolean);
    if (!product.length) return "";
    return [...product, item.quantity && `${item.quantity}${item.unit || "개"}`].filter(Boolean).join(" ");
  }).filter(Boolean).join("\n");

  async function copySelection() {
    try {
      await navigator.clipboard.writeText(text);
      setResult({ text, copied: true });
    } catch {
      setResult({ text, copied: false });
    }
  }

  return (
    <div className="dk-consult-links" role="group" aria-label="바로 상담">
      <div className="dk-consult-actions">
        <a href={`tel:${OFFICE_PHONE}`} className="dk-consult-phone">
          <Phone size={16} aria-hidden="true" />전화 상담
        </a>
        <a href={KAKAO_CHAT_URL} target="_blank" rel="noopener noreferrer" className="dk-consult-kakao"
          aria-label="카카오톡 상담 (새 창)">
          <MessageCircle size={16} fill="currentColor" aria-hidden="true" />카톡 상담
        </a>
      </div>
      {text && <button type="button" className="dk-consult-copy" onClick={copySelection}>
        <Copy size={14} aria-hidden="true" />상담용 품번·수량 복사
      </button>}
      {text && result?.text === text && <div className="dk-consult-status" role="status">
        {result.copied ? "복사했어요. 카톡 상담창에 붙여넣어 주세요." : <>
          아래 내용을 직접 복사해 주세요.
          <textarea readOnly aria-label="복사할 자재 정보" value={text} onFocus={e => e.target.select()} />
        </>}
      </div>}
    </div>
  );
}
