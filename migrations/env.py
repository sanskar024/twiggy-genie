from alembic import context
from apps.api.store import engine

with engine.begin() as connection:
    context.configure(connection=connection)
    context.run_migrations()
