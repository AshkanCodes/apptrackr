import uuid

# Phase 1 stand-in for auth. Phase 2 replaces this with a dependency that
# derives the user from a verified JWT; every call site below already takes
# the user id as an opaque UUID, so the swap is contained to this file.
TEST_USER_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")
TEST_USER_EMAIL = "test@example.com"
TEST_USER_NAME = "Test User"


async def get_current_user_id() -> uuid.UUID:
    return TEST_USER_ID
