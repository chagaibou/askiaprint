from django.urls import path

from .views import TableauVue

urlpatterns = [path("", TableauVue.as_view())]
