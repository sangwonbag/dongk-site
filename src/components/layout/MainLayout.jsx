import React from "react";
import { useLocation } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import MobileAppHeader from "./MobileAppHeader";
import MobileBottomNavigation from "./MobileBottomNavigation";
import FloatingPhoneButton from "../ui/FloatingPhoneButton";
import AdminOrderNotifier from "../admin/AdminOrderNotifier";
import ScrollRevealMenu from "./ScrollRevealMenu";
import "./MainLayout.css";

export default function MainLayout({ children, className = "", hideFloatingContact = false, quoteState }) {
    const location = useLocation();
    const isHome = location.pathname === '/';
    const isAdminRoute = location.pathname.startsWith('/admin') || location.pathname.startsWith('/admin-orders');

    return (
        <div className="main-layout">
            <ScrollRevealMenu quoteState={quoteState} />
            <MobileAppHeader />
            <Header quoteState={quoteState} />
            <main className={`main-content ${isHome ? "home-main-content" : ""} ${isAdminRoute ? "admin-main-content" : ""} ${className}`}>
                {children}
            </main>
            <Footer />
            <MobileBottomNavigation quoteState={quoteState} />
            {!isAdminRoute && !hideFloatingContact && <FloatingPhoneButton />}
            <AdminOrderNotifier />
        </div>
    );
}

