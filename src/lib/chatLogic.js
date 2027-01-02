export const getNextRuleBasedMessage = (history, userInput) => {
    const step = history.filter(m => m.role === 'assistant').length;
    let options = [];
    let text = "";

    if (step === 1) {
        text = "시공하실 공간은 어디인가요?";
        options = ["아파트/빌라/주택", "상가", "사무실", "병원/학원/매장", "원룸/오피스텔"];
    } else if (step === 2) {
        text = "시공하실 평수 또는 대략적인 면적을 알려주세요.";
        options = ["상담후결정", "처음으로"];
    } else if (step === 3) {
        text = "원하시는 분위기나 스타일이 있나요?";
        options = ["우드", "대리석", "화이트/심플", "고급형", "저렴/실용적", "내구성 우선"];
    } else if (step === 4) {
        text = "어떤 예산을 생각하고 계신가요?";
        options = ["저렴한 가격", "가성비", "고급형", "아직 모름"];
    } else {
        const fullText = history.map(h => h.content).join(" ") + " " + (userInput || "");
        
        if (fullText.includes("상가") || fullText.includes("사무실") || fullText.includes("매장") || fullText.includes("내구성")) {
            text = "고객님의 공간과 예산을 고려했을 때, 내구성이 좋고 유지보수가 쉬운 **데코타일(녹수, 재영, 동신 등)**이나 **카페트타일**을 추천해 드립니다.\n\n현장 사진이나 평수를 알려주시면 더 정확히 안내드릴 수 있습니다. 전화 상담을 원하시면 02-487-9775로 연락 주세요.";
        } else if (fullText.includes("고급형") || fullText.includes("우드") || fullText.includes("마루")) {
             text = "고객님께는 고급스러운 인테리어 효과와 자연스러운 질감을 줄 수 있는 **동화/구정 마루** 또는 보행감이 우수한 **LX 장판 4.5T~5.0T**를 추천해 드립니다.\n\n정확한 견적은 현장 상태와 자재에 따라 달라지니 02-487-9775로 전화 주시면 친절히 상담해 드리겠습니다.";
        } else if (fullText.includes("벽지")) {
             text = "벽지 시공을 생각하시는군요! 깔끔하고 다양한 디자인이 있는 **LX, 개나리, 신한 벽지**를 추천해 드립니다.\n\n정확한 견적은 평수와 시공 환경에 따라 달라지니 02-487-9775로 전화 주시면 친절히 상담해 드리겠습니다.";
        } else {
            text = "주거 공간에 적합하고 가성비가 좋은 **LX 장판 2.2T~3.2T** 제품군을 추천해 드립니다. 가성비와 생활성을 모두 챙길 수 있습니다.\n\n정확한 견적은 현장 상태와 자재에 따라 달라지니 02-487-9775로 전화 주시면 친절히 상담해 드리겠습니다.";
        }
    }

    return { role: 'assistant', content: text, options };
};
