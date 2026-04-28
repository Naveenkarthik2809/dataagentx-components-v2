from uuid import UUID

from sqlalchemy.orm import Session

from app.models.persona import Persona

_persona_cache: dict = {}
_cache_loaded: bool = False


class PersonaCache:
    """In-memory persona cache with invalidation on write."""

    @staticmethod
    def get_all(db: Session) -> list[Persona]:
        PersonaCache._load_if_needed(db)
        return list(_persona_cache.values())

    @staticmethod
    def get(persona_id: UUID, db: Session) -> Persona | None:
        PersonaCache._load_if_needed(db)
        return _persona_cache.get(persona_id)

    @staticmethod
    def invalidate() -> None:
        global _persona_cache, _cache_loaded
        _persona_cache.clear()
        _cache_loaded = False

    @staticmethod
    def _load_if_needed(db: Session) -> None:
        global _persona_cache, _cache_loaded
        if not _cache_loaded:
            personas = db.query(Persona).filter(Persona.is_active == True).all()  # noqa: E712
            _persona_cache = {p.id: p for p in personas}
            _cache_loaded = True
