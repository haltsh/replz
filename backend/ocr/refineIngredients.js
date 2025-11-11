import OpenAI from "openai";
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * @param {string} ocrText - OCR로 추출한 영수증 텍스트
 * @returns {Promise<string[]>} - 식재료 이름만 담긴 리스트 반환
 */
async function refineIngredients(ocrText) {
  const prompt = `
다음 영수증 텍스트에서 식재료 이름과 재려명만 추출하고,
["감자", "양파"] 와 같은 문자열 리스트 형태로만 반환하세요.
식재료란 양파, 감자 등 채소와 과일, 육류 /  장아찌, 김치 등 1차 조리된 음식 / 라면, 밀키트 등의 모든 조리에 사용가능한 식료품입니다.

규칙:
- 비식품(봉투,세제,쿠폰,총액 등)은 모두 제외
- 브랜드명/원산지 괄호 내용 제거
- 수량, 가격, 무게 정보 제거
- 상품명은 상표명, 수식어 등을 제거해 일반화 시킬것
- 리스트 외에 다른 텍스트 출력 ❌

영수증:
${ocrText}
`;

  const res = await client.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0,
    messages: [
      { role: "system", content: "식재료만 정확하게 정제해 반환" },
      { role: "user", content: prompt }
    ]
  });

  return JSON.parse(res.choices[0].message.content);
}

export default refineIngredients;