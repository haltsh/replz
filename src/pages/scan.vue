<script setup lang="ts">
import { ref } from 'vue'
import { 
  uploadReceiptImage, 
  getOcrItems, 
  upsertItemsBatch,
  addToInventory 
} from '@/api'

type ItemRow = {
  item_name: string
  category: string
  quantity: number
  expiration_date: string | null
  basic_expiration_days: number | null
}

const file = ref<File | null>(null)
const receiptId = ref<number | null>(null)
const imageUrl = ref<string | null>(null)
const items = ref<ItemRow[]>([])
const uploading = ref(false)
const saving = ref(false)
const notice = ref('영수증을 업로드하면 자동으로 식재료를 인식합니다.')

// 파일 선택 핸들러
function onFileChange(e: Event) {
  const target = e.target as HTMLInputElement
  file.value = target.files?.[0] || null
}

// 1️⃣ 이미지 업로드 + OCR 처리
async function uploadAndExtract() {
  if (!file.value) {
    alert('파일을 선택해주세요.')
    return
  }

  uploading.value = true
  notice.value = '이미지 업로드 중...'

  try {
    const res = await uploadReceiptImage(file.value, 1) // user_id = 1
    receiptId.value = res.receipt_id
    imageUrl.value = res.image_url

    notice.value = 'OCR 처리 중...'

    // OCR 결과 가져오기
    const ocrData = await getOcrItems(res.receipt_id)

    items.value = (ocrData.items || []).map((x: any) => ({
      item_name: String(x.item_name || '').trim(),
      category: '기타', // 기본값
      quantity: x.quantity || 1,
      expiration_date: null,
      basic_expiration_days: 7, // 기본 7일
    }))

    notice.value = `✅ ${items.value.length}개 식재료 인식 완료! 정보를 수정하고 저장하세요.`
  } catch (error: any) {
    notice.value = `❌ ${error.message || '처리 실패'}`
  } finally {
    uploading.value = false
  }
}

// 2️⃣ items 테이블에 저장
async function saveItemsToMaster() {
  if (!items.value.length) {
    alert('저장할 항목이 없습니다.')
    return
  }

  saving.value = true
  try {
    const payload = items.value.map(({ item_name, category, basic_expiration_days }) => ({
      item_name,
      category,
      basic_expiration_days: basic_expiration_days ?? null,
    }))

    await upsertItemsBatch({ items: payload })
    notice.value = '✅ items 테이블에 저장 완료!'
  } catch (error: any) {
    notice.value = `❌ ${error.message || 'DB 저장 실패'}`
  } finally {
    saving.value = false
  }
}

// 3️⃣ inventories 테이블에 재고 추가
async function saveToInventory() {
  if (!items.value.length) {
    alert('저장할 항목이 없습니다.')
    return
  }

  saving.value = true
  try {
    const payload = {
      user_id: 1,
      items: items.value.map(({ item_name, quantity, expiration_date, basic_expiration_days }) => {
        // expiration_date 계산
        let finalDate = expiration_date
        if (!finalDate && basic_expiration_days) {
          const future = new Date()
          future.setDate(future.getDate() + basic_expiration_days)
          finalDate = future.toISOString().slice(0, 10)
        }

        return {
          item_name,
          quantity,
          expiration_date: finalDate,
        }
      }),
    }

    await addToInventory(payload)
    notice.value = '✅ 냉장고에 재고 추가 완료!'
    items.value = [] // 초기화
  } catch (error: any) {
    notice.value = `❌ ${error.message || '재고 추가 실패'}`
  } finally {
    saving.value = false
  }
}

// 항목 삭제
function removeItem(index: number) {
  items.value.splice(index, 1)
}
</script>

