// routes/recipe.js
import express from 'express';
import { db } from '../db.js';

const router = express.Router();

// 레시피 목록 조회
router.get('/recipes', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT * FROM recipes 
      ORDER BY created_at DESC
    `);
    res.json(rows);
  } catch (error) {
    console.error('레시피 조회 실패:', error);
    res.status(500).json({ error: '레시피 조회 실패' });
  }
});

// 🆕 추천 레시피 - 먼저 위치 (구체적인 경로)
router.get('/recipes/recommend/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    
    // 사용자의 재고 조회
    const [inventory] = await db.query(`
      SELECT DISTINCT i.item_name
      FROM inventories inv
      JOIN items i ON inv.item_id = i.item_id
      WHERE inv.user_id = ? AND inv.quantity > 0
    `, [userId]);
    
    if (inventory.length === 0) {
      return res.json([]);
    }
    
    const userIngredients = inventory.map(row => row.item_name);
    
    // 레시피와 재료 조회
    const [recipes] = await db.query(`
      SELECT 
        r.recipe_id,
        r.menu,
        r.description,
        r.image_url,
        GROUP_CONCAT(
          COALESCE(i.item_name, ri.ingredient_name) 
          SEPARATOR ','
        ) as ingredients
      FROM recipes r
      LEFT JOIN recipe_items ri ON r.recipe_id = ri.recipe_id
      LEFT JOIN items i ON ri.item_id = i.item_id
      GROUP BY r.recipe_id
    `);
    
    // 재료 매칭
    const recommendedRecipes = recipes.map(recipe => {
      const recipeIngredients = recipe.ingredients 
        ? recipe.ingredients.split(',').filter(x => x)
        : [];
      
      const have = recipeIngredients.filter(ing => 
        userIngredients.some(ui => 
          ui.includes(ing) || ing.includes(ui)
        )
      );
      
      const need = recipeIngredients.filter(ing => 
        !userIngredients.some(ui => 
          ui.includes(ing) || ing.includes(ui)
        )
      );
      
      return {
        recipe_id: recipe.recipe_id,
        menu: recipe.menu,
        image_url: recipe.image_url,
        usedIngredients: have,
        missingIngredients: need,
        matchScore: have.length / (recipeIngredients.length || 1)
      };
    });
    
    // 매칭률 높은 순으로 정렬
    recommendedRecipes.sort((a, b) => b.matchScore - a.matchScore);
    
    res.json(recommendedRecipes);
  } catch (error) {
    console.error('추천 레시피 조회 실패:', error);
    res.status(500).json({ error: '추천 레시피 조회 실패' });
  }
});

// 레시피 상세 조회 (재료 포함) - 나중 위치 (일반적인 경로)
router.get('/recipes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // 레시피 정보
    const [recipes] = await db.query(
      'SELECT * FROM recipes WHERE recipe_id = ?',
      [id]
    );
    
    if (recipes.length === 0) {
      return res.status(404).json({ error: '레시피를 찾을 수 없습니다' });
    }
    
    // 레시피 재료
    const [ingredients] = await db.query(`
      SELECT ri.*, i.item_name, i.category
      FROM recipe_items ri
      LEFT JOIN items i ON ri.item_id = i.item_id
      WHERE ri.recipe_id = ?
    `, [id]);
    
    res.json({
      ...recipes[0],
      ingredients
    });
  } catch (error) {
    console.error('레시피 상세 조회 실패:', error);
    res.status(500).json({ error: '레시피 상세 조회 실패' });
  }
});

// 레시피 추가
router.post('/recipes', async (req, res) => {
  try {
    const { menu, description, image_url } = req.body;
    
    const [result] = await db.query(
      'INSERT INTO recipes (menu, description, image_url) VALUES (?, ?, ?)',
      [menu, description, image_url]
    );
    
    res.json({ 
      recipe_id: result.insertId,
      message: '레시피가 추가되었습니다' 
    });
  } catch (error) {
    console.error('레시피 추가 실패:', error);
    res.status(500).json({ error: '레시피 추가 실패' });
  }
});

// 레시피 재료 추가
router.post('/recipe-items', async (req, res) => {
  try {
    const { recipe_id, item_id, ingredient_name, quantity } = req.body;
    
    const [result] = await db.query(
      'INSERT INTO recipe_items (recipe_id, item_id, ingredient_name, quantity) VALUES (?, ?, ?, ?)',
      [recipe_id, item_id || null, ingredient_name, quantity || 1]
    );
    
    res.json({ 
      recipe_item_id: result.insertId,
      message: '레시피 재료가 추가되었습니다' 
    });
  } catch (error) {
    console.error('레시피 재료 추가 실패:', error);
    res.status(500).json({ error: '레시피 재료 추가 실패' });
  }
});

// 레시피 삭제
router.delete('/recipes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    await db.query('DELETE FROM recipes WHERE recipe_id = ?', [id]);
    
    res.json({ message: '레시피가 삭제되었습니다' });
  } catch (error) {
    console.error('레시피 삭제 실패:', error);
    res.status(500).json({ error: '레시피 삭제 실패' });
  }
});

export default router;