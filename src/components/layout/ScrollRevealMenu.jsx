import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { preloadRoute } from '../../utils/routePreloader';
import './ScrollRevealMenu.css';

export default function ScrollRevealMenu({ quoteState }) {
  const [isVisible, setVisible] = useState(false);
  const { pathname } = useLocation();

  // Hide the reveal menu entirely on admin routes
  const isAdminRoute = pathname.startsWith('/admin') || pathname.startsWith('/admin-orders');

  useEffect(() => {
    if (isAdminRoute) {
      setVisible(false);
      return;
    }

    let lastScrollY = window.scrollY;
    let ticking = false;
    let isCurrentlyVisible = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY;
          const diff = currentScrollY - lastScrollY;

          // 1. Hide if scrolled near top (less than 80px)
          if (currentScrollY < 80) {
            if (isCurrentlyVisible) {
              isCurrentlyVisible = false;
              setVisible(false);
            }
          } 
          // 2. Otherwise detect scroll direction if distance scrolled is over 10px
          else if (Math.abs(diff) > 10) {
            if (diff > 0 && !isCurrentlyVisible) {
              // Scrolled down -> reveal menu (only trigger state update if changed)
              isCurrentlyVisible = true;
              setVisible(true);
            } else if (diff < 0 && isCurrentlyVisible) {
              // Scrolled up -> hide menu (only trigger state update if changed)
              isCurrentlyVisible = false;
              setVisible(false);
            }
            lastScrollY = currentScrollY;
          }

          ticking = false;
        });

        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [isAdminRoute]);

  if (isAdminRoute) return null;

  return (
    <div className={`scroll-reveal-menu ${isVisible ? 'is-visible' : ''}`}>
      <div className="scroll-reveal-menu-inner">
        <Link 
          to="/" 
          className="scroll-reveal-menu-logo" 
          aria-label="동경바닥재 홈"
          onMouseEnter={() => preloadRoute('/')}
        >
          DK Floor
        </Link>
        <nav className="scroll-reveal-menu-nav" aria-label="상단 스크롤 메뉴">
          <Link 
            to="/" 
            className={`scroll-reveal-menu-link ${pathname === '/' ? 'active' : ''}`}
            onMouseEnter={() => preloadRoute('/')}
          >
            홈
          </Link>
          <Link 
            to="/materials" 
            className={`scroll-reveal-menu-link ${pathname.startsWith('/materials') ? 'active' : ''}`}
            onMouseEnter={() => preloadRoute('/materials')}
            onTouchStart={() => preloadRoute('/materials')}
          >
            자재찾기
          </Link>
          <Link 
            to="/samplebooks" 
            className={`scroll-reveal-menu-link ${pathname.startsWith('/samplebooks') ? 'active' : ''}`}
            onMouseEnter={() => preloadRoute('/samplebooks')}
            onTouchStart={() => preloadRoute('/samplebooks')}
          >
            샘플북
          </Link>
          <Link 
            to="/cases" 
            className={`scroll-reveal-menu-link ${pathname.startsWith('/cases') ? 'active' : ''}`}
            onMouseEnter={() => preloadRoute('/cases')}
            onTouchStart={() => preloadRoute('/cases')}
          >
            시공사례
          </Link>
          <Link 
            to="/estimate/request" 
            state={quoteState}
            className={`scroll-reveal-menu-link ${pathname.startsWith('/estimate') ? 'active' : ''}`}
            onMouseEnter={() => preloadRoute('/estimate')}
            onTouchStart={() => preloadRoute('/estimate')}
          >
            견적문의
          </Link>
        </nav>
        <Link 
          to="/estimate/request" 
          state={quoteState}
          className="scroll-reveal-menu-cta"
          onMouseEnter={() => preloadRoute('/estimate')}
          onTouchStart={() => preloadRoute('/estimate')}
        >
          빠른 견적 신청
        </Link>
      </div>
    </div>
  );
}
