import refineIngredients from "./refineIngredients.js";
import detectText from "./detectText.js";

/**
 * 🧾 영수증 이미지에서 식재료 리스트 추출
 * @param {string} imagePath - 이미지 파일 경로
 * @returns {Promise<string[]>} 식재료 이름 리스트
 */
export async function processReceipt(imagePath) {
  try {
    // 1️⃣ OCR로 텍스트 추출
    const ocrText = await detectText(imagePath);
    if (!ocrText) {
      console.warn("⚠️ OCR 결과 없음");
      return [];
    }

    // 2️⃣ GPT로 식재료 정제
    const ingredients = await refineIngredients(ocrText);

    // 3️⃣ 리스트 형태로 반환
    return Array.isArray(ingredients) ? ingredients : [ingredients];
  } catch (error) {
    console.error("❌ 처리 중 오류 발생:", error);
    return [];
  }
}
