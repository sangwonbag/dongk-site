const key = "dk.homeGuide.v1";

function showHomeGuide() {
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const manual = /[?&]homeGuide=1(?:&|$)/.test(location.search);
  const landing = /^\/(?:index\.html|materials|cases|company|customer-center|samplebooks|guide)?(?:\/|$)/i.test(location.pathname);
  if (!manual) {
    if (!landing || navigator.standalone || window.matchMedia?.("(display-mode: standalone)")?.matches) return;
    try {
      if (localStorage.getItem(key)) return;
    } catch { /* Private browsing may block storage. */ }
  }

  const desktop = !apple && !/Android/i.test(ua);
  const samsung = /SamsungBrowser/i.test(ua);
  const embedded = /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|; wv\)/i.test(ua);
  const external = embedded || (apple ? !/Safari/i.test(ua) || /CriOS|FxiOS|EdgiOS/i.test(ua)
    : !samsung && (!/Chrome/i.test(ua) || /EdgA|OPR/i.test(ua)));
  const browser = apple ? "Safari" : samsung && !embedded ? "삼성 인터넷" : "Chrome";
  const steps = desktop ? [
    "<b>아이폰 · Safari</b><br>공유 → 홈 화면에 추가 → 추가",
    "<b>갤럭시 · 삼성 인터넷</b><br>메뉴(☰) → 현재 페이지 추가 → 홈 화면 → 추가",
    "<b>안드로이드 · Chrome</b><br>더보기(⋮) → 홈 화면에 추가 → 설치 또는 바로가기 만들기"
  ] : apple ? [
    "도구 막대에서 <b>공유</b>를 누르세요. 안 보이면 <b>더보기(…)</b>를 먼저 누르세요.",
    "목록을 내려 <b>홈 화면에 추가</b>를 선택하세요.",
    "오른쪽 위 <b>추가</b>를 누르세요."
  ] : browser === "삼성 인터넷" ? [
    "아래쪽 <b>메뉴(☰)</b>를 누르세요.",
    "<b>현재 페이지 추가</b>를 누르고 <b>홈 화면</b>을 선택하세요.",
    "확인 창에서 <b>추가</b>를 누르세요."
  ] : [
    "오른쪽 위 <b>더보기(⋮)</b>를 누르세요.",
    "<b>홈 화면에 추가</b>를 선택하세요.",
    "<b>설치</b> 또는 <b>바로가기 만들기</b>를 누르고 안내에 따라 완료하세요."
  ];

  const dialog = document.createElement("dialog");
  dialog.id = "dk-home-guide";
  dialog.setAttribute("aria-labelledby", "dk-guide-title");
  dialog.innerHTML = `
    <style>
      #dk-home-guide{position:fixed;inset:0;margin:auto;width:min(390px,92vw);max-height:88vh;max-height:88dvh;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;border:0;border-radius:22px;padding:24px;background:white;color:#30251e;box-shadow:0 18px 70px #23180f33;font:15px/1.55 system-ui,sans-serif;word-break:keep-all;text-align:left}
      #dk-home-guide::backdrop{background:rgba(22,17,13,.52)}
      #dk-guide-title{font-size:22px;line-height:1.35;letter-spacing:-.7px;margin:14px 0 6px}
      #dk-home-guide p{margin:0 0 16px;color:#615953}
      #dk-home-guide section{background:#f8f5f1;padding:16px;border-radius:14px;margin:0}
      #dk-home-guide ol{padding:0;margin:0;list-style:none}
      #dk-home-guide li{display:flex;gap:9px;margin-top:10px;align-items:flex-start}
      #dk-home-guide li span:first-child{flex:0 0 22px;text-align:center;border-radius:50%;background:#e9dfd2;font:bold 13px/22px system-ui}
      #dk-home-guide button{font:inherit;cursor:pointer;border:0;border-radius:12px;min-height:44px}
      #dk-home-guide form{display:flex;gap:10px;margin-top:18px}
      #dk-home-guide form button{flex:1;padding:10px 4px;background:white;color:#60564e}
      #dk-home-guide form button:last-child{background:#3a2a1e;color:white;font-weight:700}
    </style>
    <div style="display:flex;align-items:center;gap:10px;color:#755233;font-weight:700">
      <img src="/dk-apple-touch-icon-transparent.png?v=5" width="38" height="38" alt="">동경바닥재
    </div>
    <h2 id="dk-guide-title">홈 화면에 동경바닥재를 추가하세요</h2>
    <p>다음부터는 아이콘 한 번으로 자재를 찾고 견적을 문의할 수 있어요.</p>
    ${desktop ? "<p>휴대폰에서 <b>dkfloor.co.kr</b>을 열고 아래 순서대로 눌러 주세요.</p>" : external ? "<p>먼저 <b>" + browser + "</b>에서 <b>dkfloor.co.kr</b>을 열어 주세요.</p>" : ""}
    <section><strong>${desktop ? "휴대폰별 추가 방법" : browser + "에서 추가하는 방법"}</strong>
      <ol>${steps.map((step,i) => "<li><span>" + (i+1) + "</span><span>" + step + "</span></li>").join("")}</ol>
    </section>
    <form method="dialog">
      <button value="hide">다시 보지 않기</button>
      <button value="close" autofocus>닫기</button>
    </form>`;
  dialog.addEventListener("close", () => {
    try {
      if (dialog.returnValue === "hide") localStorage.setItem(key, "1");
    } catch { /* Closing should always work. */ }
    dialog.remove();
  }, { once: true });
  document.body.append(dialog);
  if (typeof dialog.showModal === "function") {
    dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
    Object.assign(dialog.style, { display: "block", zIndex: "2147483647", height: "fit-content" });
    dialog.querySelector("form").addEventListener("submit", event => {
      event.preventDefault();
      dialog.returnValue = event.submitter?.value || document.activeElement?.value;
      dialog.dispatchEvent(new Event("close"));
    });
  }
}

showHomeGuide();
