from contextlib import asynccontextmanager
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from app.engine import OnnxProductionEngine

load_dotenv()

MODELS_DIR = Path(os.getenv("AI_MODELS_DIR", Path(__file__).resolve().parent.parent / "models"))
engine: OnnxProductionEngine | None = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global engine
    engine = OnnxProductionEngine(MODELS_DIR)
    yield
    engine = None


app = FastAPI(
    title="SocialTravelBooking AI Service",
    version="1.0.0",
    description="ONNX INT8 Inference Microservice for Vietnamese ABSA (4A Ensemble) & Auto-Moderation (ViSoBERT 5A).",
    lifespan=lifespan,
)


class AbsaRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    service_type: str = Field(default="hotel")


class ModerationRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    context: str = Field(default="social", description="'social' for posts/comments or 'review' for service reviews")


@app.get("/health")
def health():
    if engine is None:
        raise HTTPException(status_code=503, detail="AI models are not loaded yet.")
    return {
        "status": "ok",
        "architecture": engine.config.get("selected_architecture"),
        "absa_checkpoint_source": engine.config.get("selected_absa_checkpoint_source"),
        "models": list(engine.config.get("onnx_files", {}).values()),
        "thresholds": {
            "t_flag_social": engine.t_flag_social,
            "t_flag_review": engine.t_flag_review,
            "t_hide_toxic": engine.t_hide_toxic,
            "t_hide_hate": engine.t_hide_hate,
        },
    }


@app.post("/predict/absa")
def predict_absa(payload: AbsaRequest):
    if engine is None:
        raise HTTPException(status_code=503, detail="AI models are not loaded yet.")
    return engine.predict_absa(payload.text, payload.service_type)


@app.post("/predict/moderation")
def predict_moderation(payload: ModerationRequest):
    if engine is None:
        raise HTTPException(status_code=503, detail="AI models are not loaded yet.")
    return engine.predict_moderation(payload.text, payload.context)
