// Isolated fixture. No session, production records, emails, network, or order mutations.
const scenario = new URLSearchParams(location.search).get('case');
let record = null;
export const fetchQuote = async () => record;
export const quoteError = error => error.message;
const client = { rpc: async (name, payload) => {
  if (payload.p_inquiry_id !== 'qa-inquiry-1') throw new Error('unexpected inquiry');
  if (name === 'dk_inquiry_checkout_status') {
    if (scenario === 'error') return {error:new Error('unavailable')};
    const linked = scenario !== 'unlinked';
    const available = linked && scenario !== 'denied' && ['quoted','approved'].includes(record?.stage);
    return {data:{customer_linked:linked,checkout_available:available,checkout_reason:available ? null : '상담 확인이 필요합니다.'}};
  }
  if (name !== 'dk_save_inquiry_quote') throw new Error('unintended RPC');
  if (payload.p_revision !== (record?.revision || 0)) throw new Error('QUOTE_REVISION_CONFLICT');
  record = {
    revision:payload.p_revision + 1, stage:payload.p_stage,
    quote:payload.p_quote,schedule_date:payload.p_schedule_date,schedule_note:payload.p_schedule_note
  };
  return { data:record };
} };
const verify = () => {};
export const useInquiryAccess = () => ({client, verify});
