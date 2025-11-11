<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { 
  listInventory, 
  searchRecipesFromCrawler,
  checkCrawlerHealth,
  createRecipe,
  addRecipeItem
} from '@/api'

type InventoryItem = {
  inventory_id: number
  item_id: number
  item_name: string
  quantity: number
  expiration_date?: string | null
  dday?: number | null
}

type Recipe = {
  title: string
  url: string
  reviews: number
  image: string | null
  ingredients: string[]
  have: string[]
  need: string[]
}

// 재고 목록
const inventory = ref<InventoryItem[]>([])
const selectedIngredients = ref<Set<string>>(new Set())

// 레시피 관련
const recipes = ref<Recipe[]>([])
const loading = ref(false)
const searched = ref(false)
const error = ref('')

// 검색 필터
const searchQuery = ref('')

// FastAPI 서버 URL
const FASTAPI_URL = 'http://127.0.0.1:8000'

// 재고 불러오기
onMounted(async () => {
  try {
    inventory.value = await listInventory()
  } catch (e) {
    console.error('재고 로드 실패:', e)
    error.value = '재고를 불러오는데 실패했습니다.'
  }
})

// 재료 선택/해제
function toggleIngredient(itemName: string) {
  if (selectedIngredients.value.has(itemName)) {
    selectedIngredients.value.delete(itemName)
  } else {
    selectedIngredients.value.add(itemName)
  }
}

// 전체 선택/해제
function toggleAll() {
  if (selectedIngredients.value.size === inventory.value.length) {
    selectedIngredients.value.clear()
  } else {
    inventory.value.forEach(item => {
      selectedIngredients.value.add(item.item_name)
    })
  }
}

