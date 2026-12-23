from django.urls import path

from . import views

urlpatterns = [
    path("connexion", views.ConnexionVue.as_view()),
    path("deconnexion", views.DeconnexionVue.as_view()),
    path("moi", views.MoiVue.as_view()),
    path("appareils", views.AppareilsVue.as_view()),
]
