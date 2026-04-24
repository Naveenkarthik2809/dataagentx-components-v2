import math
from django.db.models import QuerySet


def paginate_queryset(queryset: QuerySet, page: int = 1, page_size: int = 20) -> tuple:
    """
    Paginate a queryset and return (items, metadata).

    Returns:
        tuple: (list of items for current page, metadata dict)
    """
    total_count = queryset.count()
    total_pages = math.ceil(total_count / page_size) if page_size > 0 else 0
    offset = (page - 1) * page_size
    items = list(queryset[offset:offset + page_size])
    metadata = {
        "page": page,
        "page_size": page_size,
        "total_count": total_count,
        "total_pages": total_pages,
    }
    return items, metadata
