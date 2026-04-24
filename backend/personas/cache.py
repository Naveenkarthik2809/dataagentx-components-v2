from uuid import UUID

_persona_cache: dict = {}
_cache_loaded: bool = False


class PersonaCache:
    """In-memory persona cache with invalidation on write."""

    @staticmethod
    def get_all():
        PersonaCache._load_if_needed()
        return list(_persona_cache.values())

    @staticmethod
    def get(persona_id: UUID):
        PersonaCache._load_if_needed()
        return _persona_cache.get(persona_id)

    @staticmethod
    def invalidate():
        global _persona_cache, _cache_loaded
        _persona_cache.clear()
        _cache_loaded = False

    @staticmethod
    def _load_if_needed():
        global _persona_cache, _cache_loaded
        if not _cache_loaded:
            from personas.models import Persona
            personas = Persona.objects.filter(is_active=True)
            _persona_cache = {p.id: p for p in personas}
            _cache_loaded = True
