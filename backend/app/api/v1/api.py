from fastapi import APIRouter

from app.api.v1 import applications, events

router = APIRouter()
router.include_router(applications.router)
router.include_router(events.router)
