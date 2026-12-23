from django.urls import path

from .views import DepensesVue

urlpatterns = [path("", DepensesVue.as_view())]
