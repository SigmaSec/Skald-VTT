from . import vendor
vendor.add('lib')

import os
import pymysql

from flask import Flask, render_template, g
from .dice_roll import dice_bp
from .campaign import campaign_bp
from .auth import auth_bp
from .images import images_bp
from .campaign_tokens import campaign_tokens_bp
from .campaign_maps import campaign_maps_bp
from .token import requires_token, requires_token_redirects, jsonify
from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), ".env"))

app = Flask(__name__)

app.register_blueprint(dice_bp)
app.register_blueprint(campaign_bp)
app.register_blueprint(auth_bp)
app.register_blueprint(images_bp)
app.register_blueprint(campaign_tokens_bp)
app.register_blueprint(campaign_maps_bp)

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

@app.route('/')
def index():
    return render_template("landing_page.html")

@app.route('/campaign/<int:campaign_id>')
@requires_token_redirects
def campaign(campaign_id):
    try:
        user_id = g.user["user_id"]
        conn = get_db()

        # Verify campaign membership
        with conn.cursor() as cursor:
            cursor.execute("""
                    SELECT c.campaign_id
                           , c.owner_user_id
                           , c.title
                         , m.image_url
                      FROM campaigns c
                    LEFT
                      JOIN maps m ON c.current_map = m.map_id
                   INNER
                      JOIN campaign_members cm ON c.campaign_id = cm.campaign_id
                     WHERE c.campaign_id = %s AND cm.user_id = %s
                """, (campaign_id, user_id,))
            campaign_data = cursor.fetchone()
        
        if not campaign_data:
            return jsonify({"error": "Unauthorized"}), 401
        
        # Get token data
        with conn.cursor() as cursor:	
            cursor.execute("""
                SELECT at.active_token_id
                     , t.token_id
                     , t.name
                     , at.position_x
                     , at.position_y
                     , t.image_url
                     , c.last_dice_roll_result
                  FROM campaigns c
                INNER
                  JOIN active_tokens at ON c.campaign_id = at.campaign_id
                INNER
                  JOIN tokens t ON t.token_id = at.token_id
                 WHERE c.campaign_id = %s
                """, (campaign_id,))
            token_data = cursor.fetchall()

        with conn.cursor() as cursor:
            cursor.execute("""
                SELECT token_id, name, image_url
                  FROM tokens
                 WHERE campaign_id = %s
                """, (campaign_id,))
            saved_tokens = cursor.fetchall()
        
        return render_template("campaign.html", campaign_data=campaign_data, token_data=token_data, saved_tokens=saved_tokens)
    finally:
        conn.close()


@app.route('/login')
def login():
    return render_template("login_page.html")

@app.route('/sign-up')
def sign_up():
    return render_template("sign_up_page.html")

@app.route('/library')
@requires_token_redirects
def library():
    return render_template("library.html", username=g.user["username"])

@app.route('/favicon.ico')
def favicon():
    return app.send_static_file('assets/favicon.ico')

if __name__ == '__main__':
    app.run()