import { supabase } from "../../lib/supabaseClient.js";

export const mayOrder = (gate) => gate?.mode === "disabled" || (gate?.mode === "upload" && gate?.status === "approved");

export async function readBusinessOrderStatus() {
  const { data, error } = await supabase.rpc("dk_business_order_status");
  if (error) throw error;
  if (!["disabled", "upload"].includes(data?.mode)) throw new Error("사업자 확인 상태를 조회하지 못했습니다.");
  return data;
}

export async function submitCertificate(file) {
  const types = ["application/pdf", "image/jpeg", "image/png"];
  if (!file || !types.includes(file.type) || file.size <= 0 || file.size > 4 * 1024 * 1024) {
    throw new Error("4MB 이하의 PDF, JPG 또는 PNG 파일을 선택해 주세요.");
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("다시 로그인한 뒤 올려 주세요.");
  const response = await fetch("/api/business-certificate", {
    method: "POST", body: file,
    headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/octet-stream" },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.ok) throw new Error(result.message || "등록증을 확인하지 못했습니다. 다시 시도해 주세요.");
}
