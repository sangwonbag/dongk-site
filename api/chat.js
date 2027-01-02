import OpenAI from 'openai';
import { consultation } from '../server/storeChatPolicy.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if (req.method !== 'POST') {
    res.setHeader('Allow','POST');
    return res.status(405).json({error:'Method not allowed'});
  }
  const type = String(req.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return res.status(415).json({error:'JSON required'});
  const input = consultation(req.body);
  if (!input) return res.status(400).json({error:'상담 내용을 확인해 주세요.'});
  const unavailable = {error:'상담 연결이 지연되고 있습니다.'};
  if (!process.env.OPENAI_API_KEY) return res.status(503).json(unavailable);
  try {
    const openai = new OpenAI({timeout:15000,maxRetries:0});
    const result = await openai.chat.completions.create(input);
    const answer = result?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) return res.status(502).json(unavailable);
    return res.status(200).json({response:answer});
  } catch {
    // Do not include provider diagnostics, request payloads or credentials in logs.
    console.error('[store-chat] provider unavailable');
    return res.status(502).json(unavailable);
  }
}
