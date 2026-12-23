"""Barrières posées dans PostgreSQL, à appeler depuis les migrations."""

from django.db import migrations

ROLE_APPLICATION = "askiaprint_app"


def activer_rls(table: str, colonne: str = "organisation_id") -> migrations.RunSQL:
    """PostgreSQL ne montre et n'accepte que les lignes de l'imprimerie en cours."""
    condition = f"{colonne} = NULLIF(current_setting('askiaprint.organisation_id', true), '')::uuid"
    return migrations.RunSQL(
        f"""
        ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
        CREATE POLICY isolation_organisation ON {table}
            USING ({condition}) WITH CHECK ({condition});
        """,
        f"""
        DROP POLICY isolation_organisation ON {table};
        ALTER TABLE {table} DISABLE ROW LEVEL SECURITY;
        """,
    )


def rendre_immuable(table: str) -> migrations.RunSQL:
    """Interdit de modifier ou d'effacer une ligne, quel que soit le code qui le demande."""
    return migrations.RunSQL(
        f"""
        CREATE OR REPLACE FUNCTION askiaprint_refuser_modification() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'La table % est en ajout seul.', TG_TABLE_NAME;
        END $$;
        CREATE TRIGGER ajout_seul BEFORE UPDATE OR DELETE ON {table}
            FOR EACH ROW EXECUTE FUNCTION askiaprint_refuser_modification();
        """,
        f"DROP TRIGGER ajout_seul ON {table};",
    )
