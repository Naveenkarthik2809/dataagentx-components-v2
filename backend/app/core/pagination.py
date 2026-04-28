import math
from typing import Any


def paginate_query(query, page: int = 1, page_size: int = 20) -> tuple[list[Any], dict]:
    total = query.count()
    total_pages = math.ceil(total / page_size) if total > 0 else 0
    items = query.offset((page - 1) * page_size).limit(page_size).all()
    metadata = {
        "page": page,
        "page_size": page_size,
        "total": total,
        "total_pages": total_pages,
    }
    return items, metadata
