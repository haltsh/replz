<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { listInventory, deleteInventory } from '@/api'

type Row = {
  inventory_id: number; item_id: number; item_name: string;
  quantity: number; expiration_date?: string|null; purchased_date?: string|null;
  dday?: number|null; created_at?: string; updated_at?: string;
}

type Item = {
  item_id: number;
  item_name: string;
  category?: string;
}

const rows = ref<Row[]>([])
const items = ref<Item[]>([])  // ← 품목 목록
const q = ref('')

// 추가 폼 데이터
const newInventory = ref({
  item_id: 0,  // ← 0으로 초기화
  quantity: 1,
  expiration_date: ''
})

const isAdding = ref(false)

// 알림 상태
const notification = ref({
  show: false,
  message: '',
  type: 'success' as 'success' | 'error'
})

function showNotification(message: string, type: 'success' | 'error' = 'success') {
  notification.value = { show: true, message, type }
  setTimeout(() => {
    notification.value.show = false
  }, 3000)
}

// 품목 목록 가져오기
async function loadItems() {
  try {
    const response = await fetch('http://localhost:3000/api/items')
    const data = await response.json()
    items.value = data
    if (data.length > 0) {
      newInventory.value.item_id = data[0].item_id  // 첫 번째 품목 선택
    }
  } catch (error) {
    console.error('품목 목록 로드 실패:', error)
  }
}

async function load() {
  const data = await listInventory()
  rows.value = data
}

onMounted(() => {
  load()
  loadItems()  // ← 품목 목록도 로드
})

async function removeItem(id: number) {
  if (!confirm('정말 삭제하시겠습니까?')) return
  
  try {
    await deleteInventory(id)
    rows.value = rows.value.filter(r => r.inventory_id !== id)
    showNotification('삭제되었습니다!', 'success')
  } catch (error) {
    console.error('삭제 실패:', error)
    showNotification('삭제에 실패했습니다.', 'error')
  }
}

// 재고 추가 함수
async function addInventory() {
  if (!newInventory.value.item_id) {
    showNotification('품목을 선택해주세요.', 'error')
    return
  }
  
  if (!newInventory.value.expiration_date) {
    showNotification('유통기한을 입력해주세요.', 'error')
    return
  }
  
  isAdding.value = true
  
  try {
    const response = await fetch('http://localhost:3000/api/inventories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: 1,
        item_id: newInventory.value.item_id,
        quantity: newInventory.value.quantity,
        expiration_date: newInventory.value.expiration_date
      })
    })
    
    if (!response.ok) throw new Error('추가 실패')
    
    // 목록 새로고침
    await load()
    
    // 폼 초기화
    newInventory.value = {
      item_id: items.value[0]?.item_id || 0,
      quantity: 1,
      expiration_date: ''
    }
    
    showNotification('재고가 추가되었습니다!', 'success')
  } catch (error) {
    console.error('추가 실패:', error)
    showNotification('추가에 실패했습니다.', 'error')
  } finally {
    isAdding.value = false
  }
}

const filtered = computed(() => {
  const w = q.value.trim().toLowerCase()
  return rows.value
    .filter(r => !w || r.item_name.toLowerCase().includes(w))
    .sort((a,b) => {
      const ad = a.dday ?? 9e9, bd = b.dday ?? 9e9
      return ad - bd || a.item_name.localeCompare(b.item_name)
    })
})

function formatDday(dday: number | null | undefined) {
  if (dday == null) return '-'
  if (dday < 0) return `D+${Math.abs(dday)}`
  if (dday === 0) return 'D-Day'
  return `D-${dday}`
}

function getDdayStyle(dday: number | null | undefined) {
  if (dday == null) return {}
  if (dday <= 0) return { color: '#dc2626', fontWeight: 'bold' }
  if (dday <= 3) return { color: '#ea580c', fontWeight: 'bold' }
  if (dday <= 7) return { color: '#ca8a04' }
  return {}
}
</script>

<template>
  <div class="card">
    <!-- 토스트 알림 -->
    <div 
      v-if="notification.show" 
      :style="{
        position: 'fixed',
        top: '20px',
        right: '20px',
        padding: '15px 20px',
        borderRadius: '8px',
        background: notification.type === 'success' ? '#10b981' : '#ef4444',
        color: 'white',
        fontWeight: 'bold',
        boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
        zIndex: 1000,
        animation: 'slideIn 0.3s ease'
      }"
    >
      {{ notification.message }}
    </div>

    <h2>재고 / 유통기한</h2>
    
    <!-- 재고 추가 폼 -->
    <div style="margin: 20px 0; padding: 15px; background: #f3f4f6; border-radius: 8px;">
      <h3 style="margin-bottom: 10px; font-size: 16px;">재고 추가</h3>
      <div style="display: flex; gap: 10px; flex-wrap: wrap; align-items: end;">
        <div>
          <label style="display: block; margin-bottom: 5px; font-size: 14px;">품목</label>
          <select 
            v-model.number="newInventory.item_id" 
            class="input"
            style="width: 150px;"
          >
            <option value="0" disabled>품목 선택</option>
            <option 
              v-for="item in items" 
              :key="item.item_id" 
              :value="item.item_id"
            >
              {{ item.item_name }}
            </option>
          </select>
        </div>
        <div>
          <label style="display: block; margin-bottom: 5px; font-size: 14px;">수량</label>
          <input 
            type="number" 
            v-model.number="newInventory.quantity" 
            class="input"
            style="width: 100px;"
            min="1"
          />
        </div>
        <div>
          <label style="display: block; margin-bottom: 5px; font-size: 14px;">유통기한</label>
          <input 
            type="date" 
            v-model="newInventory.expiration_date" 
            class="input"
            style="width: 180px;"
          />
        </div>
        <button 
          class="btn" 
          @click="addInventory" 
          :disabled="isAdding"
        >
          {{ isAdding ? '추가 중...' : '추가' }}
        </button>
      </div>
    </div>

    <!-- 검색 -->
    <div class="row" style="margin:10px 0">
      <input class="input" placeholder="검색..." v-model="q" style="max-width:320px">
      <span class="badge">총 {{ filtered.length }}개 품목</span>
    </div>

    <!-- 재고 목록 -->
    <table class="table">
      <thead>
        <tr>
          <th>품목</th>
          <th>수량</th>
          <th>유통기한</th>
          <th>D-Day</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in filtered" :key="r.inventory_id">
          <td>{{ r.item_name }}</td>
          <td>{{ r.quantity }}</td>
          <td>{{ r.expiration_date || '-' }}</td>
          <td :style="getDdayStyle(r.dday)">
            {{ formatDday(r.dday) }}
          </td>
          <td>
            <button class="btn secondary" @click="removeItem(r.inventory_id)">
              삭제
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
@keyframes slideIn {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}
</style>