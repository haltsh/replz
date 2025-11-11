# ==========================================
# recommender.py  (pure logic, no I/O prints)
# ==========================================
from __future__ import annotations
import re, time, json, os
from typing import Dict, List
import requests
from bs4 import BeautifulSoup

BASE_URL = "https://www.10000recipe.com"
REPLACE_MAP_FILE = os.path.join(os.path.dirname(__file__), "replace_map.json")

# ---------- util ----------
def load_json(path: str, default):
    if os.path.exists(path):
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    return default

# ---------- text normalization (condensed from your latest main.py) ----------
UNIT_TOKENS = [
    "kg","g","mg","l","ml","cc","㎖","ℓ",
    "t","T","ts","tsp","tsps","tbsp","tbsps",
    "큰술","작은술","술","스푼","숟가락","수저","숟갈","컵","종이컵","잔","병",
    "봉","팩","포기","마리","토막","쪽","줌","조각","개","개입","종이","대","포","덩이","줌가득",
    "cm","mm","㎝","inch","인치",
    "기준","정도","정량","적당량","소량","약간","한줌","한움큼","움큼","조금"
]
UNIT_PATTERN = r"\b(?:" + "|".join(map(re.escape, UNIT_TOKENS)) + r")\b"
UNIT_MULTI_PATTERN = r"\b(?:큰\s*술|작은\s*술|종이\s*컵)\b"
COUNT_SHEET_PATTERN = r"\b\d+\s*장\b"

# ===== 불용어/비식재료 (개선) =====
BLACKLIST = {"구매","쇼핑","선택","추가","가능","레시피","방법","베스트","추천"}
NON_FOOD = [
    "도마","나이프","칼","요리","용기","냄비","프라이팬","전자레인지","오븐",
    "숟가락","수저","국자","집게","뒤집개","그릇","볼","스텐볼","스테인레스볼","스테인레스",
    "계량","계량컵","채","채반","체","거름망","젓가락","접시","유리볼","머그","믹서기","블렌더","대접",
    "뚝배기","가위","숟갈",
    "찌개"
]
# 재료 의미가 약한 일반 명사/접미 제거
STOPWORDS = ["용","용도","전용","조금","약간","적당량","기호","양념","재료","한줌","한움큼","움큼","조금씩"]

# 모호어 컨텍스트 해소 힌트
MEAT_HINTS = {
    "소고기": ["소고기","쇠고기","양지","차돌","우둔","국거리소고기","사골","양지머리"],
    "돼지고기": ["돼지고기","돼지","삼겹","목살","앞다리","뒷다리","사태","안심","등심"],
}


def _contains_any(txt: str, keywords: List[str]) -> bool:
    return any(k in txt for k in keywords)


def resolve_ambiguous(token: str, raw_text: str, title: str, user_ings: List[str]) -> str:
    ctx = f"{raw_text} {title}"
    if _contains_any(ctx, MEAT_HINTS["소고기"]):
        return "소고기"
    if _contains_any(ctx, MEAT_HINTS["돼지고기"]):
        return "돼지고기"
    if any("소고기" in u for u in user_ings):
        return "소고기"
    if any("돼지고기" in u for u in user_ings):
        return "돼지고기"
    return token


def normalize_ingredient(text: str, replace_map: Dict) -> str:
    # 1) 기본 정리
    text = re.sub(r"\([^)]*\)", " ", text)
    for w in BLACKLIST:
        text = text.replace(w, " ")
    text = re.sub(r"[^\w\s가-힣]", " ", text)
    text = re.sub(COUNT_SHEET_PATTERN, " ", text)
    text = re.sub(UNIT_MULTI_PATTERN, " ", text, flags=re.I)
    text = re.sub(rf"{UNIT_PATTERN}", " ", text, flags=re.I)
    text = re.sub(r"[0-9]+", " ", text)

    # 2) 조리상태/접속사 제거
    text = re.sub(r"\b(불린|데친|삶은|익힌|씻은|헹군|데워진|조린|구운|볶은|찐|튀긴|썰은|잘게|채썬|얇게|다듬은|손질한|손질|씻어낸)\b", " ", text)
    text = re.sub(r"\b(?:혹은|또는|및|과|와|이나|또)\b", " ", text)

    # 3) 토큰화 + 단위/접미 추가 필터
    EXTRA_UNIT_TOKENS = {"큰","작은","술","스푼","숟가락","수저","큰술","작은술","종이컵"}
    UNIT_TOKEN_SET = set(UNIT_TOKENS) | EXTRA_UNIT_TOKENS

    tokens = [t for t in re.split(r"\s+", text.strip()) if t]
    if not tokens:
        return ""
    joined = " ".join(tokens)
    if any(n in joined for n in NON_FOOD):
        return ""

    cleaned = []
    for t in tokens:
        # '용/전용' 접미 제거
        t = re.sub(r"([가-힣]+)(용|전용)$", r"\1", t)
        if t in UNIT_TOKEN_SET:
            continue
        cleaned.append(t)

    # 4) '다진 + N' 결합
    fused = []
    i = 0
    while i < len(cleaned):
        if cleaned[i] == "다진" and i + 1 < len(cleaned):
            fused.append("다진" + cleaned[i+1])
            i += 2
        else:
            fused.append(cleaned[i])
            i += 1

    # 5) replace_map 적용 (모호어는 보존)
    mapped = []
    for t in fused:
        key = t.replace(" ", "")
        val = replace_map.get(key)
        if isinstance(val, list):
            mapped.append(key)
        elif isinstance(val, str):
            mapped.append(val)
        else:
            mapped.append(key)

    # 6) 최종 필터
    mapped = [t for t in mapped if len(t) > 1 and t not in STOPWORDS]
    if not mapped:
        return ""
    head = min(dict.fromkeys(mapped), key=len)
    if any(n in head for n in NON_FOOD):
        return ""
    return head


