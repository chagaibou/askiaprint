from django.urls import path

from .views import CaissesVue

urlpatterns = [path("", CaissesVue.as_view())]