<template>
  <div class="scan-container">
    <!-- 상단 알림 -->
    <div class="notice-banner" :class="{ error: notice.includes('❌') }">
      {{ notice }}
    </div>

    <!-- 1. 이미지 업로드 -->
    <div class="card">
      <h2>📸 영수증 스캔</h2>
      <div class="upload-section">
        <input 
          type="file" 
          accept="image/*,application/pdf" 
          @change="onFileChange"
          :disabled="uploading"
        />
        <button 
          class="btn-primary" 
          :disabled="!file || uploading" 
          @click="uploadAndExtract"
        >
          {{ uploading ? '처리 중...' : '업로드 & 인식' }}
        </button>
      </div>

      <div v-if="imageUrl" class="preview">
        <img :src="`http://localhost:3000${imageUrl}`" alt="영수증" />
      </div>
    </div>

    <!-- 2. 인식 결과 편집 -->
    <div v-if="items.length" class="card">
      <h2>🛒 인식된 식재료 ({{ items.length }}개)</h2>
      <p class="hint">정보를 확인하고 수정한 후 저장하세요.</p>

      <div class="table-wrapper">
        <table class="item-table">
          <thead>
            <tr>
              <th class="col-name">식재료명</th>
              <th class="col-category">카테고리</th>
              <th class="col-quantity">수량</th>
              <th class="col-days">유통기한 (일)</th>
              <th class="col-date">실제 유통기한</th>
              <th class="col-delete">삭제</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, i) in items" :key="i">
              <td class="col-name">
                <input type="text" v-model.trim="item.item_name" />
              </td>
              <td class="col-category">
                <select v-model="item.category">
                  <option>채소</option>
                  <option>과일</option>
                  <option>육류</option>
                  <option>유제품</option>
                  <option>해산물</option>
                  <option>가공식품</option>
                  <option>기타</option>
                </select>
              </td>
              <td class="col-quantity">
                <input type="number" min="1" v-model.number="item.quantity" />
              </td>
              <td class="col-days">
                <input 
                  type="number" 
                  min="0" 
                  v-model.number="item.basic_expiration_days"
                  placeholder="7"
                />
              </td>
              <td class="col-date">
                <input type="date" v-model="item.expiration_date" />
              </td>
              <td class="col-delete">
                <button class="btn-delete" @click="removeItem(i)">🗑️</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="button-group">
        <button class="btn-secondary" :disabled="saving" @click="saveItemsToMaster">
          items 테이블에 저장
        </button>
        <button class="btn-primary" :disabled="saving" @click="saveToInventory">
          냉장고에 추가
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.scan-container {
  max-width: 1600px;
  margin: 0 auto;
  padding: 20px;
}

.notice-banner {
  background: #e3f2fd;
  padding: 16px;
  border-radius: 8px;
  margin-bottom: 20px;
  font-weight: 500;
  text-align: center;
}

.notice-banner.error {
  background: #ffebee;
  color: #c62828;
}

.card {
  background: white;
  border-radius: 12px;
  padding: 24px;
  margin-bottom: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

h2 {
  margin: 0 0 16px 0;
  font-size: 20px;
}

.upload-section {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 16px;
}

.preview {
  margin-top: 16px;
}

.preview img {
  max-width: 400px;
  border-radius: 8px;
  border: 1px solid #e0e0e0;
}

.hint {
  color: #666;
  font-size: 14px;
  margin-bottom: 12px;
}

.table-wrapper {
  overflow-x: auto;
}

.item-table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 16px;
  table-layout: fixed;
}

.item-table th,
.item-table td {
  padding: 12px 8px;
  border: 1px solid #e0e0e0;
  text-align: left;
}

.item-table th {
  background: #f5f5f5;
  font-weight: 600;
  font-size: 14px;
}

/* 컬럼별 너비 지정 */
.col-name {
  width: 25%;
  min-width: 180px;
}

.col-category {
  width: 25%;
  min-width: 120px;
}

.col-quantity {
  width: 15%;
  min-width: 80px;
}

.col-days {
  width: 15%;
  min-width: 120px;
}

.col-date {
  width: 30%;
  min-width: 150px;
}

.col-delete {
  width: 15%;
  min-width: 80px;
  text-align: center;
}

.item-table input,
.item-table select {
  width: 100%;
  padding: 8px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 14px;
  box-sizing: border-box;
}

.item-table select {
  cursor: pointer;
}

.item-table input[type="number"] {
  text-align: center;
}

.button-group {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
}

.btn-primary,
.btn-secondary,
.btn-delete {
  padding: 10px 20px;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-primary {
  background: #1976d2;
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background: #1565c0;
}

.btn-secondary {
  background: #757575;
  color: white;
}

.btn-secondary:hover:not(:disabled) {
  background: #616161;
}

.btn-delete {
  background: #ef5350;
  color: white;
  padding: 6px 12px;
}

.btn-delete:hover {
  background: #e53935;
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 반응형 */
@media (max-width: 800px) {
  .item-table {
    font-size: 13px;
  }
  
  .col-name {
    min-width: 150px;
  }
  
  .col-category {
    min-width: 400px;
  }
}

</style>