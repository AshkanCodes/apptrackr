"""seed stub user

Revision ID: d338e67feac2
Revises: 77c814de86f2
Create Date: 2026-07-05 23:58:43.663368

"""
import uuid
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd338e67feac2'
down_revision: Union[str, Sequence[str], None] = '77c814de86f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Phase 1 stand-in for a real user, created by Google OIDC login in Phase 2.
# app.core.security.TEST_USER_ID must match this value.
TEST_USER_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")
TEST_USER_EMAIL = "test@example.com"
TEST_USER_NAME = "Test User"

users_table = sa.table(
    "users",
    sa.column("id", sa.UUID()),
    sa.column("email", sa.String()),
    sa.column("name", sa.String()),
)


def upgrade() -> None:
    """Upgrade schema."""
    op.execute(
        sa.insert(users_table).values(
            id=TEST_USER_ID, email=TEST_USER_EMAIL, name=TEST_USER_NAME
        )
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.execute(users_table.delete().where(users_table.c.id == TEST_USER_ID))
