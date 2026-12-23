from django.urls import path

from .views import ArticlesVue, CompositionsVue, SaisiesVue

urlpatterns = [
    path("articles", ArticlesVue.as_view()),
    path("compositions", CompositionsVue.as_view()),
    path("saisies", SaisiesVue.as_view()),
]
