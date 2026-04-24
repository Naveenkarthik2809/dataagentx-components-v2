# Feature: django-migration, Property 12: Pagination Metadata Correctness
import math

import pytest
from hypothesis import given, assume, settings as hypothesis_settings
from hypothesis import strategies as st

from core.api.pagination import paginate_queryset
from workspaces.models import Workspace


@pytest.mark.django_db(transaction=True)
class TestPaginationMetadataCorrectness:
    """**Validates: Requirements 21.3**"""

    @given(
        n=st.integers(min_value=0, max_value=200),
        page_size=st.integers(min_value=1, max_value=50),
    )
    @hypothesis_settings(max_examples=100)
    def test_pagination_metadata_properties(self, n, page_size):
        """Property 12: For N items and page_size P,
        total_count = N, total_pages = ceil(N/P),
        current page items = min(P, N - (page-1)*P)."""

        # Clean slate
        Workspace.objects.all().delete()

        # Create N workspace items
        workspaces = [
            Workspace(name=f"ws-{i}", slug=f"ws-{i}", owner_id="00000000-0000-0000-0000-000000000000")
            for i in range(n)
        ]
        Workspace.objects.bulk_create(workspaces)

        queryset = Workspace.objects.all().order_by("name")

        expected_total_pages = math.ceil(n / page_size) if page_size > 0 else 0

        # Test every valid page
        for page in range(1, expected_total_pages + 1):
            items, metadata = paginate_queryset(queryset, page=page, page_size=page_size)

            assert metadata["total_count"] == n
            assert metadata["total_pages"] == expected_total_pages
            assert metadata["page"] == page
            assert metadata["page_size"] == page_size

            expected_items_on_page = min(page_size, n - (page - 1) * page_size)
            assert len(items) == expected_items_on_page, (
                f"Page {page}: expected {expected_items_on_page} items, got {len(items)}"
            )

        # Edge case: when N=0, there are 0 pages, verify page 1 returns empty
        if n == 0:
            items, metadata = paginate_queryset(queryset, page=1, page_size=page_size)
            assert metadata["total_count"] == 0
            assert metadata["total_pages"] == 0
            assert len(items) == 0
