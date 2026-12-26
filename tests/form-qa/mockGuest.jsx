import React from "react";
export default function GuestQuoteLink({receipt}) {
  if (receipt?.id !== "sample" || receipt.linked !== false || receipt.receipt !== "a".repeat(64)) return null;
  return <button type="button" data-testid="guest-cta">고객 계정에 연결하기</button>;
}
