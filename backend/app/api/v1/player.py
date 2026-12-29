from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_player, get_current_user
from app.models.player import PlayerProfile, PlayerSettings
from app.models.user import AppUser
from app.schemas.player import PlayerCreate, PlayerOut, PlayerUpdate, SettingsOut, SettingsUpdate
from app.services import player_service

router = APIRouter(prefix="/player")


@router.post("", response_model=PlayerOut, status_code=201)
def create_player(body: PlayerCreate, user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    player = player_service.create_player(db, user, body.model_dump(by_alias=False))
    db.commit()
    return player


@router.get("/me", response_model=PlayerOut)
def me(player: PlayerProfile = Depends(get_current_player)):
    return player


@router.patch("/me", response_model=PlayerOut)
def update_me(body: PlayerUpdate, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    updated = player_service.update_player(db, player, body.model_dump(by_alias=False, exclude_unset=True))
    db.commit()
    return updated


@router.get("/me/settings", response_model=SettingsOut)
def get_settings(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    settings = db.get(PlayerSettings, player.id)
    return settings


@router.patch("/me/settings", response_model=SettingsOut)
def patch_settings(body: SettingsUpdate, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    settings = player_service.update_settings(db, player, body.model_dump(by_alias=False, exclude_unset=True))
    db.commit()
    return settings


@router.delete("/me")
def delete_account(request: Request, player: PlayerProfile = Depends(get_current_player),
                   user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    """Erase all application data for this account (cascades), delete evidence
    objects best-effort, and (when configured) delete the Supabase Auth user.
    Supabase Auth deletion uses the service-role key server-side only."""
    result = player_service.delete_account(db, player, user)
    db.commit()
    storage = request.app.state.storage
    evidence_deleted = 0
    for path in result.get("evidence_paths", []):
        if storage.delete_object(path):
            evidence_deleted += 1
    auth_deleted = False
    settings = request.app.state.settings
    if settings.storage_configured:
        try:
            import httpx
            resp = httpx.request(
                "DELETE", f"{settings.supabase_url}/auth/v1/admin/users/{user.supabase_id}",
                headers={"Authorization": f"Bearer {settings.supabase_service_role_key}",
                         "apikey": settings.supabase_service_role_key}, timeout=15.0,
            )
            auth_deleted = resp.status_code in (200, 204)
        except Exception:
            auth_deleted = False
    return {"deleted": True, "evidenceObjectsDeleted": evidence_deleted, "authUserDeleted": auth_deleted}
