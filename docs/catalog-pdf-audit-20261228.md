# 2026-12-28 카탈로그 PDF 대조

## 범위와 확인 방법
- 사이트 등록 샘플북 95권, DB 활성 자재 4,592개 기준으로 조사. 공식 제조사 및 공식 자료실이 연결하는 원본만 추가한다.
- `manufacturer_pdf_content`: 웹 검색/문서 열람 도구에서 제조사 PDF 본문과 제품명 확인. 네트워크 접근 오류 때문에 당일 브라우저 HTTP 응답 및 최신 발행판 전체 확인은 완료되지 않음.
- `public_storage_metadata`: 기존 공개 Supabase 저장소의 MIME/파일 크기 확인. 실제 외부 HTTP 다운로드는 아직 확인되지 않음.
- `manufacturer_listing_only`: 공식 자료실에서 해당 카탈로그 존재와 다운로드 항목 확인. 직접 PDF 원문은 미확인으로 표시한다.
- 기존 이미지 샘플북/제조사 뷰어를 그대로 유지. 비용 및 재배포 제한을 고려하여 공식 원본 링크를 추가하며 PDF를 복제 저장하지 않는다.

## 신규/갱신 PDF 링크
- 2025 LX 엑스컴포트(5.0T): https://ebooklxfloors.com/pc/sheet/heterogeneous/6/pdf.pdf (manufacturer_pdf_content; 공식 PDF 보기)
- 2025 LX 은행목(2.0T): https://ebooklxfloors.com/pc/sheet/heterogeneous/5/pdf.pdf (manufacturer_pdf_content; 공식 PDF 보기)
- 2025 LX 지아사랑애(3.2T/2.7T): https://ebooklxfloors.com/pc/sheet/heterogeneous/7/pdf.pdf (manufacturer_pdf_content; 2.7T 공식 PDF 보기 (3.2T 제외))
- 2025 LX 지아소리잠(4.5T): https://www.ebooklxfloors.com/pc/sheet/heterogeneous/10/pdf.pdf (manufacturer_pdf_content; 공식 PDF 보기)
- 2026 LX 지아자연애(2.2T): https://ebooklxfloors.com/pc/sheet/heterogeneous/3/pdf.pdf (manufacturer_pdf_content; 2026 공식 PDF 보기)
- 2025 LX 보타닉: https://ebooklxfloors.com/pc/tile/lvt/13/pdf.pdf (manufacturer_pdf_content; 공식 PDF 보기)
- 2025 LX 프레스티지: https://ebooklxfloors.com/pc/tile/lvt/1/2025_prestg.pdf (manufacturer_pdf_content; 2025 공식 PDF 보기)
- 2025 LX 하우스: https://ebooklxfloors.com/pc/tile/lvt/5/pdf.pdf (manufacturer_pdf_content; 공식 PDF 보기)
- 2025 LX 하우스스타일: https://ebooklxfloors.com/pc/tile/lvt/4/pdf.pdf (manufacturer_pdf_content; 공식 PDF 보기)
- KCC 센스타일 트랜디: https://ymoshkaiwvnmhhcglpjj.supabase.co/storage/v1/object/public/samplebooks/kcc_senstyle_trendy.pdf (public_storage_metadata; 보관된 PDF 보기)
- 녹수 에코홈 2000: https://www.noxglobal.com/kor/m/_interface/down.php?filePath=%2Fupload%2Fsupport%2F&newName=%2Fupload%2Fsupport%2FE17616251909334.pdf&orgName=LVT%EC%B9%B4%EB%8B%AC%EB%A1%9C%EA%B7%B8.pdf (manufacturer_pdf_content; 녹수 종합 PDF 보기)
- 녹수 오키드 3000: https://www.noxglobal.com/kor/m/_interface/down.php?filePath=%2Fupload%2Fsupport%2F&newName=%2Fupload%2Fsupport%2FE17616251909334.pdf&orgName=LVT%EC%B9%B4%EB%8B%AC%EB%A1%9C%EA%B7%B8.pdf (manufacturer_pdf_content; 녹수 종합 PDF 보기)
- 녹수 프라임 1500: https://www.noxglobal.com/kor/m/_interface/down.php?filePath=%2Fupload%2Fsupport%2F&newName=%2Fupload%2Fsupport%2FE17616251909334.pdf&orgName=LVT%EC%B9%B4%EB%8B%AC%EB%A1%9C%EA%B7%B8.pdf (manufacturer_pdf_content; 녹수 종합 PDF 보기)
- 유성 피네오 디럭스타일: https://c19f865f-ad9d-4cef-82dd-9a9bb3eab326.filesusr.com/ugd/742774_b117edcb432347028a51b142af497e7d.pdf (manufacturer_pdf_content; 공식 PDF 보기)
- 녹수 어쿠스틱 세타그립: https://www.noxglobal.com/kor/m/_interface/down.php?filePath=%2Fupload%2Fsupport%2F&newName=%2Fupload%2Fsupport%2FE17616251909334.pdf&orgName=LVT%EC%B9%B4%EB%8B%AC%EB%A1%9C%EA%B7%B8.pdf (manufacturer_pdf_content; 녹수 종합 PDF 보기)
- 한솔 SB마루 강: https://www.hansolhomedeco.com/download/catalogue_sb_kang.pdf (manufacturer_pdf_content; 공식 PDF 보기)

## 공식 자료실 신규 연결 (원문 직접 확인 미완료)
- 대진 데코리아 타일 2024: https://www.decoria.co.kr/ko/board/index.php?fn=view&no=2024032011415825642&page=1&table_nm=catalog — 공식 최신 공개 타일 카탈로그 목록에서 2024년판 확인. PDF 파일명 2024-decoria tile-catalog-web.pdf.
- 한솔 스톤 VOL.4, 울트라강: https://www.hansolhomedeco.com/home/customer/cus06_catalog.jsp — 공식 최신 자료실의 항목 확인.
- 유성 피오네 모던2: https://www.fineoflooring.com/blank-10 — 자료실에 다운로드 항목이 있으나 PDF 본문 접근 불가.

## 미확인 및 후속
- 제조사 원문 직접 접근이 제한된 KCC 프로/센스레이 및 장판, 동신, 현대, 재영, 스완, 코오롱, 아이바닥, 벽지 전반, LX 뉴청맥/에코노플러스/OA/렉스코트/EQ플로어 및 사랑애 3.2T 등은 기존 상태 유지. EQ Floor 자료에서 두께가 상이하여 연결하지 않음.
- 직접 열람이 되지 않는 항목은 제조사 공식 자료실에서 파일 다운로드를 재검증한 뒤 갱신해야 한다. 모든 자료가 최신이라고 표시하지 않는다.
