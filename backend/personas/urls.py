from django.urls import path

from personas.views import PersonaDetailView, PersonaListCreateView

urlpatterns = [
    path("personas", PersonaListCreateView.as_view(), name="persona-list-create"),
    path("personas/<uuid:persona_id>", PersonaDetailView.as_view(), name="persona-detail"),
]
