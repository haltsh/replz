const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

// 영수증 이미지 업로드 + OCR 처리
export async function uploadReceiptImage(file: File, userId: number = 1) {
  const formData = new FormData();
  formData.append("receipt", file);
  formData.append("user_id", String(userId));

  const res = await fetch(`${API_BASE}/receipts/upload`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "업로드 실패");
  }

  return res.json(); // { receipt_id, image_url, extracted_items }
}

// OCR 추출 결과 조회
export async function getOcrItems(receiptId: number) {
  const res = await fetch(`${API_BASE}/receipts/${receiptId}/items`);
  if (!res.ok) throw new Error("OCR 결과 조회 실패");
  return res.json(); // { items: [{ item_name, quantity }, ...] }
}

// items 테이블에 일괄 저장
export async function upsertItemsBatch(payload: {
  items: Array<{
    item_name: string;
    category: string;
    basic_expiration_days: number | null;
  }>;
}) {
  const res = await fetch(`${API_BASE}/receipts/items/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "DB 저장 실패");
  }

  return res.json();
}

// inventories에 재고 추가
export async function addToInventory(payload: {
  user_id: number;
  items: Array<{
    item_name: string;
    quantity: number;
    expiration_date: string | null;
  }>;
}) {
  const res = await fetch(`${API_BASE}/receipts/add-to-inventory`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "재고 추가 실패");
  }

  return res.json();
}

// 재고 목록 조회
export async function getInventory(userId: number = 1) {
  const res = await fetch(`${API_BASE}/inventories?user_id=${userId}`);
  if (!res.ok) throw new Error("재고 조회 실패");
  return res.json();
}

// 품목 목록 조회
export async function getItems() {
  const res = await fetch(`${API_BASE}/items`);
  if (!res.ok) throw new Error("품목 조회 실패");
  return res.json();
}

// ✅ Inventory.vue에서 사용하는 함수들
export async function listInventory(userId: number = 1) {
  const res = await fetch(`${API_BASE}/inventories?user_id=${userId}`);
  if (!res.ok) throw new Error("재고 목록 조회 실패");
  return res.json();
}

export async function deleteInventory(inventoryId: number, userId: number = 1) {
  const res = await fetch(`${API_BASE}/inventories/${inventoryId}?user_id=${userId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("재고 삭제 실패");
  return res.json();
}

// ✅ Recipes.vue에서 사용 (기존 DB 기반 추천)
export async function recommendedRecipes(userId: number = 1) {
  const res = await fetch(`${API_BASE}/recipes/recommended?user_id=${userId}`);
  if (!res.ok) throw new Error("추천 레시피 조회 실패");
  return res.json();
}

// ========================================
// 🆕 레시피 크롤링 관련 함수들
// ========================================

// FastAPI 크롤러 서버로 레시피 검색 요청
export async function searchRecipesFromCrawler(ingredients: string[]) {
  const FASTAPI_URL = 'http://127.0.0.1:8000';
  
  const res = await fetch(`${FASTAPI_URL}/recommend`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ingredients })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `크롤링 서버 오류: ${res.status}`);
  }

  return res.json(); // { count, recipes: [...] }
}

// FastAPI 서버 상태 확인
export async function checkCrawlerHealth() {
  const FASTAPI_URL = 'http://127.0.0.1:8000';
  
  try {
    const res = await fetch(`${FASTAPI_URL}/health`);
    if (!res.ok) throw new Error('서버 응답 없음');
    return await res.json(); // { ok, msg }
  } catch (error) {
    throw new Error('크롤링 서버에 연결할 수 없습니다. 서버가 실행 중인지 확인해주세요.');
  }
}

// 레시피 목록 조회 (DB에 저장된 것)
export async function getRecipes() {
  const res = await fetch(`${API_BASE}/recipes`);
  if (!res.ok) throw new Error('레시피 조회 실패');
  return res.json();
}

// 레시피 상세 조회 (재료 포함)
export async function getRecipeDetail(recipeId: number) {
  const res = await fetch(`${API_BASE}/recipes/${recipeId}`);
  if (!res.ok) throw new Error('레시피 상세 조회 실패');
  return res.json();
}

// 레시피 추가 (크롤링한 레시피를 DB에 저장)
export async function createRecipe(data: {
  menu: string;
  description?: string;
  image_url?: string;
}) {
  const res = await fetch(`${API_BASE}/recipes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || '레시피 추가 실패');
  }
  
  return res.json(); // { recipe_id, message }
}

// 레시피 재료 추가
export async function addRecipeItem(data: {
  recipe_id: number;
  item_id?: number;
  ingredient_name: string;
  quantity?: number;
}) {
  const res = await fetch(`${API_BASE}/recipe-items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || '레시피 재료 추가 실패');
  }
  
  return res.json();
}

// 레시피 삭제
export async function deleteRecipe(recipeId: number) {
  const res = await fetch(`${API_BASE}/recipes/${recipeId}`, {
    method: 'DELETE'
  });
  
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || '레시피 삭제 실패');
  }
  
  return res.json();
}

// 사용자 재고 기반 추천 레시피 (DB에서 조회)
export async function getRecommendedRecipesFromDB(userId: number = 1) {
  const res = await fetch(`${API_BASE}/recipes/recommend/${userId}`);
  if (!res.ok) throw new Error('추천 레시피 조회 실패');
  return res.json();
}

// ========================================
// ✅ Settings.vue에서 사용 (헬스 프로필)
// ========================================

export async function saveHealthProfile(payload: {
  user_id: number;
  height_cm: number | null;
  weight_kg: number | null;
  age_years: number | null;
  sex: string | null;
  calorie_goal_kcal_per_day: number | null;
}) {
  const res = await fetch(`${API_BASE}/health-profile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("헬스 프로필 저장 실패");
  return res.json();
}

export async function getHealthProfile(userId: number = 1) {
  const res = await fetch(`${API_BASE}/health-profile?user_id=${userId}`);
  if (!res.ok) throw new Error("헬스 프로필 조회 실패");
  return res.json();
}