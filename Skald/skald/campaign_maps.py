import pymysql
import os
from flask import Blueprint, jsonify, g, request
from .images import upload_image_local

from .token import requires_token

campaign_maps_bp = Blueprint('campaign_maps', __name__)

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

@campaign_maps_bp.route('/api/create_map', methods=['POST'])
@requires_token
def create_map():
    try:
        user_id = g.user["user_id"]
        conn = get_db()

        data = request.form
        campaign_id = data.get("campaign_id")
        image = request.files.get("image")

        if not campaign_id or not image:
            return jsonify({"error": "Campaign ID and image are required"}), 400
        
        with conn.cursor() as cursor:
            cursor.execute("""
                SELECT 1
                  FROM campaign_members cm
                 WHERE cm.campaign_id = %s AND cm.user_id = %s
                """, (campaign_id, user_id,))
            result = cursor.fetchone()

        if not result:
            return jsonify({"error": "Unauthorized"}), 401
        
        upload_response = upload_image_local(image)
        response, status_code = upload_response

        if status_code != 200:
            return response, status_code
        
        image_url = response.get_json()["url"]  
        
        with conn.cursor() as cursor:
            cursor.execute("""
                INSERT INTO maps (campaign_id, name, image_url)
                VALUES (%s, %s, %s)
                """, (campaign_id, "New Map", image_url,))
            map_id = cursor.lastrowid	

            cursor.execute("""
                UPDATE campaigns
                   SET current_map = %s
                 WHERE campaign_id = %s
                """, (map_id, campaign_id,))

        return jsonify({"message": "Map created successfully", "image_url": image_url, "map_id": map_id}), 200
        
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()