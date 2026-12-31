import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Plus } from 'lucide-react';
import './WallpaperInquiries.css';

export default function WallpaperInquiries({ lines, selected = [], onAdd }) {
  if (!lines.length) return null;
  return (
    <section className="lx-wall-quotes" aria-label="LX 방염벽지 가격 문의">
      {lines.map(item => {
        const added = selected.some(line => line.id === item.id);
        const label = 'LX ' + item.name + ' 가격 문의';
        return (
          <div className="lx-wall-quote" key={item.id}>
            <div>
              <span>LX 방염벽지</span>
              <strong>{item.name}</strong>
              <small>롤 단위</small>
            </div>
            {onAdd ? (
              <button type="button" disabled={added}
                aria-label={label + (added ? ' 추가됨' : ' 견적에 추가')}
                onClick={() => onAdd(item)}>
                {added ? <>추가됨 <Check size={16} aria-hidden="true" /></>
                  : <>가격 문의 <Plus size={16} aria-hidden="true" /></>}
              </button>
            ) : (
              <Link to="/estimate/request" aria-label={label}
                state={{ fromProduct: true, quoteItems: [item] }}>
                가격 문의 <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>
        );
      })}
    </section>
  );
}
