from functools import wraps
from flask import request, jsonify, redirect, url_for, g
import jwt
import os

def requires_token(handler):
    @wraps(handler)
    def wrapper(*args, **kwargs):
        token = request.cookies.get("token")

        if not token:
            return jsonify({"error": "Not authenticated"}), 401

        try:
            decoded = jwt.decode(
                token,
                os.getenv("JWT_SECRET"),
                algorithms=["HS256"]
            )
            g.user = decoded
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Session expired"}), 401
        except Exception:
            return jsonify({"error": "Invalid token"}), 401

        return handler(*args, **kwargs)

    return wrapper

def requires_token_redirects(handler):
    @wraps(handler)
    def wrapper(*args, **kwargs):
        token = request.cookies.get("token")

        if not token:
            return redirect(url_for("login"))

        try:
            decoded = jwt.decode(
                token,
                os.getenv("JWT_SECRET"),
                algorithms=["HS256"]
            )
            g.user = decoded
        except Exception:
            return redirect(url_for("login"))

        return handler(*args, **kwargs)
    
    return wrapper