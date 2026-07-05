from fastapi import FastAPI

app = FastAPI(title="AppTrackr API")


@app.get("/health/live")
async def health_live() -> dict[str, str]:
    return {"status": "ok"}
