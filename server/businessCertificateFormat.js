export const MAX_CERTIFICATE_BYTES = 4 * 1024 * 1024;
const weights = [1, 3, 7, 1, 3, 7, 1, 3, 5];
export function validRegistrationNumber(raw) {
  const digits = raw.replace(/\D/g, "");
  if (!/^\d{10}$/.test(digits) || /^0{10}$/.test(digits)) return false;
  const nums = [...digits].map(Number);
  const total = weights.reduce((sum, weight, i) => sum + nums[i] * weight, 0) + Math.floor(nums[8] * 5 / 10);
  return (10 - total % 10) % 10 === nums[9];
}
export function inspectCertificateText(raw) {
  const merged = String(raw).normalize("NFKC").slice(0, 12000).replace(/[‐‑‒–—−]/g, "-").replace(/\s/g, "");
  const failures = [];
  if (!/사업자등록증/.test(merged) || /사업자등록증명/.test(merged)) failures.push("title");
  const m = merged.match(/(?<!법인)등록번호[:：]?([0-9-]{10,14})(?![0-9-])/);
  if (!m || !validRegistrationNumber(m[1])) failures.push("number");
  const field = (pattern) => {
    const value = merged.match(pattern)?.[1];
    return value && /^[가-힣A-Za-z0-9()㈜&-]{2,}/.test(value)
      && !/^(?:대표자|성명|상호|등록번호|개업연월일|사업장소재지|법인등록번호|업태|종목)/.test(value);
  };
  if (!field(/(?:상호(?:\(법인명\))?|법인명)[:：]?([^:：]+)/)) failures.push("company");
  if (!field(/(?:대표자(?:성명)?|성명)[:：]?([^:：]+)/)) failures.push("representative");
  const address = merged.match(/사업장소재지[:：]?(.{2,180}?)(?:사업의종류|업태|종목|발급사유|법인등록번호|전자세금계산서|$)/)?.[1];
  if (!address || !/[가-힣]{2,}/.test(address) || !/\d/.test(address)) failures.push("address");
  return { ok: failures.length === 0, failures };
}
export function detectCertificateType(bytes) {
  if (bytes.subarray(0,5).toString() === "%PDF-") return "pdf";
  if (bytes.subarray(0,3).toString("hex") === "ffd8ff") return "jpeg";
  if (bytes.subarray(0,8).toString("hex") === "89504e470d0a1a0a") return "png";
  return null;
}
