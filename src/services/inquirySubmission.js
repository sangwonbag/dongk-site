import { trafficInsertFields } from '../lib/analytics.js';
import { supabase } from '../lib/supabaseClient.js';

// Generate the receipt before the write. No SELECT permission is needed to return it.
export function newInquiryId(crypto = globalThis.crypto) {
  if (crypto?.randomUUID) return crypto.randomUUID();
  if (!crypto?.getRandomValues) throw new Error('접수번호 생성에 실패했습니다.');
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export async function insertInquiry(row) {
  if (!supabase) throw new Error('Supabase 클라이언트가 초기화되지 않았습니다.');
  const id = newInquiryId();
  // Returning a representation would require access to existing customer records.
  const { error } = await supabase.from('inquiries').insert({
    ...trafficInsertFields(),
    id, name: row.name, customer_name: row.customer_name, phone: row.phone,
    email: row.email, address: row.address, area: row.area, inquiry_type: row.inquiry_type,
    message: row.message, request_details: row.request_details, status: 'new', is_read: false
  });
  if (error) throw error;
  return id;
}

export function submitChatInquiry(form) {
  const name = form.name.trim();
  const material = form.material_of_interest.trim();
  return insertInquiry({
    name, customer_name: name, phone: form.phone.trim(),
    address: form.address.trim() || null, area: form.area.trim() || null,
    inquiry_type: '상담문의',
    message: [material && '관심 자재: ' + material, form.inquiry_details.trim()].filter(Boolean).join('\n') || null
  });
}
