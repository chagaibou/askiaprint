from django.urls import path

from .views import VentesVue

urlpatterns = [path("", VentesVue.as_view())]
