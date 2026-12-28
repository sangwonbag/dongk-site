import React, { useState } from "react";
import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from "react-router-dom";
import { useEstimateCart } from "../contexts/EstimateCartContext";
import { useAuth } from "../contexts/AuthContext";
import AuthModal from "../components/auth/AuthModal";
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
const SharedSamplebook = React.lazy(() => import("../pages/Samplebooks/SharedSamplebook"));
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
const OperatorPassword = React.lazy(() => import("../pages/Admin/OperatorPassword"));
const Inquiries = React.lazy(() => import("../pages/Admin/Inquiries"));
const AdminDashboard = React.lazy(() => import("../pages/Admin/Dashboard/AdminDashboard"));
const AdminPromptAssistant = React.lazy(() => import("../pages/AdminPromptAssistant/AdminPromptAssistant"));
const AdminAnalytics = React.lazy(() => import("../pages/AdminAnalytics/AdminAnalytics"));
const AdminConstructionCases = React.lazy(() => import("../pages/AdminConstructionCases/AdminConstructionCases"));
const AdminMaterials = React.lazy(() => import("../pages/AdminMaterials/AdminMaterials"));
const AdminProducts = React.lazy(() => import("../pages/AdminProducts/AdminProducts"));
const AdminOrders = React.lazy(() => import("../pages/Admin/Orders/AdminOrders"));
const AdminCatalogIngest = React.lazy(() => import("../pages/Admin/CatalogIngest/AdminCatalogIngest"));

// Global Components
import IntroSplash from "../components/layout/IntroSplash";
import MobileRouteScroll from "../components/layout/MobileRouteScroll";
import CookieConsentBanner from "../components/common/CookieConsentBanner";
import { logPageView } from "../lib/analytics";
import { TRAFFIC_CONSENT_EVENT } from "../lib/trafficPreferences";

function LegacyInquiryRedirect() {
  const { id } = useParams();
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  const inquiryId = id || params.get("id") || params.get("highlight");
  if (inquiryId) params.set("id", inquiryId);
  return <Navigate replace to={{ pathname: "/admin/inquiries", search: params.toString(), hash }} />;
}

export default function App() {
  const { toast, hideToast, getPendingDirectOrder } = useEstimateCart();
  const { isLoginModalOpen, closeLoginModal } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showIntro, setShowIntro] = useState(false);

  // Track page views dynamically
  React.useEffect(() => {
    const record = () => logPageView(location.pathname);
    record();
    window.addEventListener(TRAFFIC_CONSENT_EVENT, record);
    return () => window.removeEventListener(TRAFFIC_CONSENT_EVENT, record);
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
    // Signing in during a quote must not resume an earlier Buy Now selection.
    if (location.pathname.startsWith("/estimate") || location.pathname === "/quote") return;
    const pending = getPendingDirectOrder();
    if (pending) {
      navigate("/checkout");
    } else if (u?.role === 'admin' || u?.role === 'staff') {
      navigate('/admin');
    }
  };

  return (
    <>
      <MobileRouteScroll />
      {showIntro && <IntroSplash onFinish={() => setShowIntro(false)} />}
      <AuthModal isOpen={isLoginModalOpen} onClose={closeLoginModal} onSuccess={handleAuthSuccess} />
      <CookieConsentBanner />
      {toast.visible && (
        <div className="estimate-toast">
          <span role="status">{toast.message}</span>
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
            <Route path="/shared-samplebook" element={<SharedSamplebook key={location.search} />} />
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
            <Route path="/operator/password" element={<OperatorPassword />} />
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
            
            {/* Admin Protected Routes */}
            <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
            <Route path="/admin/inquiries" element={<AdminRoute><Inquiries /></AdminRoute>} />
            <Route path="/admin/estimates" element={<LegacyInquiryRedirect />} />
            <Route path="/admin/estimates/:id" element={<LegacyInquiryRedirect />} />
            <Route path="/admin/estimate-inquiries" element={<LegacyInquiryRedirect />} />
            <Route path="/admin/prompt-assistant" element={<AdminRoute><AdminPromptAssistant /></AdminRoute>} />
            <Route path="/admin/analytics" element={<AdminRoute><AdminAnalytics /></AdminRoute>} />
            <Route path="/admin/construction-cases" element={<AdminRoute><AdminConstructionCases /></AdminRoute>} />
            {/* Placeholder for products and materials */}
            <Route path="/admin/products" element={<AdminRoute><AdminProducts /></AdminRoute>} />
            <Route path="/admin/materials" element={<AdminRoute><AdminMaterials /></AdminRoute>} />
            <Route path="/admin/catalog-ingest" element={<AdminRoute><AdminCatalogIngest /></AdminRoute>} />
            
            {/* Actual Ordering Routes */}
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/order-complete" element={<OrderComplete />} />
            <Route path="/orders" element={<OrderHistory />} />
            <Route path="/admin-orders" element={<AdminRoute><AdminOrders /></AdminRoute>} />
            <Route path="/admin/orders" element={<AdminRoute><AdminOrders /></AdminRoute>} />
            
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </React.Suspense>
      </LazyErrorBoundary>
    </>
  );
}
