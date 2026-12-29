from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_claims, get_current_user
from app.models.player import PlayerProfile
from app.models.user import AppUser
from app.schemas.player import PlayerOut

router = APIRouter(prefix="/auth")


@router.get("/me")
def me(claims: dict = Depends(get_claims), user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    player = db.query(PlayerProfile).filter(PlayerProfile.user_id == user.id).one_or_none()
    return {
        "userId": claims["sub"],
        "email": claims.get("email"),
        "player": PlayerOut.model_validate(player).model_dump(by_alias=True, mode="json") if player else None,
    }
