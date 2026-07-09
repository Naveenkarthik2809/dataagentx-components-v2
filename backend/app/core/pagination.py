"""
Pagination module — supports both cursor-based and offset-based pagination.

Cursor-based (default): Uses UUID v7 id as cursor (time-sortable).
Offset-based (fallback): Traditional page/page_size when cursor not provided.

Usage:
    from app.core.pagination import PaginationParams, get_pagination, paginate_query

    @router.get("/items")
    def list_items(
        pagination: PaginationParams = Depends(get_pagination),
        db: Session = Depends(get_db),
    ):
        query = db.query(Item).filter(Item.deleted_at.is_(None))
        items, meta = paginate_query(query, pagination, id_column=Item.id)
        return success_response(data=items, meta=meta)
"""

import math
import uuid as uuid_mod
from dataclasses import dataclass
from typing import Any, Optional

from fastapi import Query
from sqlalchemy.orm import Query as SAQuery


@dataclass
class PaginationParams:
    """Resolved pagination parameters from request query string."""
    cursor: Optional[uuid_mod.UUID] = None
    page: Optional[int] = None
    page_size: int = 20
    mode: str = "offset"  # "cursor" or "offset"


@dataclass
class PaginationMeta:
    """Pagination metadata returned in API envelope."""
    # Offset mode fields
    totalCount: Optional[int] = None
    totalPages: Optional[int] = None
    currentPage: Optional[int] = None
    pageSize: int = 20
    # Cursor mode fields
    nextCursor: Optional[str] = None
    previousCursor: Optional[str] = None

    def to_dict(self) -> dict:
        """Convert to dict, excluding None values."""
        result: dict[str, Any] = {"pageSize": self.pageSize}
        if self.totalCount is not None:
            result["totalCount"] = self.totalCount
        if self.totalPages is not None:
            result["totalPages"] = self.totalPages
        if self.currentPage is not None:
            result["currentPage"] = self.currentPage
        if self.nextCursor is not None:
            result["nextCursor"] = self.nextCursor
        if self.previousCursor is not None:
            result["previousCursor"] = self.previousCursor
        return result


def get_pagination(
    cursor: Optional[str] = Query(None, description="Cursor for cursor-based pagination (UUID v7)"),
    page: Optional[int] = Query(None, ge=1, description="Page number for offset pagination"),
    page_size: int = Query(20, ge=1, le=100, description="Number of items per page"),
) -> PaginationParams:
    """
    FastAPI dependency that resolves pagination parameters.

    Priority:
    1. If `cursor` is provided → cursor-based pagination
    2. Otherwise → offset-based pagination (page defaults to 1)
    """
    if cursor:
        try:
            cursor_uuid = uuid_mod.UUID(cursor)
        except ValueError:
            cursor_uuid = None
        if cursor_uuid:
            return PaginationParams(
                cursor=cursor_uuid,
                page_size=page_size,
                mode="cursor",
            )

    return PaginationParams(
        page=page or 1,
        page_size=page_size,
        mode="offset",
    )


def paginate_query(
    query: SAQuery,
    params: PaginationParams,
    id_column: Any = None,
) -> tuple[list[Any], PaginationMeta]:
    """
    Apply pagination to a SQLAlchemy query and return (items, meta).

    Args:
        query: The base SQLAlchemy query (already filtered by workspace, soft-delete, etc.)
        params: Resolved PaginationParams from get_pagination dependency
        id_column: The model's id column for cursor-based ordering (e.g., Model.id)

    Returns:
        Tuple of (items list, PaginationMeta)
    """
    if params.mode == "cursor" and params.cursor and id_column is not None:
        return _paginate_cursor(query, params, id_column)
    return _paginate_offset(query, params, id_column)


def _paginate_cursor(
    query: SAQuery,
    params: PaginationParams,
    id_column: Any,
) -> tuple[list[Any], PaginationMeta]:
    """Cursor-based pagination using UUID v7 (time-sortable)."""
    # Order by id ascending (UUID v7 is time-ordered)
    ordered_query = query.order_by(id_column.asc())

    # Filter to records after the cursor
    if params.cursor:
        ordered_query = ordered_query.filter(id_column > params.cursor)

    # Fetch one extra to determine if there's a next page
    items = ordered_query.limit(params.page_size + 1).all()

    has_next = len(items) > params.page_size
    if has_next:
        items = items[: params.page_size]

    next_cursor = str(items[-1].id) if items and has_next else None
    previous_cursor = str(params.cursor) if params.cursor else None

    meta = PaginationMeta(
        pageSize=params.page_size,
        nextCursor=next_cursor,
        previousCursor=previous_cursor,
    )

    return items, meta


def _paginate_offset(
    query: SAQuery,
    params: PaginationParams,
    id_column: Any = None,
) -> tuple[list[Any], PaginationMeta]:
    """Offset-based pagination (traditional page/page_size)."""
    page = params.page or 1
    page_size = params.page_size

    total = query.count()
    total_pages = math.ceil(total / page_size) if total > 0 else 0

    # Apply ordering if id_column provided
    if id_column is not None:
        query = query.order_by(id_column.asc())

    items = query.offset((page - 1) * page_size).limit(page_size).all()

    meta = PaginationMeta(
        totalCount=total,
        totalPages=total_pages,
        currentPage=page,
        pageSize=page_size,
    )

    return items, meta
