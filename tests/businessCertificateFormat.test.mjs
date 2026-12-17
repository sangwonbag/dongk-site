import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectCertificateText, validRegistrationNumber, detectCertificateType } from "../server/businessCertificateFormat.js";
const normal = "사 업 자 등 록 증 (개인사업자)\n등록번호: 101-20-99992\n상 호: 가상테스트상사\n성 명: 테스트인\n사업장 소재지: 가상시 시험로 12\n업태: 도매";
test("recognizes personal and corporate standard labels", () => {
  assert.equal(inspectCertificateText(normal).ok, true);
  assert.equal(inspectCertificateText(normal.replace("상 호", "법인명").replace("성 명", "대표자")).ok, true);
});
test("rejects missing fields and noncertificate formats", () => {
  for (const value of [
    normal.replace("사 업 자 등 록 증", "거래명세서"),
    normal.replace("사 업 자 등 록 증", "사업자등록증명"),
    normal.replace("101-20-99992", "101-20-99993"),
    normal.replace("테스트인", ""),
    normal.replace("가상테스트상사", ""),
    normal.replace("가상시 시험로 12", ""),
  ]) assert.equal(inspectCertificateText(value).ok, false, value);
});
test("checks number and actual file headers", () => {
  assert.equal(validRegistrationNumber("101-20-99992"), true);
  assert.equal(validRegistrationNumber("000-00-00000"), false);
  assert.equal(detectCertificateType(Buffer.from("%PDF-")), "pdf");
  assert.equal(detectCertificateType(Buffer.from("89504e470d0a1a0a","hex")), "png");
  assert.equal(detectCertificateType(Buffer.from("ffd8ff","hex")), "jpeg");
  assert.equal(detectCertificateType(Buffer.from("<html>")), null);
});
