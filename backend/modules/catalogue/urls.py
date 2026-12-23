from django.urls import path

from .views import PrestationsVue

urlpatterns = [path("", PrestationsVue.as_view())]
