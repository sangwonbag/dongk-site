import { supabase } from "../../lib/supabaseClient.js";

export const certificateBucket = "business-certificates";
const fileTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
export const mayOrder = (gate) => gate?.mode === "disabled" ||
  (["upload", "review"].includes(gate?.mode) &&
    (gate.status === "approved" || (gate.mode === "upload" && gate.status === "submitted")));

export async function readBusinessOrderStatus() {
  const { data, error } = await supabase.rpc("dk_business_order_status");
  if (error) throw error;
  if (!["disabled", "upload", "review"].includes(data?.mode)) throw new Error("사업자 확인 상태를 조회하지 못했습니다.");
  return data;
}

export async function submitCertificate(file) {
  if (!file || !fileTypes.has(file.type) || file.size <= 0 || file.size > 5 * 1024 * 1024) {
    throw new Error("5MB 이하의 PDF, JPG 또는 PNG 파일을 선택해 주세요.");
  }
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const validHeader = {
    "application/pdf": bytes.slice(0, 5).join(",") === "37,80,68,70,45",
    "image/jpeg": bytes.slice(0, 3).join(",") === "255,216,255",
    "image/png": bytes.join(",") === "137,80,78,71,13,10,26,10",
  }[file.type];
  if (!validHeader) throw new Error("파일 확장자와 실제 형식이 다릅니다.");
  const { data: objectName, error: beginError } = await supabase.rpc("dk_business_begin_upload");
  if (beginError || !objectName) throw beginError || new Error("제출을 시작할 수 없습니다.");
  // If the prior request uploaded the file but did not reach submission, reuse that file.
  const { error: priorError } = await supabase.rpc("dk_business_submit", { p_name: objectName });
  if (!priorError) return;
  const { error: uploadError } = await supabase.storage.from(certificateBucket).upload(objectName, file, {
    upsert: false, contentType: file.type, cacheControl: "0",
  });
  if (uploadError) throw uploadError;
  const { error } = await supabase.rpc("dk_business_submit", { p_name: objectName });
  if (error) throw error;
}
