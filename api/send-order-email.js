export default async function handler(req, res) {
  // 1. POST 요청만 허용
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  // 관리자 메일은 DB의 영구 대기열이 발송합니다. 이전 탭의 요청도 중복 발송하지 않습니다.
  if (req.body?.type !== 'customer') {
    return res.status(202).json({ success: true, handled_by: 'database_outbox' });
  }

  // 2. 환경변수 확인
  const apiKey = process.env.EMAIL_API_KEY;
  const adminEmail = process.env.ADMIN_ORDER_EMAIL;
  const emailFrom = process.env.EMAIL_FROM || 'onboarding@resend.dev';

  if (!apiKey || !adminEmail) {
    console.error('[Email Service Error] Missing required server-side environment variables.');
    return res.status(500).json({ 
      success: false, 
      error: '이메일 서비스 설정(EMAIL_API_KEY, ADMIN_ORDER_EMAIL)이 서버에 누락되었습니다.' 
    });
  }

  // 3. 바디 데이터 추출 및 필수값 검증
  const { 
    type, // "admin" | "customer"
    recipient_email,
    order_no, 
    customer_name, 
    company_name, 
    phone, 
    address, 
    address_detail, 
    memo, 
    delivery_request_date, 
    payment_method, 
    payment_status, 
    status, 
    total_amount, 
    items,
    created_at
  } = req.body || {};

  if (!order_no || !customer_name || !phone || (total_amount === null || total_amount === undefined || !Number.isFinite(Number(total_amount)) || Number(total_amount) < 0) || !items || !Array.isArray(items)) {
    return res.status(400).json({ 
      success: false, 
      error: '필수 주문 정보(주문번호, 고객명, 연락처, 금액, 상품목록)가 누락되었습니다.' 
    });
  }

  // 수신처 설정 및 검증
  const isCustomerType = type === 'customer';
  const targetRecipient = isCustomerType ? recipient_email : adminEmail;

  if (isCustomerType && (!targetRecipient || targetRecipient.trim() === '')) {
    return res.status(400).json({
      success: false,
      error: '고객용 이메일 발송을 위한 수신 주소(recipient_email)가 비어있습니다.'
    });
  }

  // 4. HTML 본문 구성 (인라인 스타일 적용)
  const formattedDate = created_at 
    ? new Date(created_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) 
    : new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });

  const itemsHtml = items.map(item => {
    const qty = item.quantity || 1;
    const unitPrice = item.unit_price || item.price || 0;
    const total = qty * unitPrice;
    const imgUrl = item.image_url || item.image || item.thumbnail || 'https://dkfloor.co.kr/images/deco_tile.png';

    return `
      <tr>
        <td style="padding: 12px; border: 1px solid #ECEFF1; font-size: 13.5px; color: #141615;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="width: 44px; padding: 0; border: none;">
                <img src="${imgUrl}" alt="${item.product_name}" style="width: 40px; height: 40px; border-radius: 4px; object-fit: cover; border: 1px solid #ECEFF1;" />
              </td>
              <td style="padding-left: 10px; border: none; font-size: 13.5px; line-height: 1.4;">
                <span style="font-size: 11px; font-weight: 800; color: #0A4C37; display: block;">[${item.brand || '자재'}]</span>
                <strong style="color: #141615; font-size: 13.5px;">${item.product_name || item.name}</strong>
                <span style="font-size: 11px; color: #78909C; display: block;">코드: ${item.product_code || item.code || '-'} / 규격: ${item.spec || '-'}</span>
              </td>
            </tr>
          </table>
        </td>
        <td style="padding: 12px; border: 1px solid #ECEFF1; font-size: 13.5px; color: #141615; text-align: center;">
          ${qty}${item.unit || '평'}
        </td>
        <td style="padding: 12px; border: 1px solid #ECEFF1; font-size: 13.5px; color: #141615; text-align: right;">
          ${unitPrice.toLocaleString()}원
        </td>
        <td style="padding: 12px; border: 1px solid #ECEFF1; font-size: 13.5px; color: #141615; text-align: right; font-weight: bold;">
          ${total.toLocaleString()}원
        </td>
      </tr>
    `;
  }).join('');

  // 템플릿 조건부 텍스트 매핑
  let headerTitle = "동경바닥재 - 신규 주문 접수";
  let subHeaderTitle = "본 메일은 동경바닥재 관리자용 자동 주문 알림 메일입니다.";
  let noticeMessageHtml = "";
  let ctaHtml = `
    <a href="https://dkfloor.co.kr/admin-orders" target="_blank" style="display: inline-block; background-color: #141615; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-size: 14.5px; font-weight: 700; box-shadow: 0 4px 10px rgba(0,0,0,0.15);">
      관리자 주문관리 바로가기
    </a>
    <p style="font-size: 11px; color: #78909C; margin: 12px 0 0 0;">(Vercel 서버 호스팅 주소에 따라 상세 이동이 지원됩니다)</p>
  `;

  if (isCustomerType) {
    headerTitle = "동경바닥재 - 주문 접수 확인";
    subHeaderTitle = "고객님께서 신청하신 주문이 안전하게 접수되었습니다.";
    noticeMessageHtml = `
      <div style="background-color: #E8F5E9; border: 1px solid #C8E6C9; padding: 16px; border-radius: 8px; margin-bottom: 24px; font-size: 14px; color: #2E7D32; line-height: 1.5; font-weight: bold; word-break: keep-all;">
        주문이 정상 접수되었습니다. 입금 확인 후 담당자가 순차적으로 확인하여 연락드리겠습니다.
      </div>
      
      <!-- 결제 수단별 안내 -->
      ${payment_method === '동경바닥재 방문결제' || payment_method === 'store_payment' ? `
      <div style="background-color: #FFF3E0; border: 1px solid #FFE0B2; padding: 16px; border-radius: 8px; margin-bottom: 24px;">
        <h4 style="margin: 0 0 8px 0; color: #E65100; font-size: 14px; font-weight: 800;">동경바닥재 방문결제 안내</h4>
        <table style="width: 100%; border-collapse: collapse; font-size: 13.5px; line-height: 1.5;">
          <tr>
            <td style="color: #78909C; width: 80px; padding: 4px 0;">방문주소</td>
            <td style="color: #141615; font-weight: bold; padding: 4px 0;">경기 하남시 서하남로 37 (동경바닥재)</td>
          </tr>
          <tr>
            <td style="color: #78909C; padding: 4px 0;">운영시간</td>
            <td style="color: #0A4C37; font-weight: bold; padding: 4px 0;">평일 07:00 ~ 18:00 / 주말 07:00 ~ 12:00</td>
          </tr>
          <tr>
            <td style="color: #78909C; padding: 4px 0;">문의전화</td>
            <td style="color: #141615; font-weight: bold; padding: 4px 0;">02-487-9775</td>
          </tr>
        </table>
        <p style="font-size: 12px; color: #E65100; margin: 8px 0 0 0; font-weight: bold;">• 방문 전 상품 재고와 준비 여부를 반드시 확인해 주세요.</p>
      </div>
      ` : `
      <div style="background-color: #FFF3E0; border: 1px solid #FFE0B2; padding: 16px; border-radius: 8px; margin-bottom: 24px;">
        <h4 style="margin: 0 0 8px 0; color: #E65100; font-size: 14px; font-weight: 800;">계좌이체 안내</h4>
        <table style="width: 100%; border-collapse: collapse; font-size: 13.5px; line-height: 1.5;">
          <tr>
            <td style="color: #78909C; width: 80px; padding: 4px 0;">은행명</td>
            <td style="color: #141615; font-weight: bold; padding: 4px 0;">농협은행</td>
          </tr>
          <tr>
            <td style="color: #78909C; padding: 4px 0;">계좌번호</td>
            <td style="color: #0A4C37; font-weight: bold; font-size: 14.5px; padding: 4px 0;">301-0298-9197-81</td>
          </tr>
          <tr>
            <td style="color: #78909C; padding: 4px 0;">예금주</td>
            <td style="color: #141615; font-weight: bold; padding: 4px 0;">(주) 동경바닥재</td>
          </tr>
        </table>
        <p style="font-size: 12px; color: #E65100; margin: 8px 0 0 0; font-weight: bold;">• 주문 접수 후 입금 확인이 완료되면 상품 준비가 시작됩니다.</p>
      </div>
      `}
    `;
    ctaHtml = `
      <a href="https://dkfloor.co.kr/mypage" target="_blank" style="display: inline-block; background-color: #0A4C37; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-size: 14.5px; font-weight: 700; box-shadow: 0 4px 10px rgba(10, 76, 55, 0.15);">
        마이페이지 주문내역 확인하기
      </a>
      <p style="font-size: 11px; color: #78909C; margin: 12px 0 0 0;">(주문 배송 상태 추적 및 매칭 현황을 볼 수 있습니다)</p>
    `;
  }

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${isCustomerType ? '주문 접수 확인' : '신규 주문 접수 알림'}</title>
    </head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #141615; margin: 0; padding: 20px; background-color: #FAFAF9;">
      <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 30px; border-radius: 12px; border: 1px solid #ECEFF1; box-sizing: border-box;">
        
        <!-- Header -->
        <div style="border-bottom: 3px solid #0A4C37; padding-bottom: 16px; margin-bottom: 24px;">
          <h2 style="margin: 0; color: #0A4C37; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">${headerTitle}</h2>
          <span style="font-size: 12px; color: #78909C;">${subHeaderTitle}</span>
        </div>

        ${noticeMessageHtml}

        <!-- Summary -->
        <div style="background-color: #FAFAF9; border: 1px solid #ECEFF1; padding: 20px; border-radius: 8px; margin-bottom: 24px;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <th style="text-align: left; color: #78909C; font-size: 13px; font-weight: 700; width: 110px; padding: 6px 0; border: none;">주문번호</th>
              <td style="color: #141615; font-size: 14.5px; font-weight: bold; font-family: monospace; padding: 6px 0; border: none;">${order_no}</td>
            </tr>
            <tr>
              <th style="text-align: left; color: #78909C; font-size: 13px; font-weight: 700; padding: 6px 0; border: none;">주문일시</th>
              <td style="color: #141615; font-size: 14px; padding: 6px 0; border: none;">${formattedDate}</td>
            </tr>
            <tr>
              <th style="text-align: left; color: #78909C; font-size: 13px; font-weight: 700; padding: 6px 0; border: none;">주문자/업체</th>
              <td style="color: #141615; font-size: 14px; font-weight: bold; padding: 6px 0; border: none;">${customer_name} ${company_name ? `(${company_name})` : ''}</td>
            </tr>
            <tr>
              <th style="text-align: left; color: #78909C; font-size: 13px; font-weight: 700; padding: 6px 0; border: none;">연락처</th>
              <td style="color: #141615; font-size: 14px; padding: 6px 0; border: none;">${phone}</td>
            </tr>
            <tr>
              <th style="text-align: left; color: #78909C; font-size: 13px; font-weight: 700; padding: 6px 0; border: none;">배송지 주소</th>
              <td style="color: #141615; font-size: 14px; padding: 6px 0; border: none;">${address} ${address_detail || ''}</td>
            </tr>
            ${delivery_request_date ? `
            <tr>
              <th style="text-align: left; color: #00695C; font-size: 13px; font-weight: 700; padding: 6px 0; border: none;">희망배송일</th>
              <td style="color: #004D40; font-size: 14px; font-weight: bold; padding: 6px 0; border: none; background-color: #E0F2F1; padding-left: 6px; border-radius: 4px;">${delivery_request_date}</td>
            </tr>` : ''}
            <tr>
              <th style="text-align: left; color: #78909C; font-size: 13px; font-weight: 700; padding: 6px 0; border: none;">결제 방식</th>
              <td style="color: #141615; font-size: 14px; padding: 6px 0; border: none;">${payment_method || '계좌이체'}</td>
            </tr>
            <tr>
              <th style="text-align: left; color: #78909C; font-size: 13px; font-weight: 700; padding: 6px 0; border: none;">주문 상태</th>
              <td style="color: #EF6C00; font-size: 14px; font-weight: bold; padding: 6px 0; border: none;">${status || '접수완료'}</td>
            </tr>
            <tr>
              <th style="text-align: left; color: #78909C; font-size: 13px; font-weight: 700; padding: 6px 0; border: none;">결제 상태</th>
              <td style="color: #C62828; font-size: 14px; font-weight: bold; padding: 6px 0; border: none;">${payment_status || '미입금'}</td>
            </tr>
            ${memo ? `
            <tr>
              <th style="text-align: left; color: #78909C; font-size: 13px; font-weight: 700; padding: 6px 0; border: none; vertical-align: top;">요청사항</th>
              <td style="color: #37474F; font-size: 13.5px; padding: 6px 0; border: none; white-space: pre-wrap;">${memo}</td>
            </tr>` : ''}
            <tr style="border-top: 1px solid #ECEFF1;">
              <th style="text-align: left; color: #0A4C37; font-size: 14px; font-weight: 800; padding: 12px 0 0 0; border: none;">총 주문금액</th>
              <td style="color: #0A4C37; font-size: 20px; font-weight: 800; padding: 12px 0 0 0; border: none;">${total_amount.toLocaleString()}원</td>
            </tr>
          </table>
        </div>

        <!-- Items Table -->
        <h3 style="font-size: 15px; font-weight: 800; color: #141615; margin: 0 0 12px 0; padding-left: 8px; border-left: 3px solid #0A4C37;">주문 자재 내역</h3>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 28px; border: 1px solid #ECEFF1;">
          <thead>
            <tr style="background-color: #ECEFF1;">
              <th style="padding: 10px; border: 1px solid #CFD8DC; font-size: 11.5px; font-weight: 700; color: #37474F; text-align: left;">자재/상품 정보</th>
              <th style="padding: 10px; border: 1px solid #CFD8DC; font-size: 11.5px; font-weight: 700; color: #37474F; text-align: center; width: 60px;">수량</th>
              <th style="padding: 10px; border: 1px solid #CFD8DC; font-size: 11.5px; font-weight: 700; color: #37474F; text-align: right; width: 90px;">단가</th>
              <th style="padding: 10px; border: 1px solid #CFD8DC; font-size: 11.5px; font-weight: 700; color: #37474F; text-align: right; width: 100px;">합계금액</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>

        <!-- Call to Action -->
        <div style="text-align: center; border-top: 1px solid #ECEFF1; padding-top: 24px; margin-top: 20px;">
          ${ctaHtml}
        </div>

      </div>
    </body>
    </html>
  `;

  const subject = isCustomerType
    ? `[동경바닥재] 주문이 접수되었습니다 - ${order_no}`
    : `[동경바닥재] 신규 주문 접수 - ${order_no}`;

  // 5. API Key 형식 식별을 통한 이메일 전송 분기 (Resend vs SendGrid)
  const isSendGrid = apiKey.startsWith('SG.');

  try {
    let emailResponse;
    if (isSendGrid) {
      // SendGrid 전송 규격
      emailResponse = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: targetRecipient }] }],
          from: { email: emailFrom, name: '동경바닥재' },
          subject: subject,
          content: [{ type: 'text/html', value: htmlContent }]
        })
      });
    } else {
      // Resend 전송 규격
      emailResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: emailFrom,
          to: targetRecipient,
          subject: subject,
          html: htmlContent
        })
      });
    }

    if (!emailResponse.ok) {
      const errorText = await emailResponse.text();
      throw new Error(`Email gateway returned status ${emailResponse.status}: ${errorText}`);
    }

    console.log(`[Email Service] Success sending ${type} mail for: ${order_no}`);
    return res.status(200).json({ success: true });

  } catch (err) {
    console.error(`[Email Service Exception] Failed sending ${type} mail:`, err);
    return res.status(502).json({ 
      success: false, 
      error: `이메일 게이트웨이 전송 중 오류가 발생했습니다: ${err.message}` 
    });
  }
}
