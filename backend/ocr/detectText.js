import vision from "@google-cloud/vision";
import path from "path";

const keyFilePath = path.resolve(
  process.cwd(),
  "./google-vision-key.json" 
);

// Vision API 클라이언트 생성
const client = new vision.ImageAnnotatorClient({
  keyFilename: keyFilePath,
});

/**
 * 영수증 이미지에서 텍스트를 OCR로 추출
 * @param {string} imagePath
 * @returns {Promise<string>} OCR 결과 텍스트
 */
export async function detectText(imagePath) {
  try {
    const [result] = await client.textDetection(imagePath);
    const detections = result.textAnnotations;

    if (!detections || detections.length === 0) {
      console.log("❌ 텍스트를 감지하지 못했습니다.");
      return "";
    }
    const text = detections[0].description.trim();
    return text;
  } catch (error) {
    console.error("❌ Vision API Error:", error.message || error);
    return "";
  }
}

export default detectText;