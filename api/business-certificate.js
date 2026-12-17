import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { MAX_CERTIFICATE_BYTES, detectCertificateType } from "../server/businessCertificateFormat.js";
const msg = {
  file: "PDF, JPG 또는 PNG 사업자등록증을 올려 주세요.",
  unreadable: "파일을 읽을 수 없습니다. 암호가 없는 PDF나 선명한 사진을 올려 주세요.",
  title: "‘사업자등록증’ 제목",
  number: "사업자등록번호 10자리",
  company: "상호 또는 법인명",
  representative: "대표자명 또는 성명",
  address: "사업장 소재지",
};
async function readBinary(req) {
  if (Buffer.isBuffer(req.body) || req.body instanceof Uint8Array) {
    return req.body.length <= MAX_CERTIFICATE_BYTES ? Buffer.from(req.body) : null;
  }
  const chunks = [];
  let len = 0;
  for await (const chunk of req) {
    const next = Buffer.from(chunk);
    len += next.length;
    if (len > MAX_CERTIFICATE_BYTES) return null;
    chunks.push(next);
  }
  return Buffer.concat(chunks, len);
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") return res.status(405).json({ message: "지원하지 않는 방식입니다." });
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const validatorKey = process.env.BUSINESS_CERT_VALIDATOR_KEY;
  // Only production or an explicitly isolated test deployment can accept uploads.
  if (!url || !anon || !validatorKey || (process.env.VERCEL_ENV !== "production" && process.env.BUSINESS_CERT_ISOLATED_TEST !== "1")) {
    return res.status(503).json({ message: "현재 사업자등록증을 확인할 수 없습니다." });
  }
  try {
    // Operator probe uses a synthetic fixture only and never calls Auth or writes an account.
    const probe = req.headers["x-dk-certificate-probe"];
    if (typeof probe === "string") {
      if (probe.length !== 64 || !/^[0-9a-f]{64}$/.test(probe) ||
          !/^[0-9a-f]{64}$/.test(validatorKey) ||
          !timingSafeEqual(Buffer.from(probe), Buffer.from(validatorKey))) return res.status(401).json({ ok: false });
      const bytes = await readBinary(req);
      if (!bytes?.length) return res.status(413).json({ ok: false });
      const { analyzeCertificate } = await import("../server/businessCertificateOcr.js");
      return res.status(200).json({ ok: (await analyzeCertificate(bytes)).ok });
    }
    const bearer = req.headers.authorization;
    const token = typeof bearer === "string" ? bearer.match(/^Bearer ([^\s]+)$/)?.[1] : null;
    if (!token) return res.status(401).json({ message: "다시 로그인해 주세요." });
    const db = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await db.auth.getUser(token);
    if (authError || !user || user.is_anonymous) return res.status(401).json({ message: "다시 로그인해 주세요." });
    if (req.headers["content-type"]?.split(";")[0] !== "application/octet-stream") {
      return res.status(415).json({ message: msg.file });
    }
    if (Number(req.headers["content-length"]) > MAX_CERTIFICATE_BYTES) {
      return res.status(413).json({ message: "4MB 이하 파일을 올려 주세요." });
    }
    const bytes = await readBinary(req);
    if (!bytes || !bytes.length) return res.status(413).json({ message: "4MB 이하 파일을 올려 주세요." });
    if (!detectCertificateType(bytes)) return res.status(415).json({ message: msg.file });
    const { data: claim, error: claimError } = await db.rpc("dk_business_claim_attempt");
    if (claimError) throw claimError;
    if (claim === "already") return res.status(200).json({ ok: true });
    if (claim === "limited") return res.status(429).json({ message: "시도 횟수가 많습니다. 10분 뒤 다시 시도해 주세요." });
    if (claim !== "allowed") return res.status(409).json({ message: "현재 인증서 제출을 받지 않습니다." });
    const { analyzeCertificate } = await import("../server/businessCertificateOcr.js");
    const result = await analyzeCertificate(bytes);
    if (!result.ok) {
      const first = result.failures[0];
      const message = !first || ["file", "unreadable"].includes(first) ? (msg[first] || msg.unreadable) :
        `${result.failures.map((key) => msg[key]).filter(Boolean).join(", ")}을(를) 확인하지 못했습니다. 전체가 선명하게 보이는 파일을 올려 주세요.`;
      return res.status(422).json({ message });
    }
    const { data: confirmed, error: confirmError } = await db.rpc("dk_business_confirm_document", {
      p_validator_key: validatorKey,
    });
    if (confirmError || !confirmed) throw confirmError || new Error("confirmation unavailable");
    return res.status(200).json({ ok: true });
  } catch {
    // Do not log document bytes, OCR output, credential headers or error bodies.
    return res.status(503).json({ message: "지금은 등록증 확인을 완료할 수 없습니다. 잠시 후 다시 시도해 주세요." });
  }
}
