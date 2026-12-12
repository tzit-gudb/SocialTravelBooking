# syntax=docker/dockerfile:1
# Self-hosted ONNX INT8 Inference Microservice (Vietnamese ABSA 4A Ensemble + ViSoBERT 5A Moderation)
# - Runs offline with mounted models directory (/app/models:ro) to keep the image lean (~330MB models excluded)
# - Pins transformers==4.49.0 via requirements.txt (required for uitnlp/visobert SentencePiece)

FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TZ=Asia/Ho_Chi_Minh \
    HF_HUB_OFFLINE=1 \
    TRANSFORMERS_OFFLINE=1 \
    AI_MODELS_DIR=/app/models

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 tzdata \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY apps/ai-service/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY apps/ai-service/app ./app

EXPOSE 8001

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001"]
