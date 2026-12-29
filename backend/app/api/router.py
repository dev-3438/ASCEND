from fastapi import APIRouter

from app.api.v1 import (
    academics, achievements, auth, dsa, gate, health, notifications,
    player, progression, quests, sync,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router, tags=["auth"])
api_router.include_router(player.router, tags=["player"])
api_router.include_router(progression.router, tags=["progression"])
api_router.include_router(academics.router, tags=["academics"])
api_router.include_router(dsa.router, tags=["dsa"])
api_router.include_router(gate.router, tags=["gate"])
api_router.include_router(achievements.router, tags=["achievements"])
api_router.include_router(quests.router, tags=["quests"])
api_router.include_router(notifications.router, tags=["notifications"])
api_router.include_router(sync.router, tags=["sync"])

health_router = APIRouter()
health_router.include_router(health.router, tags=["health"])
