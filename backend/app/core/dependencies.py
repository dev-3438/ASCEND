"""FastAPI dependencies: database session, verified identity, player resolution.
Identity always comes from the verified token — never from client-supplied ids."""
from __future__ import annotations

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import AppError, not_found
from app.core.security import TokenVerifier
from app.models.user import AppUser
from app.models.player import PlayerProfile


def get_verifier(request: Request) -> TokenVerifier:
    return request.app.state.verifier


def get_claims(request: Request, verifier: TokenVerifier = Depends(get_verifier)) -> dict:
    return verifier.verify(request.headers.get("Authorization"))


def get_current_user(claims: dict = Depends(get_claims), db: Session = Depends(get_db)) -> AppUser:
    """Resolve (or lazily create) the application user mapping for the token subject."""
    supabase_id = claims["sub"]
    user = db.query(AppUser).filter(AppUser.supabase_id == supabase_id).one_or_none()
    if user is None:
        user = AppUser(supabase_id=supabase_id)
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def get_current_player(user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)) -> PlayerProfile:
    player = db.query(PlayerProfile).filter(PlayerProfile.user_id == user.id).one_or_none()
    if player is None:
        raise AppError(404, "player_not_created", "No player profile exists yet. Create one via POST /api/v1/player.")
    return player
