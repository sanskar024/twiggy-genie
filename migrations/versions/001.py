from alembic import op
import sqlalchemy as sa

revision = "001"
down_revision = None


def upgrade():
    for name in ("accounts", "sessions", "restaurants", "dishes", "orders", "invites"):
        op.create_table(
            name,
            sa.Column("id", sa.String, primary_key=True),
            sa.Column("data", sa.JSON, nullable=False),
        )


def downgrade():
    for name in ("accounts", "sessions", "restaurants", "dishes", "orders", "invites"):
        op.drop_table(name)
