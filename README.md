# 🪁 AI 굿즈 스토어 (AI Merch Store)

> **Google AI Studio · Gemini API**와 **Three.js**로 만든 WebGL·키네틱 스크롤 굿즈 쇼핑몰 데모
> 가상의 브랜드 **KITEFOLD SUPPLY**의 굿즈를 실시간 3D로 보여 주고, Gemini가 코디를 추천하고 새 굿즈 시안을 디자인합니다.

> ⚠️ **데모 전용입니다.** KITEFOLD SUPPLY는 이 프로젝트를 위해 만든 가상의 브랜드이며, 실제 상품 판매·결제·주문·배송 기능이 없습니다. 결제 정보 입력란도 없습니다. 장바구니는 체험용입니다.

**🔗 바로 보기:** https://djai32521.github.io/AI_Merch_Store/
**🧪 데모 모드(API 키 없이 AI 기능 체험):** https://djai32521.github.io/AI_Merch_Store/?demo

![AI 굿즈 스토어 화면](docs/hero_ko.png)

## 주요 기능

| 기능 | 설명 |
|---|---|
| 🧊 실시간 3D 상품 | 티셔츠·크루넥·캡·비니·머그·보틀·토트백·노트 8종을 Three.js 기본 도형으로 모델링, 상품 이미지도 브라우저에서 렌더링 |
| 🌀 스크롤 스토리텔링 | 히어로 구간을 스크롤하면 3D 상품이 회전·교체되고 챕터 문구가 바뀜 |
| 🔤 키네틱 타이포 | 글자마다 스크롤 위치·속도에 따라 움직이는 거대 아웃라인 텍스트, 속도에 반응해 기울어지는 마키 띠 |
| 🛍️ 상품 상세 | 드래그로 돌려 보는 3D 뷰어, 컬러·사이즈·수량 선택 |
| 🛒 장바구니 데모 | 수량 변경·합계 계산, "데모 주문 완료하기"는 안내 창만 띄우고 장바구니를 비움 (결제 없음) |
| ✨ AI 스타일리스트 | 상황·취향·예산을 입력하면 Gemini가 **카탈로그 안에서만** 상품과 컬러를 골라 이유와 함께 추천 |
| 🎨 AI 굿즈 디자이너 | 콘셉트를 입력하면 Gemini가 상품 종류·이름·프린트 문구·3색 팔레트·가격을 만들고, 3D 시안에 바로 입힘 |
| 🌐 한국어 / English | 기본 한국어, 상단 버튼으로 전환 (`?lang=en`) |
| 🔒 개인정보 | 서버 없음. API 키와 장바구니는 브라우저 localStorage에만 저장 |

## 사용 방법

1. [Google AI Studio](https://aistudio.google.com/apikey)에서 **Get API key** → 무료 API 키를 발급합니다. (둘러보기·장바구니만 쓸 거면 생략 가능)
2. 오른쪽 위 **API 키** 버튼을 눌러 키를 붙여넣고 저장합니다. (기본 모델: `gemini-2.5-flash`)
3. 스크롤하며 3D 상품을 구경하고, 카드를 눌러 상세 화면에서 컬러를 바꿔 봅니다.
4. **AI 스타일리스트**에 "봄 캠핑 가는 친구 선물, 5만원 이하"처럼 입력합니다.
5. **AI 굿즈 디자이너**에 "비 오는 날의 도서관 동아리"처럼 콘셉트를 넣으면 3D 시안이 나옵니다.

## 핵심 코드 — 카탈로그 밖으로 나가지 않는 추천

```js
const STYLIST_SCHEMA = {
  type: "OBJECT",
  properties: {
    headline: { type: "STRING" },
    picks: { type: "ARRAY", items: { type: "OBJECT", properties: {
      id:     { type: "STRING", enum: ["tee","crew","cap","beanie","mug","bottle","tote","note"] },
      color:  { type: "INTEGER", description: "index 0-2 of the product's colors" },
      reason: { type: "STRING" }
    }, required: ["id","color","reason"] } },
    tip: { type: "STRING" }
  },
  required: ["headline","picks","tip"]
};
const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-goog-api-key": API_KEY },
  body: JSON.stringify({
    contents: [{ role: "user", parts: [{ text: `요청: ${query}\nCatalog: ${JSON.stringify(catalog)}` }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: STYLIST_SCHEMA }
  })
});
```

상품 `id`를 **enum**으로 묶어서 Gemini가 없는 상품을 지어내지 못하게 하고, 받은 컬러 인덱스도 0~2로 다시 확인합니다.

## 로컬 실행

빌드 과정이 없는 순수 HTML/CSS/JS 앱입니다. ES 모듈을 쓰므로 로컬 서버로 여세요.

```bash
git clone https://github.com/djai32521/AI_Merch_Store.git
cd AI_Merch_Store
npx serve .        # 또는 python -m http.server 8080
```

## 파일 구조

```
index.html   화면 구조 + SEO 메타태그 + JSON-LD + three.js importmap(0.160.0 고정)
app.js       3D 상품 모델·썸네일 렌더, 스크롤/키네틱 효과, 상세·장바구니, Gemini 호출
i18n.js      한국어/영어 문구 + 상품 카탈로그 + 데모용 AI 결과
styles.css   스타일 (반응형)
```

## 시리즈: Google AI Studio 앱 17선

11번째 앱입니다. 전체 목록과 해설은 블로그 시리즈에서 확인하세요. 다음 편은 **포르테피아노 콘서트홀 음향**입니다.

## 라이선스

MIT · KITEFOLD SUPPLY와 모든 상품은 가상이며, 실존 기업·브랜드와 관련이 없습니다.

---

### English

**AI Merch Store** — a WebGL + kinetic-scroll merch store demo for the fictional brand KITEFOLD SUPPLY, built with Three.js and the Gemini API (Google AI Studio). Every product is modeled from primitives and rendered live; an AI Stylist picks looks strictly from the catalog (enum-constrained structured output) and an AI Merch Designer generates product name, print text and palette applied to a 3D mockup. **Demo only — nothing is sold or charged, and no payment details are collected.** Korean by default, English via the top-right toggle (`?lang=en`).
