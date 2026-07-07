"""remove phase 1 stub user

Revision ID: b1f9b43883c1
Revises: 9ced049a86b9
Create Date: 2026-07-06 23:38:45.483145

"""
import uuid
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b1f9b43883c1'
down_revision: Union[str, Sequence[str], None] = '9ced049a86b9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Must match the seed migration (d338e67feac2) and the removed
# app.core.security.TEST_USER_ID constant.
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
    op.execute(users_table.delete().where(users_table.c.id == TEST_USER_ID))


def downgrade() -> None:
    """Downgrade schema."""
    op.execute(
        sa.insert(users_table).values(
            id=TEST_USER_ID, email=TEST_USER_EMAIL, name=TEST_USER_NAME
        )
    )
