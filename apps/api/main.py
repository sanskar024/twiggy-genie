import os

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse

from .commerce import catalog, effective, execute, profile, search
from .store import (
    accounts,
    auth,
    check,
    digest,
    engine,
    get,
    identify,
    put,
    restaurants,
    sessions,
)
from .tools import attach, lifespan

app = FastAPI(lifespan=lifespan)


@app.exception_handler(ValueError)
async def invalid(request, exc):
    return JSONResponse({"detail": str(exc)}, status_code=400)


@app.get("/health")
def health():
    with engine.connect() as c:
        return {"ready": bool(get(c, restaurants, "R001"))}


@app.post("/api/eval/token")
def evaluation(body: dict):
    with engine.begin() as c:
        return {"token": auth(c, "eval", profile(body))}


def bearer(req):
    return req.headers.get("authorization", "").removeprefix(
        "Bearer "
    ) or req.cookies.get("session", "")


from .agent import stream_routes

stream_routes(app, bearer)
from .extras import install

install(app, bearer)


@app.api_route("/api/{path:path}", methods=["GET", "POST", "DELETE", "PUT"])
def api(path: str, request: Request, response: Response, body: dict | None = None):
    x = body or dict(request.query_params)
    method = request.method
    if (
        method != "GET"
        and request.cookies.get("session")
        and not request.headers.get("authorization")
    ):
        check(request.headers.get("x-twiggy") == "1", "Missing request header")
    token = bearer(request)
    with engine.begin() as c:
        if path.startswith("auth/") and method == "POST":
            action = path.split("/")[-1]
            check(action in ("signup", "login", "logout", "guest"), "Invalid action")
            if action == "logout":
                c.execute(sessions.delete().where(sessions.c.id == digest(token)))
                response.delete_cookie("session")
                return {}
            old_token = token
            token = auth(c, action, x)
            if old_token and action in ("signup", "login"):
                previous = get(c, sessions, digest(old_token), True)
                if action == "signup" and previous:
                    old = get(c, accounts, identify(c, old_token), True)
                    if not old["password"] and not old.get("evaluation"):
                        uid = identify(c, token)
                        new = get(c, accounts, uid)
                        for field in ("profile", "cart", "rules", "cap", "pending_cap"):
                            if field in old:
                                new[field] = old[field]
                        put(c, accounts, uid, new)
                c.execute(sessions.delete().where(sessions.c.id == digest(old_token)))
            response.set_cookie(
                "session",
                token,
                httponly=True,
                secure=bool(os.getenv("RENDER")),
                samesite="lax",
                max_age=86400,
            )
        elif not token:
            raise HTTPException(401, "Sign in")
        uid = identify(c, token)
        if path.startswith("auth/"):
            path = "state"
        op = {
            "state": "state",
            "profile": "state" if method == "GET" else "profile",
            "cart": "state" if method == "GET" else "cart",
            "restaurants": "search",
            "dismiss": "dismiss",
            "reset_constraints": "reset_constraints",
            "orders/preview": "preview",
            "orders": "state" if method == "GET" else "place",
        }.get(path)
        if path.startswith("restaurants/") and path.endswith("/menu"):
            op = "menu"
            x["restaurant_id"] = path.split("/")[1]
        if path.startswith("orders/") and not op:
            op = "cancel" if method == "DELETE" else "track"
            x["order_id"] = path.split("/")[1]
        if method == "GET":
            check(op in ("state", "track", "search", "menu"), "POST required")
        for k in ("min_spice", "max_spice", "max_eta", "max_price", "min_rating"):
            if k in x:
                x[k] = float(x[k])
        if op == "search":
            matches = search(effective(get(c, accounts, uid)), x)
            return [
                dict(
                    id=i, name=catalog()[0][i]["name"], rating=catalog()[0][i]["rating"]
                )
                for i in dict.fromkeys(d["restaurant_id"] for d in matches)
            ]
        return execute(c, uid, op, x)


attach(app)
