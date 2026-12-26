import hashlib
import os
import secrets
import time

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from sqlalchemy import JSON, Column, MetaData, String, Table, create_engine, select
from sqlalchemy.dialects.postgresql import insert

from scripts.validate import load, validate

url = os.getenv(
    "DATABASE_URL", "postgresql://postgres:localdev@localhost:5434/postgres"
)
engine = create_engine(
    url.replace("postgresql://", "postgresql+psycopg://"), pool_pre_ping=True
)
meta = MetaData()
accounts, sessions, restaurants, dishes, orders, invites = [
    Table(n, meta, Column("id", String, primary_key=True), Column("data", JSON))
    for n in ["accounts", "sessions", "restaurants", "dishes", "orders", "invites"]
]


def get(c, t, k, lock=False):
    q = select(t.c.data).where(t.c.id == k)
    return c.scalar(q.with_for_update() if lock else q)


def put(c, t, k, v):
    c.execute(
        insert(t)
        .values(id=k, data=v)
        .on_conflict_do_update(index_elements=["id"], set_={"data": v})
    )


def check(cond, msg):
    if not cond:
        raise ValueError(msg)


def key():
    return secrets.token_urlsafe(24)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def identify(c, token):
    session = get(c, sessions, digest(token))
    check(session and session["until"] > time.time(), "Session expired. Sign in again.")
    return session["user"]


hasher = PasswordHasher()


def auth(c, action, p):
    email = p.get("email", "").strip().lower()
    password = p.get("password", "")
    if action in ("login", "signup"):
        check(
            "@" in email and 8 <= len(password) <= 256,
            "Enter an email and password of at least eight characters.",
        )
        uid = digest(email)
    else:
        uid = key()
    if action == "login":
        a = get(c, accounts, uid)
        try:
            check(a and hasher.verify(a["password"], password), "Invalid login")
        except VerifyMismatchError:
            raise ValueError("Invalid login")
    else:
        user = dict(
            profile=p
            if action == "eval"
            else dict(
                city="Bengaluru",
                allergies="",
                diet="veg",
                budget=500,
                address="",
                lat=None,
                lng=None,
            ),
            password=hasher.hash(password) if action == "signup" else None,
            evaluation=action == "eval",
            cart={},
            version=0,
            messages=[],
            results=[],
            history=[],
        )
        result = c.execute(
            insert(accounts).values(id=uid, data=user).on_conflict_do_nothing()
        )
        check(result.rowcount, "Account already exists")
    token = key()
    put(c, sessions, digest(token), dict(user=uid, until=time.time() + 86400))
    return token


def seed():
    r, d, i = load()
    validate(r, d, i)
    with engine.begin() as c:
        for table, rows in [(restaurants, r), (dishes, d)]:
            stmt = insert(table)
            c.execute(
                stmt.on_conflict_do_update(
                    index_elements=["id"], set_={"data": stmt.excluded.data}
                ),
                [dict(id=x["id"], data=x) for x in rows],
            )


if __name__ == "__main__":
    seed()
