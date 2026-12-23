from django.urls import path

from . import views

urlpatterns = [
    path("operations", views.OperationsVue.as_view()),
    path("references", views.ReferencesVue.as_view()),
]
