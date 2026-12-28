from django.urls import path

from . import views

urlpatterns = [path("erreurs", views.ErreursVue.as_view())]
