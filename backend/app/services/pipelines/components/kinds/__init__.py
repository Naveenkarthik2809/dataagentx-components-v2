"""
Pipeline Component Kinds — Auto-registration via imports.

Importing this package triggers all component registrations by importing
each category subfolder. This ensures all @register_component decorators
execute at import time, populating the COMPONENT_REGISTRY.
"""

from .bridge import *  # noqa: F401, F403
from .transform import *  # noqa: F401, F403
from .prepare import *  # noqa: F401, F403
from .join_parse import *  # noqa: F401, F403
from .logic import *  # noqa: F401, F403
from .rules import *  # noqa: F401, F403
from .ddl_transaction import *  # noqa: F401, F403
from .action import *  # noqa: F401, F403
from .report import *  # noqa: F401, F403
from .semantic_models import *  # noqa: F401, F403
from .domain_models import *  # noqa: F401, F403
from .custom import *  # noqa: F401, F403
