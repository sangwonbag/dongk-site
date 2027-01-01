import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { getAutoMatchedCover, safeEncodeURI, getSampleBookTarget, getOriginalPdfLink } from '../../utils/samplebookResolver';
import { getComputedBrand } from '../../utils/brandUtils';
import './SampleBookCard.css';
import { maruCatalogPath } from '../../utils/maruCatalogSeo';
import { SamplebookToggle } from './SharedSamplebookControls';

const SampleBookCard = ({ book, onClick, shareSelected, onShareToggle }) => {
    const autoCover = getAutoMatchedCover(book);
    const rawCover = book.cover || book.thumbnail || autoCover;
    const coverSrc = rawCover ? safeEncodeURI(rawCover) : '';
    const rawBrandName = getComputedBrand(book);
    const brandName = rawBrandName.replace(/^LX(\s|$)/, 'LX하우시스$1');
    const target = getSampleBookTarget(book);
    const catalogDetails = maruCatalogPath(book);
    const originalPdf = getOriginalPdfLink(book);

    return (
        <div 
            className={`sb-card ${target.isVerified ? 'is-verified' : 'is-unverified'}${shareSelected ? ' is-chosen' : ''}`} 
            onClick={() => onClick(book)}
        >
            <div className="sb-card-cover">
                {coverSrc ? (
                    <img
                        src={coverSrc}
                        alt={`${book.brand ? `${book.brand} ` : ''}${book.title} 샘플북 표지`}
                        loading="lazy"
                        style={{ objectFit: book.coverFit || undefined }}
                        onError={(e) => {
                            e.target.style.display = 'none';
                            if (e.target.nextSibling) {
                                e.target.nextSibling.style.display = 'flex';
                            }
                        }}
                    />
                ) : null}

                <div
                    className="sb-cover-placeholder"
                    style={{ display: coverSrc ? 'none' : 'flex' }}
                >
                    <div className="sb-placeholder-content">
                        <span className="sb-placeholder-brand">{brandName}</span>
                        <span className="sb-placeholder-title">{book.title}</span>
                    </div>
                </div>

                <div className="sb-badges">
                    {book.isNew && <div className="sb-badge-new">NEW</div>}
                </div>
            </div>
            <div className="sb-card-info">
                <div className="sb-brand-tag">{brandName}</div>
                <div className="sb-card-title">{book.title}</div>
                <div className="sb-card-desc">{book.description}</div>
                {originalPdf && (
                    <a className="sb-original-pdf" href={originalPdf.url} target="_blank" rel="noopener noreferrer"
                       onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
                        {originalPdf.label} ↗
                    </a>
                )}
                {catalogDetails && (
                    <a className="sb-catalog-detail-link" href={catalogDetails}
                       onClick={e => e.stopPropagation()}>{book.title} 카탈로그 정보</a>
                )}
                <div className="sb-card-footer catalog-action-row">
                    <button type="button" className={`sb-open-btn catalog-view-btn ${target.status}`}
                            onClick={e => { e.stopPropagation(); onClick(book); }}>
                        {target.buttonText} <ArrowUpRight size={14} aria-hidden="true" />
                    </button>
                    <SamplebookToggle selected={shareSelected} onToggle={onShareToggle} />
                </div>
                <Link className="sb-quote-link" to="/estimate/request"
                      state={{ requestMemo: [brandName, book.category, book.title].filter(Boolean).join(' · ') + ' 샘플북 상담 요청' }}
                      aria-label={book.title + ' 샘플북으로 견적 문의'}
                      onClick={e => e.stopPropagation()}>
                    이 샘플북으로 견적 문의
                </Link>
            </div>
        </div>
    );
};

export default SampleBookCard;
