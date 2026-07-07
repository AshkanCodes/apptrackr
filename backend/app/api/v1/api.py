from fastapi import APIRouter

from app.api.v1 import applications, auth, events

router = APIRouter()
router.include_router(auth.router)
router.include_router(applications.router)
router.include_router(events.router)
