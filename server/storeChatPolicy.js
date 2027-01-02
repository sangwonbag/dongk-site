import { SYSTEM_PROMPT } from './storeChatPrompt.js';

// The server supplies the sole instruction. No lookup, payment or order tools.
export function consultation(body) {
  const rows = body?.messages;
  if (!Array.isArray(rows) || !rows.length || rows.length > 64 || rows.at(-1)?.role !== 'user') return null;
  // Older clients still send one leading system message. Ignore it completely.
  const history = rows.slice(rows[0]?.role === 'system' ? 1 : 0).slice(-16);
  const messages = [{role: 'system', content: SYSTEM_PROMPT}];
  let total = 0;
  for (const row of history) {
    if (!row || !['user','assistant'].includes(row.role) || typeof row.content !== 'string') return null;
    const value = row.content.trim();
    total += value.length;
    if (!value || value.length > 3000 || total > 12000) return null;
    // Reduce unnecessary contact details in model requests. Not a full PII detector.
    const content = value.replace(/\b01[016789][ -]?\d{3,4}[ -]?\d{4}\b/g,'[연락처]')
      .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g,'[이메일]');
    messages.push({role:row.role, content});
  }
  return { model:'gpt-4o-mini', messages, temperature:0.7, max_tokens:500, store:false };
}
