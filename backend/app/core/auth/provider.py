from dataclasses import dataclass, field


@dataclass
class UserContext:
    user_id: str
    workspace_id: str
    roles: list[str] = field(default_factory=list)
    permissions: list[str] = field(default_factory=list)
