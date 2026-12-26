import React from "react";
const guest = new URLSearchParams(window.location.search).has("guest");
const sample = { id: "qa-sample-customer", name: "테스트 거래처", phone: "010-0000-0000", isLoggedIn:true };
const cartItems = [ { id:"unrelated", code:"CART-ONLY", name:"별도 장바구니", quantity:17, unit:"BOX" } ];
export const useAuth = () => ({user:guest ? null : sample, loading:false, openLoginModal:()=>{}});
export const useEstimateCart = () => ({cartItems});
export const OFFICE_PHONE = "02-000-0000";
export const OFFICE_ADDRESS = "하남시";
export const NAVER_MAP_URL = "#";
export const HIDE_SUB_MATERIALS = true;
export const ACCESSORIES_ENABLED = false;
export const loadDaumPostcode = async () => { throw new Error("No external address requests allowed"); };
export const getComputedBrand = item => item.brand;
export const formatProductTitle = item => item.name;
export const getProductUnit = item => item.unit;
export const getMaterialImagePath = () => "";
export const getProductImageCandidates = () => [];
export const fetchProductDetailBySlugOrId = async () => { throw new Error("No external catalog requests allowed"); };
export async function createEstimateInquiry(payload) {
  const out = document.getElementById("submits");
  const submitted = JSON.parse(out.textContent);
  submitted.push(payload);
  out.textContent = JSON.stringify(submitted);
  return guest
    ? { id:"sample", estimate_no:"EST-SAMPLE", linked:false, receipt:"a".repeat(64) }
    : { id:"sample", estimate_no:"EST-SAMPLE", linked:true };
}
export default function Frame({children, className}) {
  return children ? <main className={className}>{children}</main> : null;
}
