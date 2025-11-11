# server.py
import os, sys, traceback
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ValidationError
from typing import List

# --- ensure this file's directory is on sys.path (WSL/작업 디렉터리 이슈 방지)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

# --- import recommender safely and show a clear error if missing
try:
    from recommender import recommend
except Exception as e:
    print("[server] ERROR importing recommender:", e)
    traceback.print_exc()
    # 빈 recommend로라도 띄워서 /health는 보이게 (원인 파악용)
    def recommend(_ingredients: List[str]):
        raise RuntimeError("recommender import failed; check recommender.py and PYTHONPATH")

app = FastAPI(title="Recipe Recommender API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],      # 개발용. 배포 시 도메인 제한 권장
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class RecommendRequest(BaseModel):
    ingredients: List[str]

@app.get("/health")
async def health():
    # recommender import 상태까지 확인
    ok = True
    msg = "ok"
    try:
        _ = recommend  # 이름 해석만
    except Exception as e:
        ok = False
        msg = f"recommender not ready: {e}"
    return {"ok": ok, "msg": msg}

@app.post("/recommend")
async def recommend_endpoint(req: RecommendRequest):
    try:
        data = recommend(req.ingredients)
        return {"count": len(data), "recipes": data}
    except ValidationError as ve:
        return {"ok": False, "error": "validation", "detail": ve.errors()}
    except Exception as e:
        # 서버 콘솔에 스택 출력해 원인 바로 확인
        print("[server] ERROR in /recommend:", e)
        traceback.print_exc()
        return {"ok": False, "error": str(e)}

if __name__ == "__main__":
    import uvicorn
    # 0.0.0.0로 바인딩하면 Windows/브라우저/다른 클라에서도 접근 쉬움
    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=True)
