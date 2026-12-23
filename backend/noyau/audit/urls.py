from django.urls import path

from .views import JournalVue

urlpatterns = [path("journal", JournalVue.as_view())]
