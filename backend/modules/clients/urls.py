from django.urls import path

from .views import ClientsVue

urlpatterns = [path("", ClientsVue.as_view())]
