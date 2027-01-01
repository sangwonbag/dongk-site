# Samplebook asset repair, 2027-01-01

The nine LX PDFs preserve the locally supplied manufacturer editions. They replace external ebooklxfloors.com links with certificate hostname mismatches. The PDF bytes are unchanged; SHA-256, lengths and page counts are recorded in scripts/lxCatalogAssets.json. Ten-MiB parts are reassembled before Vite copies public assets, following the existing catalog-parts build workflow.

The 2025 ZIA Sarangae original includes both 3.2T and 2.7T; its link label reflects that. Existing image page arrays, catalog destinations and book IDs are unchanged.

All 245 LX pages parsed and rendered successfully. Each selected cover below was visually reviewed against the manufacturer source. The five new covers use contain sizing so their titles remain visible.

| Book ID | Cover source | Notes |
| --- | --- | --- |
| nox-setagrip | https://www.noxglobal.com/kor/m/_interface/down.php?filePath=%2Fupload%2Fsupport%2F&newName=%2Fupload%2Fsupport%2FE17616251909334.pdf&orgName=LVT%EC%B9%B4%EB%8B%AC%EB%A1%9C%EA%B7%B8.pdf | 별도 세타그립 전용책이 아니라 세타그립을 포함하는 녹수 LVT 종합 카탈로그임. 표지에 ACOUSTIC SETAGRIP, ORCHID3000, ECOHOME2000, PRIME1500이 표시되며 현재 사이트 설명/PDF와 일치. |
| daejin-decoria-tile-2024 | https://www.decoria.co.kr/uploadfile/WebEditor/5wvxl2g9.jpg | 2024.03.20 제조사 게시물의 해당 첨부 PDF와 게시물 공식 앞표지 JPG가 일치함. PDF 첫 장은 앞뒤 표지 펼침; 공식 앞표지 JPG를 추천. |
| hansol-sb-strong | https://www.hansolhomedeco.com/download/catalogue_sb_kang.pdf | 첫 표지 SB STRONG FLOORING VOL.2 확인. 표지 밖 10 mm 인쇄 재단선 여백만 문서 영역 렌더에서 제외. |
| hansol-sb-stone-vol4 | https://www.hansolhomedeco.com/plugin/board/data/user/index.do?bdMode=download&boardId=BOARD000000000010014&fileId=BDFILE00000000012146 | 첫 PDF 페이지의 오른쪽 앞표지만 문서 영역 렌더. 뒷표지와 4 mm 책등 제외. 실제 표지에 SB STONE COLLECTION VOL.4, 발행일 2025.10 표시. |
| hansol-ultrastrong | https://www.hansolhomedeco.com/plugin/board/data/user/index.do?bdMode=download&boardId=BOARD000000000010014&fileId=BDFILE00000000012363 | 첫 페이지에 ULTRA STRONG / 울트라강 표기 확인. 원본 표지 전체 사용. |
