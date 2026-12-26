export const statuses = {
  new: '신규', checking: '상담 중', quoted: '견적 안내', done: '처리완료',
  cancelled: '취소', failed: '처리 보류'
};

const str = value => ['number', 'string'].includes(typeof value) ? String(value).trim() : '';
const clean = value => str(value).normalize('NFKC').toLowerCase().replace(/[-\s()]/g, '');
const strings = values => Array.isArray(values) ? values.map(str).filter(Boolean) : [];

function requestItem(item) {
  const quantity = Number(item?.quantity);
  return {
    name: str(item?.name || item?.product_name), code: str(item?.code || item?.product_code),
    brand: str(item?.brand), category: str(item?.category), spec: str(item?.spec || item?.size),
    quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 0, unit: str(item?.unit)
  };
}

export function itemLabel({ name, brand, code }) {
  const label = brand && !clean(name).startsWith(clean(brand)) ? [brand, name].join(' ').trim() : name;
  return [label, code && !clean(label).includes(clean(code)) ? code : ''].filter(Boolean).join(' · ');
}

// Store the customer's choices and the human-readable notification in the same insert.
// Never copy cart prices, cost fields, account data or arbitrary cart objects into a request.
export function buildInquiryRow(payload) {
  const d = {
    work_type: str(payload.work_type) || '상담 후 결정', site_type: str(payload.site_type),
    area_pyeong: Number(payload.area_pyeong) || null, preferred_date: str(payload.preferred_date),
    consultation_type: str(payload.consultation_type), accessory_options: strings(payload.accessory_options),
    extra_accessory_text: str(payload.extra_accessory_text), request_memo: str(payload.request_memo),
    selected_items: (payload.selected_items || []).map(requestItem)
  };
  const area = d.area_pyeong ? d.area_pyeong + '평' : null;
  const message = [
    '[작업유형: ' + d.work_type + ']' + (d.site_type ? ' [현장: ' + d.site_type + ']' : ''),
    area && '[예상평수: ' + area + ']',
    d.preferred_date && '[희망일: ' + d.preferred_date + ']',
    d.consultation_type && '[상담방법: ' + d.consultation_type + ']',
    d.selected_items.length && '\n[선택 자재 목록]\n' + d.selected_items.map(i =>
      '- ' + [i.brand, i.name].filter(Boolean).join(' ') + ' (' + (i.code || '-') + ') : ' + i.quantity + i.unit
    ).join('\n'),
    d.accessory_options.length && '\n[선택 부자재]: ' + d.accessory_options.join(', '),
    d.extra_accessory_text && '[추가 부자재]: ' + d.extra_accessory_text,
    d.request_memo && '\n[고객 요청사항]\n' + d.request_memo
  ].filter(Boolean).join('\n');
  return {
    customer_name: payload.customer_name, name: payload.customer_name, phone: payload.phone,
    email: payload.email || null, address: [payload.site_address, payload.site_detail_address].filter(Boolean).join(' '),
    area, inquiry_type: '견적문의', message, request_details: d, status: 'new', is_read: false
  };
}

// Read historical requests in place. Free text below the customer heading isn't a product list.
function legacyItems(header) {
  const section = header.split('[선택 자재 목록]')[1]?.trim().split(/\n\s*\[/)[0];
  if (!section) return [];
  return section.split('\n').flatMap(line => {
    const match = line.trim().match(/^-\s*(.*?)\s*\(([^()]*)\)\s*:\s*([\d,.]+)\s*(.*)$/);
    if (!match) return [];
    const [, name, code, quantity, unit] = match;
    return [requestItem({ name, code: code === '-' ? '' : code, quantity: quantity.replaceAll(',', ''), unit })];
  });
}

function transcriptText(raw) {
  let rows = raw;
  if (typeof raw === 'string') {
    try { rows = JSON.parse(raw); } catch { return raw; }
  }
  if (!Array.isArray(rows)) return rows ? JSON.stringify(rows, null, 2) : '';
  return rows.map(m => (m?.role === 'user' ? '고객' : '상담비서') + '\n' + str(m?.content)).join('\n\n');
}

const koreanDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
});

export function readInquiry(row) {
  const d = row.request_details || {};
  const message = str(row.message || row.inquiry_details);
  const [header, ...notes] = message.split('[고객 요청사항]');
  const field = label => str(header.split('[' + label + ':')[1]?.split(']')[0]);
  const work = str(d.work_type) || field('작업유형') || str(row.work_type);
  const site = str(d.site_type) || field('현장');
  const area = str(row.area) || field('예상평수') || (str(d.area_pyeong) && str(d.area_pyeong) + '평');
  const date = str(d.preferred_date) || field('희망일');
  const contact = str(d.consultation_type) || field('상담방법');
  const items = Array.isArray(d.selected_items) ? d.selected_items.map(requestItem) : legacyItems(header);
  const accessories = [...strings(d.accessory_options), str(d.extra_accessory_text)].filter(Boolean).join(', ')
    || [...header.matchAll(/\[(?:선택|추가) 부자재\]\s*:\s*([^\n]+)/g)].map(m => m[1]).join(', ');
  const memo = str(d.request_memo) || notes.join('[고객 요청사항]').trim() || (!field('작업유형') ? message : '');
  const name = str(row.customer_name || row.name) || '이름 미입력';
  const type = str(row.inquiry_type) || '일반 문의';
  const reference = (type.includes('견적') || work ? 'EST-' : 'INQ-') + String(row.id).slice(0, 8).toUpperCase();
  const received = Number.isFinite(Date.parse(row.created_at)) ? koreanDate.format(new Date(row.created_at)) : '';
  const transcript = transcriptText(row.full_transcript);
  const search = [row.id, reference, 'EST-' + row.id, 'INQ-' + row.id, name, row.name, row.phone, row.email,
    row.address, type, work, site, area, date, contact, memo, accessories, message, transcript,
    row.admin_memo, received, ...items.flatMap(i => [i.brand, i.name, i.code, i.spec, itemLabel(i)])].map(clean).join('|');
  return { ...row, message, name, type, work, site, area, date, contact, items, accessories, memo,
    reference, received, transcript, search };
}

export function filterInquiries(rows, { search = '', status, unread, type } = {}) {
  const terms = search.split(/\s+/).map(clean).filter(Boolean);
  return rows.filter(row => (!status || row.status === status) && (!unread || row.is_read !== true)
    && (!type || row.type === type) && terms.every(term => row.search.includes(term)));
}

export function findInquiry(rows, id) {
  if (!id) return null;
  const key = id.replace(/^(EST|INQ)-/i, '').toLowerCase();
  const matches = rows.filter(row => row.id === key || (key.length === 8 && row.id.startsWith(key)));
  return matches.length === 1 ? matches[0] : null;
}
