"""Typed application errors rendered as a consistent JSON envelope."""
from __future__ import annotations


class AppError(Exception):
    def __init__(self, status_code: int, code: str, message: str, details: dict | None = None):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or {}


def unauthenticated(message: str = "Authentication required.") -> AppError:
    return AppError(401, "unauthenticated", message)


def forbidden(message: str = "You do not have access to this resource.") -> AppError:
    return AppError(403, "forbidden", message)


def not_found(what: str = "Resource") -> AppError:
    return AppError(404, "not_found", f"{what} not found.")


def conflict(code: str, message: str, details: dict | None = None) -> AppError:
    return AppError(409, code, message, details)


def validation(message: str, details: dict | None = None) -> AppError:
    return AppError(422, "validation_error", message, details)
