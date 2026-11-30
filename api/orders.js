// api/orders.js
// 서버 측 사업자 인증 확인 및 상품 판매가격 재검증을 수행하는 안전한 주문 생성 API
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { materials as catalogMaterials } from '../src/data/materials.db.js';

dotenv.config({ path: '.env.local' });
dotenv.config();

function getSupabaseAdmin() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('서버의 Supabase 서비스 키 설정이 누락되었습니다.');
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getHeader(req, name) {
  const lower = name.toLowerCase();
  return req.headers?.[lower] || req.headers?.[name] || '';
}

function parsePositivePrice(val) {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  const cleaned = String(val).replace(/[^\d.]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

// 로컬 카탈로그 빠른 조회 인덱스 (Supabase products 조회 보완용)
const catalogById = new Map();
const catalogByCode = new Map();
for (const m of catalogMaterials || []) {
  if (m?.id) catalogById.set(String(m.id).toLowerCase(), m);
  if (m?.code) catalogByCode.set(String(m.code).replace(/\s+/g, '').toUpperCase(), m);
}

async function resolveAuthenticatedUser(req, supabaseAdmin) {
  const authHeader = String(getHeader(req, 'authorization') || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const { data: userData, error: authErr } = await supabaseAdmin.auth.getUser(token);
      if (!authErr && userData?.user?.id) {
        const { data: profile } = await supabaseAdmin
          .from('profiles')
          .select('id, username, role, business_verification_status, business_name, company_name')
          .eq('id', userData.user.id)
          .maybeSingle();
        if (profile) return { ok: true, user: profile };
      }
    }
  }

  const userId = String(getHeader(req, 'x-user-id') || '').trim();
  const username = String(getHeader(req, 'x-username') || '').trim();
  if (!userId || !username) {
    return { ok: false, status: 401, error: '로그인이 필요한 요청입니다.' };
  }

  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select('id, username, role, business_verification_status, business_name, company_name')
    .eq('id', userId)
    .eq('username', username)
    .maybeSingle();

  if (error || !profile) {
    return { ok: false, status: 401, error: '유효하지 않은 회원 인증 정보입니다.' };
  }

  return { ok: true, user: profile };
}

/**
 * 클라이언트 전달 단가를 신뢰하지 않고 DB/카탈로그 기준 판매가격을 서버에서 재검증합니다.
 */
async function resolveAuthoritativeUnitPrice(supabaseAdmin, item, qty) {
  const rawProductId = String(item.product_id || item.productId || item.id || '').trim();
  const normCode = String(item.code || item.product_code || '').replace(/\s+/g, '').toUpperCase();

  let dbProduct = null;

  // 1. Supabase products 테이블 조회 (slug, code, numeric id 순)
  try {
    if (rawProductId && /^\d+$/.test(rawProductId)) {
      const { data } = await supabaseAdmin
        .from('products')
        .select('id, code, slug, name, brand, line, price, active')
        .eq('id', parseInt(rawProductId, 10))
        .maybeSingle();
      if (data) dbProduct = data;
    }

    if (!dbProduct && rawProductId) {
      const { data } = await supabaseAdmin
        .from('products')
        .select('id, code, slug, name, brand, line, price, active')
        .eq('slug', rawProductId)
        .maybeSingle();
      if (data) dbProduct = data;
    }

    if (!dbProduct && normCode) {
      const { data } = await supabaseAdmin
        .from('products')
        .select('id, code, slug, name, brand, line, price, active')
        .ilike('code', normCode)
        .limit(1)
        .maybeSingle();
      if (data) dbProduct = data;
    }
  } catch {
    // fallback to catalog index
  }

  const localProduct =
    catalogById.get(rawProductId.toLowerCase()) ||
    (normCode ? catalogByCode.get(normCode) : null) ||
    null;

  const basePrice =
    parsePositivePrice(dbProduct?.price) ||
    parsePositivePrice(localProduct?.price) ||
    parsePositivePrice(localProduct?.rawPrice) ||
    0;

  if (basePrice <= 0) {
    return { valid: false, unitPrice: 0, dbProductId: dbProduct?.id || null };
  }

  // 서울 소폭 벽지 10박스 이상 구간 단가 정책 반영
  const brand = String(dbProduct?.brand || localProduct?.brand || item.brand || '');
  const line = String(dbProduct?.line || localProduct?.line || item.line || '');
  const name = String(dbProduct?.name || localProduct?.name || item.name || '');
  const isSeoulCozyNarrow = brand === '서울' && (line.includes('소폭') || name.includes('소폭'));
  const finalUnitPrice = isSeoulCozyNarrow && qty >= 10 ? 73000 : basePrice;

  return {
    valid: true,
    unitPrice: finalUnitPrice,
    dbProductId: dbProduct?.id && /^\d+$/.test(String(dbProduct.id)) ? parseInt(String(dbProduct.id), 10) : null,
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-User-Id, X-Username');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();

    // 1. 회원 인증 검증
    const authResult = await resolveAuthenticatedUser(req, supabaseAdmin);
    if (!authResult.ok) {
      return res.status(authResult.status).json({
        success: false,
        code: 'UNAUTHORIZED',
        error: authResult.error,
      });
    }

    const user = authResult.user;
    const isPrivileged = user.role === 'admin' || user.role === 'staff';

    // 2. 서버 측 사업자 인증 완료 여부 강제 검증 (우회 차단)
    if (!isPrivileged && user.business_verification_status !== 'verified') {
      return res.status(403).json({
        success: false,
        code: 'BUSINESS_NOT_VERIFIED',
        error: '사업자 인증이 완료된 회원만 주문을 생성할 수 있습니다.',
      });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { cartItems = [], customer = {}, paymentMethod = '계좌이체' } = body;

    if (!Array.isArray(cartItems) || cartItems.length === 0) {
      return res.status(400).json({
        success: false,
        error: '주문할 상품이 비어 있습니다.',
      });
    }

    if (!customer.name || !customer.phone || !customer.address) {
      return res.status(400).json({
        success: false,
        error: '주문자 이름, 연락처, 배송 주소는 필수입니다.',
      });
    }

    // 3. 모든 상품 판매가격 서버 재검증 (클라이언트 금액 조작 차단)
    const verifiedItems = [];
    for (const item of cartItems) {
      const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
      const priceCheck = await resolveAuthoritativeUnitPrice(supabaseAdmin, item, qty);
      if (!priceCheck.valid || priceCheck.unitPrice <= 0) {
        return res.status(400).json({
          success: false,
          code: 'UNPRICED_PRODUCT',
          error: `판매가격이 확인되지 않은 상품(${item.name || item.code || '자재'})이 포함되어 주문할 수 없습니다.`,
        });
      }

      verifiedItems.push({
        raw: item,
        quantity: qty,
        unitPrice: priceCheck.unitPrice,
        subtotal: priceCheck.unitPrice * qty,
        dbProductId: priceCheck.dbProductId,
      });
    }

    const verifiedTotalAmount = verifiedItems.reduce((sum, it) => sum + it.subtotal, 0);

    // 4. 메모 및 결제방식 메타데이터 조립
    let finalMemo = String(customer.memo || '').trim();
    if (customer.delivery_date) {
      const timeTag = customer.delivery_time ? ` [희망시간: ${customer.delivery_time}]` : '';
      finalMemo = `[희망배송일: ${customer.delivery_date}]${timeTag} ${finalMemo}`.trim();
    }

    const isStorePayment =
      paymentMethod === '동경바닥재 방문결제' ||
      paymentMethod === '방문결제' ||
      paymentMethod === '현장결제' ||
      paymentMethod === 'store_payment';

    if (isStorePayment && !finalMemo.includes('[결제방식: 동경바닥재 매장 방문결제]')) {
      finalMemo = `[결제방식: 동경바닥재 매장 방문결제] ${finalMemo}`.trim();
    }

    // 5. orders 테이블 삽입 (shipping 확장 컬럼 존재 여부 graceful fallback)
    const baseInsert = {
      user_id: user.id,
      customer_name: customer.name,
      company_name: customer.company_name || user.business_name || user.company_name || null,
      phone: customer.phone,
      address: customer.address,
      address_detail: customer.address_detail || null,
      delivery_request_date: customer.delivery_date || null,
      memo: finalMemo,
      subtotal: verifiedTotalAmount,
      shipping_fee: 0,
      total_amount: verifiedTotalAmount,
      status: 'submitted',
      payment_method: 'bank_transfer',
      payment_status: 'unpaid',
      customer_phone: customer.phone,
      customer_address: `${customer.address} ${customer.address_detail || ''}`.trim(),
      customer_email: customer.email || null,
      preferred_delivery_date: customer.delivery_date || null,
    };

    const extendedInsert = {
      ...baseInsert,
      delivery_method: customer.delivery_method || 'cargo',
      delivery_method_label: customer.delivery_method_label || '대신화물 지점 배송',
      delivery_fee: customer.delivery_fee || '별도 안내',
      delivery_fee_status: customer.delivery_fee_status || 'unconfirmed',
      shipping_address: customer.shipping_address || customer.address,
      freight_branch_name: customer.freight_branch_name || null,
      freight_branch_address: customer.freight_branch_address || null,
      freight_branch_phone: customer.freight_branch_phone || null,
      free_shipping_eligible: customer.free_shipping_eligible ?? false,
      free_shipping_brand: customer.free_shipping_brand || null,
      free_shipping_area: customer.free_shipping_area || 0,
      quick_delivery_requested: customer.quick_delivery_requested ?? false,
      office_pickup_requested: customer.office_pickup_requested ?? false,
      accessory_recommendation_shown: customer.accessory_recommendation_shown ?? false,
      accessory_recommendation_skipped: customer.accessory_recommendation_skipped ?? false,
    };

    let orderData = null;
    const { data: extOrder, error: extErr } = await supabaseAdmin
      .from('orders')
      .insert(extendedInsert)
      .select('*')
      .single();

    if (!extErr && extOrder) {
      orderData = extOrder;
    } else {
      const { data: basicOrder, error: basicErr } = await supabaseAdmin
        .from('orders')
        .insert(baseInsert)
        .select('*')
        .single();
      if (basicErr || !basicOrder) {
        return res.status(500).json({
          success: false,
          error: '주문 생성 처리 중 오류가 발생했습니다.',
        });
      }
      orderData = basicOrder;
    }

    // 6. order_items 삽입 (서버 재검증 단가 사용)
    const itemsToInsert = verifiedItems.map(({ raw, quantity, unitPrice, subtotal, dbProductId }) => ({
      order_id: orderData.id,
      product_id: dbProductId,
      product_code: raw.code || raw.product_code || null,
      product_name: raw.name || raw.product_name || '상품',
      brand: raw.brand || null,
      category: raw.category || null,
      spec: raw.spec || (raw.specs && raw.specs.size) || null,
      unit: raw.unit || 'BOX',
      quantity,
      unit_price: unitPrice,
      subtotal,
      price: unitPrice,
      amount: subtotal,
    }));

    const { error: itemsErr } = await supabaseAdmin.from('order_items').insert(itemsToInsert);
    if (itemsErr) {
      // 기본 컬럼 셋으로 재시도
      const minimalItems = verifiedItems.map(({ raw, quantity, unitPrice, subtotal, dbProductId }) => ({
        order_id: orderData.id,
        product_id: dbProductId,
        product_name: raw.name || raw.product_name || '상품',
        quantity,
        unit_price: unitPrice,
        subtotal,
      }));
      await supabaseAdmin.from('order_items').insert(minimalItems);
    }

    return res.status(200).json({
      success: true,
      order: {
        ...orderData,
        order_items: itemsToInsert,
      },
    });
  } catch (err) {
    console.error('[api/orders] error:', err?.message || 'Unknown error');
    return res.status(500).json({
      success: false,
      error: '주문 서버 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
    });
  }
}
