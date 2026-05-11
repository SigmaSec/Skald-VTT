import os
import pymysql
from flask import Blueprint, request, jsonify, make_response
from flask_bcrypt import Bcrypt
import jwt
from datetime import datetime, timedelta
from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), ".env"))

auth_bp = Blueprint("auth", __name__)
bcrypt = Bcrypt()

# Create DB connection
def get_db():
    return pymysql.connect(
        host=os.getenv("DB_HOST"),
        user=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        database=os.getenv("DB_NAME"),
        port=int(os.getenv("DB_PORT", 3306)),
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=True
    )


# Health route
@auth_bp.route("/api/health", methods=["GET"])
def health():
    try:
        conn = get_db()
        with conn.cursor() as cursor:
            cursor.execute("SELECT 1 AS ok")
            result = cursor.fetchone()
        conn.close()

        return jsonify({
            "status": "ok",
            "database": result["ok"] == 1
        })

    except Exception as e:
        return jsonify({"error": "Database Connection Failed"}), 500


# Register
@auth_bp.route("/api/register", methods=["POST"])
def register():
    try:
        data = request.get_json()

        email = data.get("email")
        username = data.get("username")
        password = data.get("password")

        if not email or not username or not password:
            return jsonify({
                "error": "Email, username, and password are required"
            }), 400

        if len(password) < 8:
            return jsonify({
                "error": "Password must be at least 8 characters long"
            }), 400

        conn = get_db()
        with conn.cursor() as cursor:

            # Check existing
            cursor.execute(
                "SELECT user_id FROM users WHERE email = %s OR username = %s",
                (email, username)
            )
            existing = cursor.fetchone()

            if existing:
                conn.close()
                return jsonify({
                    "error": "Email or username already exists"
                }), 409

            # Hash password
            password_hash = bcrypt.generate_password_hash(password).decode("utf-8")

            # Insert user
            cursor.execute(
                "INSERT INTO users (email, username, password_hash) VALUES (%s, %s, %s)",
                (email, username, password_hash)
            )

            user_id = cursor.lastrowid

        conn.close()

        return jsonify({
            "message": "Account created successfully",
            "user": {
                "user_id": user_id,
                "email": email,
                "username": username
            }
        }), 201

    except Exception as e:
        return jsonify({"error": "Internal Server Error"}), 401


# Login
@auth_bp.route("/api/login", methods=["POST"])
def login():
    try:
        data = request.get_json()

        email_or_username = data.get("emailOrUsername")
        password = data.get("password")

        if not email_or_username or not password:
            return jsonify({
                "error": "Email/username and password are required"
            }), 400

        conn = get_db()
        with conn.cursor() as cursor:

            cursor.execute(
                """SELECT user_id, email, username, password_hash
                   FROM users
                   WHERE email = %s OR username = %s""",
                (email_or_username, email_or_username)
            )

            user = cursor.fetchone()

        conn.close()

        if not user:
            return jsonify({"error": "Invalid credentials"}), 401

        # Check password
        if not bcrypt.check_password_hash(user["password_hash"], password):
            return jsonify({"error": "Invalid credentials"}), 401

        token = jwt.encode({
            "user_id": user["user_id"],
            "email": user["email"],
            "username": user["username"],
            "exp": datetime.utcnow() + timedelta(hours=1)
        }, os.getenv("JWT_SECRET"), algorithm="HS256")

        if isinstance(token, bytes):
            token = token.decode("utf-8")

        response = make_response(jsonify({
            "message": "Login successful",
            "user": {
                "user_id": user["user_id"],
                "email": user["email"],
                "username": user["username"]
            }
        }))

        response.set_cookie(
            "token",
            token,
            httponly=True,
            secure=False,
            samesite="Lax",
            max_age=60 * 60
        )

        return response

    except Exception as e:
        print("Login error:", e)
        return jsonify({"error": "Internal server error"}), 500
    
@auth_bp.route("/api/logout", methods=["POST"])
def logout():
    response = make_response(jsonify({"message": "Logged out successfully"}))
    response.set_cookie("token", "", expires=0)
    return response	