// 레시피 검색 (크롤링)
async function searchRecipes() {
  if (selectedIngredients.value.size === 0) {
    error.value = '최소 1개 이상의 재료를 선택해주세요.'
    return
  }

  loading.value = true
  error.value = ''
  searched.value = false
  recipes.value = []

  try {
    const response = await fetch(`${FASTAPI_URL}/recommend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ingredients: Array.from(selectedIngredients.value)
      })
    })

    if (!response.ok) {
      throw new Error(`서버 오류: ${response.status}`)
    }

    const data = await response.json()
    
    if (data.error) {
      throw new Error(data.error)
    }

    recipes.value = data.recipes || []
    searched.value = true

    // 검색 후 DB에 레시피 저장 (선택사항)
    if (recipes.value.length > 0) {
      await saveRecipesToDB(recipes.value)
    }

  } catch (e: any) {
    console.error('레시피 검색 실패:', e)
    error.value = e.message || '레시피 검색에 실패했습니다. FastAPI 서버가 실행 중인지 확인해주세요.'
  } finally {
    loading.value = false
  }
}

// 레시피를 DB에 저장 (선택사항)
async function saveRecipesToDB(recipeList: Recipe[]) {
  try {
    for (const recipe of recipeList) {
      // recipes 테이블에 저장
      const recipeResponse = await fetch('http://localhost:3000/api/recipes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          menu: recipe.title,
          description: recipe.url,
          image_url: recipe.image
        })
      })

      if (recipeResponse.ok) {
        const { recipe_id } = await recipeResponse.json()
        
        // recipe_items 테이블에 재료 저장
        for (const ingredient of recipe.ingredients) {
          await fetch('http://localhost:3000/api/recipe-items', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              recipe_id,
              ingredient_name: ingredient
            })
          })
        }
      }
    }
  } catch (e) {
    console.error('DB 저장 중 오류:', e)
  }
}

// 필터링된 레시피
const filteredRecipes = computed(() => {
  if (!searchQuery.value.trim()) return recipes.value
  
  const query = searchQuery.value.toLowerCase()
  return recipes.value.filter(r => 
    r.title.toLowerCase().includes(query) ||
    r.have.some(h => h.toLowerCase().includes(query)) ||
    r.need.some(n => n.toLowerCase().includes(query))
  )
})

// D-day 스타일
function getDdayClass(dday: number | null | undefined) {
  if (dday == null) return ''
  if (dday <= 0) return 'expired'
  if (dday <= 3) return 'urgent'
  if (dday <= 7) return 'warning'
  return ''
}
</script>

<template>
  <div class="recipes-container">
    <div class="card">
      <h2>🍳 추천 레시피</h2>
      
      <!-- 에러 메시지 -->
      <div v-if="error" class="error-banner">
        {{ error }}
      </div>

      <!-- 재고 선택 섹션 -->
      <div class="ingredients-section">
        <div class="section-header">
          <h3>📦 내 냉장고 재료 ({{ inventory.length }}개)</h3>
          <button 
            class="btn-secondary" 
            @click="toggleAll"
            v-if="inventory.length > 0"
          >
            {{ selectedIngredients.size === inventory.length ? '전체 해제' : '전체 선택' }}
          </button>
        </div>

        <div v-if="inventory.length === 0" class="empty-state">
          냉장고에 재고가 없습니다. 먼저 재고를 추가해주세요!
        </div>

        <div v-else class="ingredients-grid">
          <div 
            v-for="item in inventory" 
            :key="item.inventory_id"
            class="ingredient-card"
            :class="{ 
              selected: selectedIngredients.has(item.item_name),
              [getDdayClass(item.dday)]: true
            }"
            @click="toggleIngredient(item.item_name)"
          >
            <div class="ingredient-name">{{ item.item_name }}</div>
            <div class="ingredient-info">
              <span class="quantity">{{ item.quantity }}개</span>
              <span v-if="item.dday != null" class="dday">
                {{ item.dday <= 0 ? '기한만료' : `D-${item.dday}` }}
              </span>
            </div>
            <div v-if="selectedIngredients.has(item.item_name)" class="check-icon">✓</div>
          </div>
        </div>

        <div class="selected-count" v-if="selectedIngredients.size > 0">
          선택된 재료: <strong>{{ selectedIngredients.size }}개</strong>
        </div>

        <button 
          class="btn-primary btn-large"
          :disabled="loading || selectedIngredients.size === 0"
          @click="searchRecipes"
        >
          {{ loading ? '레시피 검색 중...' : '레시피 찾기 🔍' }}
        </button>
      </div>
    </div>

    <!-- 로딩 상태 -->
    <div v-if="loading" class="loading-state">
      <div class="spinner"></div>
      <p>만개의레시피에서 검색 중입니다...</p>
      <p class="loading-hint">(최대 30초 정도 소요될 수 있습니다)</p>
    </div>

    <!-- 레시피 결과 -->
    <div v-if="searched && !loading" class="card">
      <div class="section-header">
        <h3>🍽️ 검색 결과 ({{ recipes.length }}개)</h3>
        <input 
          v-if="recipes.length > 0"
          class="input search-input" 
          placeholder="레시피 제목 검색..." 
          v-model="searchQuery"
        />
      </div>

      <div v-if="recipes.length === 0" class="empty-result">
        <p>😢 선택한 재료로 만들 수 있는 레시피를 찾지 못했습니다.</p>
        <p class="hint">다른 재료 조합을 시도해보세요!</p>
      </div>

      <div v-else class="recipes-grid">
        <div v-for="recipe in filteredRecipes" :key="recipe.url" class="recipe-card">
          <!-- 이미지 -->
          <div class="recipe-image">
            <img 
              v-if="recipe.image" 
              :src="recipe.image" 
              :alt="recipe.title"
              @error="(e) => (e.target as HTMLImageElement).src = 'https://via.placeholder.com/300x200?text=No+Image'"
            />
            <div v-else class="no-image">🍳</div>
          </div>

          <!-- 정보 -->
          <div class="recipe-content">
            <h4 class="recipe-title">{{ recipe.title }}</h4>
            
            <div class="recipe-meta">
              <span class="reviews">👍 {{ recipe.reviews.toLocaleString() }}</span>
            </div>

            <!-- 보유 재료 -->
            <div class="ingredient-section">
              <div class="ingredient-label">✅ 보유 재료 ({{ recipe.have.length }})</div>
              <div class="ingredient-tags">
                <span v-for="ing in recipe.have" :key="ing" class="tag tag-have">
                  {{ ing }}
                </span>
              </div>
            </div>

            <!-- 부족 재료 -->
            <div v-if="recipe.need.length > 0" class="ingredient-section">
              <div class="ingredient-label">❌ 부족 재료 ({{ recipe.need.length }})</div>
              <div class="ingredient-tags">
                <span v-for="ing in recipe.need" :key="ing" class="tag tag-need">
                  {{ ing }}
                </span>
              </div>
            </div>

            <!-- 바로 만들기 가능 뱃지 -->
            <div v-if="recipe.need.length === 0" class="badge-container">
              <span class="badge badge-ready">🎉 지금 바로 만들기 가능!</span>
            </div>

            <!-- 링크 -->
            <a 
              :href="recipe.url" 
              target="_blank" 
              rel="noopener noreferrer"
              class="btn-link"
            >
              레시피 보러가기 →
            </a>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.recipes-container {
  max-width: 1600px;
  margin: 0 auto;
  padding: 20px;
}

.card {
  background: white;
  border-radius: 12px;
  padding: 24px;
  margin-bottom: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

h2 {
  margin: 0 0 20px 0;
  font-size: 24px;
}

h3 {
  margin: 0;
  font-size: 18px;
}

.error-banner {
  background: #fee;
  color: #c33;
  padding: 12px 16px;
  border-radius: 8px;
  margin-bottom: 16px;
  font-weight: 500;
}

/* 재료 선택 섹션 */
.ingredients-section {
  margin-top: 20px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.empty-state {
  text-align: center;
  padding: 40px 20px;
  color: #666;
  font-size: 16px;
}

.ingredients-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.ingredient-card {
  position: relative;
  padding: 16px;
  border: 2px solid #e0e0e0;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  background: white;
}

.ingredient-card:hover {
  border-color: #1976d2;
  transform: translateY(-2px);
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
}

.ingredient-card.selected {
  border-color: #1976d2;
  background: #e3f2fd;
}

.ingredient-card.expired {
  border-color: #dc2626;
  background: #fee;
}

.ingredient-card.urgent {
  border-color: #ea580c;
  background: #fff7ed;
}

.ingredient-card.warning {
  border-color: #ca8a04;
  background: #fefce8;
}

.ingredient-name {
  font-weight: 600;
  font-size: 15px;
  margin-bottom: 8px;
}

.ingredient-info {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  color: #666;
}

.check-icon {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 24px;
  height: 24px;
  background: #1976d2;
  color: white;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
}

.selected-count {
  text-align: center;
  margin: 16px 0;
  font-size: 16px;
  color: #555;
}

/* 버튼 */
.btn-primary, .btn-secondary, .btn-link {
  padding: 12px 24px;
  border: none;
  border-radius: 8px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-primary {
  background: #1976d2;
  color: white;
  width: 100%;
}

.btn-primary:hover:not(:disabled) {
  background: #1565c0;
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-large {
  padding: 16px;
  font-size: 17px;
}

.btn-secondary {
  background: #757575;
  color: white;
  padding: 8px 16px;
  font-size: 14px;
}

.btn-secondary:hover {
  background: #616161;
}

/* 로딩 */
.loading-state {
  text-align: center;
  padding: 60px 20px;
}

.spinner {
  width: 50px;
  height: 50px;
  border: 4px solid #f3f3f3;
  border-top: 4px solid #1976d2;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 20px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.loading-hint {
  color: #999;
  font-size: 14px;
  margin-top: 8px;
}

/* 검색 입력 */
.search-input {
  max-width: 300px;
  padding: 8px 12px;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 14px;
}

.empty-result {
  text-align: center;
  padding: 60px 20px;
  color: #666;
}

.empty-result .hint {
  color: #999;
  font-size: 14px;
  margin-top: 8px;
}

/* 레시피 그리드 */
.recipes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: 20px;
  margin-top: 20px;
}

.recipe-card {
  border: 1px solid #e0e0e0;
  border-radius: 12px;
  overflow: hidden;
  transition: all 0.2s;
  background: white;
}

.recipe-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  transform: translateY(-4px);
}

.recipe-image {
  width: 100%;
  height: 200px;
  overflow: hidden;
  background: #f5f5f5;
  display: flex;
  align-items: center;
  justify-content: center;
}

.recipe-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.no-image {
  font-size: 60px;
}

.recipe-content {
  padding: 20px;
}

.recipe-title {
  margin: 0 0 12px 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.4;
}

.recipe-meta {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
  font-size: 14px;
  color: #666;
}

.ingredient-section {
  margin-bottom: 12px;
}

.ingredient-label {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
  color: #555;
}

.ingredient-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag {
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
}

.tag-have {
  background: #d1fae5;
  color: #065f46;
}

.tag-need {
  background: #fee2e2;
  color: #991b1b;
}

.badge-container {
  margin: 12px 0;
}

.badge {
  display: inline-block;
  padding: 6px 12px;
  border-radius: 16px;
  font-size: 13px;
  font-weight: 600;
}

.badge-ready {
  background: #fef3c7;
  color: #92400e;
}

.btn-link {
  display: inline-block;
  margin-top: 12px;
  padding: 10px 20px;
  background: #1976d2;
  color: white;
  text-decoration: none;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 600;
  transition: background 0.2s;
}

.btn-link:hover {
  background: #1565c0;
}

@media (max-width: 768px) {
  .recipes-grid {
    grid-template-columns: 1fr;
  }
  
  .ingredients-grid {
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  }
}
</style>