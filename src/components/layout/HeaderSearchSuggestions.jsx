import React, { useEffect, useState } from "react";
import { searchMaterials } from "../../utils/supabaseFetcher";
import { generateAutocompleteSuggestions, tokenizeSearchQuery, handleSearchRedirect } from "../../utils/searchUtils";
import { getSupabaseImageUrl } from "../../utils/getSupabaseImageUrl";

// Each mounted query owns its debounce and request. Closing the dropdown or
// changing its query/category cancels both, including late responses.
export function startHeaderSuggestionSearch(query, category, onResult) {
  const controller = new AbortController();
  const keyword = query.trim();
  const timer = keyword ? setTimeout(() => {
    searchMaterials(keyword, { category, limit: 8, signal: controller.signal })
      .then(items => {
        if (!controller.signal.aborted) onResult({ query: keyword, category, items });
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          console.warn(error);
          onResult({ query: keyword, category, items: [] });
        }
      });
  }, 300) : null;
  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}

function HighlightText({ text, highlight }) {
  if (!highlight || !text) return <>{text}</>;
  const tokens = tokenizeSearchQuery(highlight);
  if (tokens.length === 0) return <>{text}</>;
  const escapeRegExp = string => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  return <>{text.toString().split(regex).map((part, index) =>
    tokens.some(token => token.toLowerCase() === part.toLowerCase())
      ? <b key={index} style={{ color: 'var(--point-gold)', fontWeight: '700' }}>{part}</b>
      : part
  )}</>;
}

export function HeaderSuggestionResults({ query, category, result, onNavigate }) {
  const keyword = query.trim();
  const isCurrent = result?.query === keyword && result.category === category;
  const products = isCurrent ? result.items : [];
  const recommendations = isCurrent && products.length === 0 && category === "all"
    ? generateAutocompleteSuggestions(keyword) : [];

  return (
    <>
      {isCurrent && products.length > 0 && (
        <div className="search-results-list">
          {products.map(item => (
            <div key={item.id} className="search-result-item"
              onClick={() => onNavigate(`/materials/${encodeURIComponent(item.slug || item.id)}`)}>
              <div className="search-thumb">
                <img src={getSupabaseImageUrl(item.thumbnail)} alt={item.name} />
              </div>
              <div className="search-info">
                <div className="search-title-row">
                  <span className="search-brand-tag">{item.brand}</span>
                  <span className="search-code-text"><HighlightText text={item.code || item.name} highlight={query} /></span>
                  {item.line && <span className="search-line-tag">{item.line}</span>}
                </div>
                <div className="search-desc-row">
                  <span className="search-name-text"><HighlightText text={item.name} highlight={query} /></span>
                  {(item.thickness || item.specs?.size) && (
                    <span className="search-spec-text">{[item.thickness, item.specs?.size].filter(Boolean).join(' · ')}</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {recommendations.length > 0 && (
        <div className="search-recommendations-list">
          <div className="search-recommendation-title">추천 검색어</div>
          {recommendations.map((rec, index) => (
            <div key={index} className="search-recommendation-item"
              onClick={() => handleSearchRedirect(rec.query, onNavigate)}>
              {rec.badge && <span className="search-rec-badge">{rec.badge}</span>}
              <div className="search-rec-content">
                <div className="search-rec-title"><HighlightText text={rec.title || rec.query} highlight={query} /></div>
                {rec.subtitle && <div className="search-rec-sub">{rec.subtitle}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
      {isCurrent && products.length === 0 && recommendations.length === 0 && (
        <div className="search-empty">검색 결과가 없습니다.</div>
      )}
      {!isCurrent && <div className="search-empty loading">검색 중...</div>}
    </>
  );
}

export default function HeaderSearchSuggestions({ query, category, onNavigate }) {
  const [result, setResult] = useState(null);
  useEffect(() => startHeaderSuggestionSearch(query, category, setResult), [query, category]);
  return <HeaderSuggestionResults query={query} category={category} result={result} onNavigate={onNavigate} />;
}
