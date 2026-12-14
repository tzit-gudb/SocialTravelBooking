from contextlib import asynccontextmanager
import logging
import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from app.engine import OnnxProductionEngine
from app.trip_engine import TripPlannerEngine

load_dotenv()
logger = logging.getLogger("stb_ai_service")

MODELS_DIR = Path(os.getenv("AI_MODELS_DIR", Path(__file__).resolve().parent.parent / "models"))
TRIP_MODELS_DIR = Path(os.getenv("TRIP_MODELS_DIR", MODELS_DIR / "trip_planner"))
GEO_CATALOG_PATH = Path(
    os.getenv(
        "GEO_CATALOG_PATH",
        Path(__file__).resolve().parent.parent.parent.parent / "docs" / "ai-trip-planner" / "vietnam_geo_catalog.json",
    )
)

engine: OnnxProductionEngine | None = None
trip_engine: TripPlannerEngine | None = None
trip_load_error: str | None = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global engine, trip_engine, trip_load_error
    engine = OnnxProductionEngine(MODELS_DIR)
    try:
        if (TRIP_MODELS_DIR / "stage1" / "nlu_config.json").exists():
            trip_engine = TripPlannerEngine(TRIP_MODELS_DIR, geo_catalog_path=GEO_CATALOG_PATH)
            trip_load_error = None
        else:
            trip_load_error = f"Trip planner artifacts not found in {TRIP_MODELS_DIR}"
            logger.warning(trip_load_error)
    except Exception as exc:
        trip_engine = None
        trip_load_error = str(exc)
        logger.exception("Failed to load TripPlannerEngine: %s", exc)
    yield
    engine = None
    trip_engine = None


app = FastAPI(
    title="SocialTravelBooking AI Service",
    version="2.0.0",
    description="Self-Hosted ONNX INT8 + CatBoost + TOPTW-B Microservice for ABSA, Auto-Moderation & Vietnam AI Map Trip Planner.",
    lifespan=lifespan,
)


class AbsaRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    service_type: str = Field(default="hotel")


class ModerationRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    context: str = Field(default="social", description="'social' for posts/comments or 'review' for service reviews")


class TripParseRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)


class TripLeg(BaseModel):
    province_slug: str = Field(..., min_length=2, max_length=80)
    hub_slug: str | None = None
    days_count: int = Field(default=2, ge=1, le=7)


class TripOverrides(BaseModel):
    province_slug: str | None = None
    hub_slug: str | None = None
    days_count: int | None = Field(default=None, ge=1, le=14)
    travelers_count: int | None = Field(default=None, ge=1, le=20)
    budget_vnd: int | None = Field(default=None, ge=300_000, le=500_000_000)
    max_pois_per_day: int | None = Field(default=None, ge=2, le=6)
    group_type: str | None = None
    pace: str | None = None
    vibe_tags: list[str] | None = None
    avoid_tags: list[str] | None = None
    budget_flex_pct: float | None = Field(default=0.0, ge=0.0, le=0.25)


class TripGenerateRequest(BaseModel):
    mode: str = Field(default="auto", description="'form' (skip NLU, use structured overrides) | 'prompt' | 'auto'")
    prompt: str | None = Field(default=None, max_length=1000)
    overrides: TripOverrides | None = None
    legs: list[TripLeg] | None = None
    live_stb_services: list[dict[str, Any]] = Field(default_factory=list)


class TripAlternativesRequest(BaseModel):
    province_slug: str = Field(..., min_length=2, max_length=80)
    hub_slug: str | None = None
    poi_category: str = Field(default="attraction")
    time_slot: str = Field(default="morning")
    current_lat: float = Field(..., ge=7.0, le=24.5)
    current_lng: float = Field(..., ge=101.5, le=111.0)
    prev_lat: float | None = Field(default=None, ge=7.0, le=24.5)
    prev_lng: float | None = Field(default=None, ge=101.5, le=111.0)
    next_lat: float | None = Field(default=None, ge=7.0, le=24.5)
    next_lng: float | None = Field(default=None, ge=101.5, le=111.0)
    current_cost_vnd: int = Field(default=0, ge=0)
    exclude_external_ids: list[str] = Field(default_factory=list)
    exclude_names: list[str] = Field(default_factory=list)
    vibe_tags: list[str] = Field(default_factory=list)
    avoid_tags: list[str] = Field(default_factory=list)
    group_type: str = Field(default="friends")
    budget_per_stop_vnd: float = Field(default=250_000.0, ge=50_000.0)
    limit: int = Field(default=5, ge=1, le=10)


@app.get("/health")
def health():
    if engine is None:
        raise HTTPException(status_code=503, detail="AI models are not loaded yet.")
    trip_info: dict[str, Any] = {
        "ready": trip_engine is not None,
        "error": trip_load_error,
    }
    if trip_engine is not None:
        trip_info.update(
            {
                "nlu_model": trip_engine.nlu.onnx_file,
                "nlu_variant": trip_engine.nlu.cfg.get("selected_variant"),
                "ranker_model": trip_engine.ranker.s2_cfg["ranker"]["model_file"],
                "poi_count_loaded": len(trip_engine.ranker.records),
                "candidate_precap": trip_engine.ranker.candidate_precap,
                "ort_intra_threads": trip_engine.nlu.intra_threads,
            }
        )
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
        "trip_planner": trip_info,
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


@app.post("/trip/parse")
def trip_parse(payload: TripParseRequest):
    if trip_engine is None:
        raise HTTPException(status_code=503, detail=trip_load_error or "Trip Planner models are not loaded.")
    return trip_engine.parse(payload.text)


@app.post("/trip/generate")
def trip_generate(payload: TripGenerateRequest):
    if trip_engine is None:
        raise HTTPException(status_code=503, detail=trip_load_error or "Trip Planner models are not loaded.")
    try:
        ov = payload.overrides.model_dump(exclude_none=True) if payload.overrides else None
        legs_raw = [leg.model_dump(exclude_none=True) for leg in payload.legs] if payload.legs else None
        return trip_engine.generate(
            prompt=payload.prompt,
            overrides=ov,
            mode=payload.mode,
            legs=legs_raw,
            live_stb_services=payload.live_stb_services,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/trip/suggest-alternatives")
def trip_suggest_alternatives(payload: TripAlternativesRequest):
    if trip_engine is None:
        raise HTTPException(status_code=503, detail=trip_load_error or "Trip Planner models are not loaded.")
    return trip_engine.suggest_alternatives(payload.model_dump())
