from django.urls import path

from . import views

urlpatterns = [
    path("connexion", views.ConnexionVue.as_view()),
    path("deconnexion", views.DeconnexionVue.as_view()),
    path("moi", views.MoiVue.as_view()),
    path("moi/mot-de-passe", views.MotDePasseVue.as_view()),
    path("employes", views.EmployesVue.as_view()),
    path("employes/<uuid:employe_id>", views.EmployeVue.as_view()),
    path("employes/<uuid:employe_id>/activation", views.ActivationVue.as_view()),
    path("employes/<uuid:employe_id>/mot-de-passe", views.MotDePasseProvisoireVue.as_view()),
    path("appareils", views.AppareilsVue.as_view()),
]