def is_valid_ingredient(item: str) -> bool:
    if len(item) <= 1: return False
    if any(k in item for k in NON_FOOD): return False
    if re.search(r"[0-9]", item): return False
    if re.search(r"(.)\1{2,}", item): return False
    return True

# ---------- scraping ----------

def search_recipes(ingredients: List[str], limit: int = 5):
    query = "+".join(ingredients)
    url = f"{BASE_URL}/recipe/list.html?q={query}"
    res = requests.get(url, headers={"User-Agent": "Mozilla/5.0"})
    soup = BeautifulSoup(res.text, "html.parser")

    recipes = []
    for card in soup.select(".common_sp_list_li")[:limit*2]:
        title_tag = card.select_one(".common_sp_caption_tit")
        link_tag = card.select_one(".common_sp_link")
        review_tag = card.select_one(".common_sp_caption_rv_ea")
        if not title_tag or not link_tag:
            continue
        title = title_tag.get_text(strip=True)
        reviews = 0
        if review_tag:
            m = re.search(r"\d+", review_tag.get_text().replace(",", ""))
            reviews = int(m.group(0)) if m else 0
        recipes.append({"title": title, "url": BASE_URL + link_tag["href"], "reviews": reviews})
    recipes.sort(key=lambda x: x["reviews"], reverse=True)
    return recipes[:limit]


def extract_ingredients(soup: BeautifulSoup, replace_map: Dict, recipe_title: str, user_ings: List[str]) -> List[str]:
    items: List[str] = []
    for li in soup.select(".ready_ingre3 ul li"):
        raw = li.get_text(" ", strip=True)
        norm = normalize_ingredient(raw, replace_map)
        if not norm or not is_valid_ingredient(norm):
            continue
        if norm in replace_map and isinstance(replace_map[norm], list):
            norm = resolve_ambiguous(norm, raw, recipe_title, user_ings)
        items.append(norm)
    return list(dict.fromkeys(items))


def get_recipe_detail(recipe: Dict, user_ings: List[str], replace_map: Dict) -> Dict:
    res = requests.get(recipe["url"], headers={"User-Agent": "Mozilla/5.0"})
    soup = BeautifulSoup(res.text, "html.parser")

    ingredients = extract_ingredients(soup, replace_map, recipe_title=recipe["title"], user_ings=user_ings)

    # match
    have, need = [], []
    for r in ingredients:
        score = 0.0
        for u in user_ings:
            if r == u: score = 1.0; break
            elif (len(r) <= len(u) + 2) and (r in u or u in r): score = 0.9; break
            else:
                score = max(score, _similar(r, u))
        (have if score >= 0.6 else need).append(r)

    img_tag = soup.select_one("#main_thumbs")
    image = img_tag["src"] if img_tag else None

    return {
        "title": recipe["title"],
        "url": recipe["url"],
        "reviews": recipe["reviews"],
        "image": image,
        "ingredients": ingredients,
        "have": have,
        "need": need,
    }


def _similar(a: str, b: str) -> float:
    # Sørensen–Dice on bigrams
    if a == b: return 1.0
    def grams(s: str):
        t = s.strip();
        return set(t[i:i+2] for i in range(max(0, len(t)-1)))
    A, B = grams(a), grams(b)
    if not A and not B: return 1.0
    inter = sum(1 for g in A if g in B)
    return (2*inter) / (len(A) + len(B) or 1)


# ---------- public entry ----------

def recommend(ingredients: List[str]) -> List[Dict]:
    """Return JSON-ready list of recipe objects for given user ingredients."""
    replace_map = load_json(REPLACE_MAP_FILE, {})
    user_ings = [normalize_ingredient(x.strip(), replace_map) for x in ingredients if x and x.strip()]
    recipes = search_recipes(user_ings, limit=5)
    results = []
    for r in recipes:
        time.sleep(0.65)
        results.append(get_recipe_detail(r, user_ings, replace_map))
    return results
