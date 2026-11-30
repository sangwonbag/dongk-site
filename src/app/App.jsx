import React, { useState } from "react";
import { Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import { useEstimateCart } from "../contexts/EstimateCartContext";
import { useAuth } from "../contexts/AuthContext";
import AuthModal from "../components/auth/AuthModal";
import BusinessVerificationModal from "../components/business/BusinessVerificationModal";
import LazyErrorBoundary from "../components/ui/LazyErrorBoundary";
import MaterialsPageSkeleton from "../pages/Materials/MaterialsPageSkeleton";
import AdminRoute from "../components/auth/AdminRoute";
// Customer-facing pages: Core routes statically imported, secondary routes lazy loaded
import Home from "../pages/Home/Home";
import Materials from "../pages/Materials/Materials";
import MaterialDetail from "../pages/MaterialDetail/MaterialDetail";
import Cart from "../pages/Cart/Cart";
import Checkout from "../pages/Cart/Checkout";
import EstimateRequest from "../pages/Estimate/EstimateRequest";
import Login from "../pages/Login/Login";

const SampleBooks = React.lazy(() => import("../pages/Samplebooks/SampleBooks"));
const Cases = React.lazy(() => import("../pages/Cases/Cases"));
const GuideMain = React.lazy(() => import("../pages/Guide/GuideMain"));
const GuideDetail = React.lazy(() => import("../pages/Guide/GuideDetail"));
const OrderComplete = React.lazy(() => import("../pages/Cart/OrderComplete"));
const OrderHistory = React.lazy(() => import("../pages/Cart/OrderHistory"));
const Signup = React.lazy(() => import("../pages/Signup/Signup"));
const LoginCallback = React.lazy(() => import("../pages/Login/LoginCallback"));
const ResetPassword = React.lazy(() => import("../pages/Login/ResetPassword"));
const MyPage = React.lazy(() => import("../pages/MyPage/MyPage"));
const CustomerEstimateView = React.lazy(() => import("../pages/MyPage/CustomerEstimateView"));
const PrivacyPolicy = React.lazy(() => import("../pages/PrivacyPolicy/PrivacyPolicy"));
const TermsOfService = React.lazy(() => import("../pages/TermsOfService/TermsOfService"));
const RefundPolicy = React.lazy(() => import("../pages/RefundPolicy/RefundPolicy"));
const CookiePolicy = React.lazy(() => import("../pages/CookiePolicy/CookiePolicy"));

// Admin & back-office pages: Standard React.lazy without custom wrappers/retry/timeout logic
const Inquiries = React.lazy(() => import("../pages/Admin/Inquiries"));
const AdminDashboard = React.lazy(() => import("../pages/Admin/Dashboard/AdminDashboard"));
const AdminEstimates = React.lazy(() => import("../pages/Admin/Estimates/AdminEstimates"));
const AdminEstimateDetail = React.lazy(() => import("../pages/Admin/Estimates/AdminEstimateDetail"));
const AdminEstimateInquiries = React.lazy(() => import("../pages/Admin/Estimates/AdminEstimateInquiries"));
const AdminPromptAssistant = React.lazy(() => import("../pages/AdminPromptAssistant/AdminPromptAssistant"));
const AdminAnalytics = React.lazy(() => import("../pages/AdminAnalytics/AdminAnalytics"));
const AdminConstructionCases = React.lazy(() => import("../pages/AdminConstructionCases/AdminConstructionCases"));
const AdminMaterials = React.lazy(() => import("../pages/AdminMaterials/AdminMaterials"));
const AdminProducts = React.lazy(() => import("../pages/AdminProducts/AdminProducts"));
const AdminOrders = React.lazy(() => import("../pages/Admin/Orders/AdminOrders"));
const AdminBusinessMembers = React.lazy(() => import("../pages/Admin/BusinessMembers/AdminBusinessMembers"));
const AdminSeoManager = React.lazy(() => import("../pages/Admin/SeoManager/AdminSeoManager"));
const SeoLandingPage = React.lazy(() => import("../pages/SeoLanding/SeoLandingPage"));
const NotFound = React.lazy(() => import("../pages/NotFound/NotFound"));
import { SEO_LANDING_PATHS } from "../data/seoLandingData";

// Global Components
import IntroSplash from "../components/layout/IntroSplash";
import CookieConsentBanner from "../components/common/CookieConsentBanner";
import { logPageView } from "../lib/analytics";

import { isBusinessVerifiedUser } from "../utils/purchasePolicy";

export default function App() {
  const { toast, hideToast, getPendingDirectOrder } = useEstimateCart();
  const { isLoginModalOpen, closeLoginModal, openBusinessModal } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showIntro, setShowIntro] = useState(false);

  // Track page views dynamically
  React.useEffect(() => {
    logPageView(location.pathname);
  }, [location.pathname]);

  // Hash route support (#orders, #admin-orders)
  React.useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash === "#orders" || hash === "#/orders") {
        navigate("/orders");
      } else if (hash === "#admin-orders" || hash === "#/admin-orders") {
        navigate("/admin-orders");
      }
    };
    handleHashChange();
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [navigate]);

  const handleAuthSuccess = (u) => {
    const pending = getPendingDirectOrder();
    if (pending) {
      if (isBusinessVerifiedUser(u)) {
        navigate("/checkout");
      } else {
        openBusinessModal({
          mode: "buyNow",
          item: pending,
          returnTo: "/checkout",
        });
      }
    } else if (u?.role === 'admin' || u?.role === 'staff') {
      navigate('/admin');
    }
  };

  return (
    <>
      {showIntro && <IntroSplash onFinish={() => setShowIntro(false)} />}
      <AuthModal isOpen={isLoginModalOpen} onClose={closeLoginModal} onSuccess={handleAuthSuccess} />
      <BusinessVerificationModal />
      <CookieConsentBanner />
      {toast.visible && (
        <div className="estimate-toast">
          <span>{toast.message}</span>
          <div className="estimate-toast-actions">
            <button className="btn-secondary" onClick={hideToast}>계속 둘러보기</button>
            <button className="btn-primary" onClick={() => {
              hideToast();
              navigate('/cart');
            }}>장바구니 보기</button>
          </div>
        </div>
      )}
      <LazyErrorBoundary>
        <React.Suspense fallback={<MaterialsPageSkeleton />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/samplebooks" element={<SampleBooks />} />
            <Route path="/materials" element={<Materials />} />
            <Route path="/materials/:id" element={<MaterialDetail />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/estimate/request" element={<EstimateRequest />} />
            <Route path="/estimate" element={<EstimateRequest />} />
            <Route path="/quote" element={<EstimateRequest />} />
            <Route path="/company" element={<Home />} />
            <Route path="/cases" element={<Cases />} />
            <Route path="/guide" element={<GuideMain />} />
            <Route path="/guide/:slug" element={<GuideDetail />} />
            <Route path="/customer-center" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/login-callback" element={<LoginCallback />} />
            <Route path="/auth/callback" element={<LoginCallback />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/account/update-password" element={<ResetPassword />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/mypage" element={<MyPage />} />
            <Route path="/mypage/estimates" element={<MyPage />} />
            <Route path="/mypage/estimates/:id" element={<CustomerEstimateView />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/privacy-policy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/terms-of-service" element={<TermsOfService />} />
            <Route path="/refund" element={<RefundPolicy />} />
            <Route path="/refund-policy" element={<RefundPolicy />} />
            <Route path="/cookies" element={<CookiePolicy />} />
            <Route path="/cookie-policy" element={<CookiePolicy />} />
            
            {/* Dedicated SEO Category, Brand & Installation Landing Routes */}
            {SEO_LANDING_PATHS.map((landingPath) => (
              <Route
                key={landingPath}
                path={landingPath}
                element={<SeoLandingPage routePath={landingPath} />}
              />
            ))}

            {/* Admin Protected Routes */}
            <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
            <Route path="/admin/inquiries" element={<AdminRoute><Inquiries /></AdminRoute>} />
            <Route path="/admin/estimates" element={<AdminRoute><AdminEstimates /></AdminRoute>} />
            <Route path="/admin/estimates/:id" element={<AdminRoute><AdminEstimateDetail /></AdminRoute>} />
            <Route path="/admin/estimate-inquiries" element={<AdminRoute><AdminEstimateInquiries /></AdminRoute>} />
            <Route path="/admin/prompt-assistant" element={<AdminRoute><AdminPromptAssistant /></AdminRoute>} />
            <Route path="/admin/analytics" element={<AdminRoute><AdminAnalytics /></AdminRoute>} />
            <Route path="/admin/construction-cases" element={<AdminRoute><AdminConstructionCases /></AdminRoute>} />
            {/* Placeholder for products and materials */}
            <Route path="/admin/products" element={<AdminRoute><AdminProducts /></AdminRoute>} />
            <Route path="/admin/materials" element={<AdminRoute><AdminMaterials /></AdminRoute>} />
            <Route path="/admin/business-members" element={<AdminRoute><AdminBusinessMembers /></AdminRoute>} />
            <Route path="/admin/seo" element={<AdminRoute><AdminSeoManager /></AdminRoute>} />
            
            {/* Actual Ordering Routes */}
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/order-complete" element={<OrderComplete />} />
            <Route path="/orders" element={<OrderHistory />} />
            <Route path="/admin-orders" element={<AdminRoute><AdminOrders /></AdminRoute>} />
            <Route path="/admin/orders" element={<AdminRoute><AdminOrders /></AdminRoute>} />
            
            <Route path="*" element={<NotFound />} />
          </Routes>
        </React.Suspense>
      </LazyErrorBoundary>
    </>
  );
}
