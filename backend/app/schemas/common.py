from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class OrmModel(BaseModel):
    model_config = ConfigDict(populate_by_name=True, from_attributes=True)


class Page(BaseModel):
    items: list
    total: int
    limit: int
    offset: int


def camel(snake: str) -> str:
    parts = snake.split("_")
    return parts[0] + "".join(p.title() for p in parts[1:])
