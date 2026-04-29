from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.response import error_response, success_response
from app.models.persona import Persona
from app.schemas.persona import PersonaCreate, PersonaResponse, PersonaUpdate
from app.services.personas.cache import PersonaCache

router = APIRouter(prefix="/api/v1/personas", tags=["personas"])


def _persona_to_dict(p: Persona) -> dict:
    return PersonaResponse.model_validate(p).model_dump(mode="json")


@router.get("")
def list_personas(db: Session = Depends(get_db)):
    personas = PersonaCache.get_all(db)
    return success_response(data=[_persona_to_dict(p) for p in personas])


@router.post("", status_code=201)
def create_persona(body: PersonaCreate, db: Session = Depends(get_db)):
    persona = Persona(**body.model_dump())
    db.add(persona)
    db.commit()
    db.refresh(persona)
    PersonaCache.invalidate()
    return success_response(data=_persona_to_dict(persona), message="Persona created", status_code=201)


@router.get("/{persona_id}")
def get_persona(persona_id: UUID, db: Session = Depends(get_db)):
    persona = PersonaCache.get(persona_id, db)
    if not persona:
        return error_response(message=f"Persona {persona_id} not found", status_code=404)
    return success_response(data=_persona_to_dict(persona))


@router.put("/{persona_id}")
def update_persona(persona_id: UUID, body: PersonaUpdate, db: Session = Depends(get_db)):
    persona = db.query(Persona).filter(Persona.id == persona_id).first()
    if not persona:
        return error_response(message=f"Persona {persona_id} not found", status_code=404)

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(persona, field, value)
    persona.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(persona)
    PersonaCache.invalidate()
    return success_response(data=_persona_to_dict(persona), message="Persona updated")


@router.delete("/{persona_id}", status_code=204)
def delete_persona(persona_id: UUID, db: Session = Depends(get_db)):
    persona = db.query(Persona).filter(Persona.id == persona_id).first()
    if not persona:
        return error_response(message=f"Persona {persona_id} not found", status_code=404)
    if persona.key_scope == "system":
        return error_response(message="System personas cannot be deleted", status_code=403)
    db.delete(persona)
    db.commit()
    PersonaCache.invalidate()
    return None
