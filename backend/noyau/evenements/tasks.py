from uuid import UUID

from django.db import close_old_connections
from procrastinate import RetryStrategy
from procrastinate.contrib.django import app

from .services import traiter_par_code


@app.task(
    name="evenements.traiter",
    retry=RetryStrategy(max_attempts=10, exponential_wait=3),
)
def traiter_en_differe(organisation_id: str, evenement_id: str, abonne: str) -> None:
    close_old_connections()
    traiter_par_code(UUID(organisation_id), UUID(evenement_id), abonne)
