import pymysql
import os
from flask import Blueprint, jsonify, g, request

from .token import requires_token

campaign_bp = Blueprint('campaign', __name__)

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

@campaign_bp.route('/api/get_campaigns', methods=['GET'])
@requires_token
def get_campaigns():
    try:
        user_id = g.user["user_id"]
        conn = get_db()

        with conn.cursor() as cursor:
            cursor.execute("SELECT campaign_id, title FROM campaigns WHERE owner_user_id = %s", (user_id,))
            campaigns = cursor.fetchall()

        return jsonify({"campaigns": campaigns})
    except Exception as e:
        return jsonify({"error": "Unauthorized"}), 401
    finally:
        conn.close()

@campaign_bp.route('/api/get_campaigns_invited_to', methods=['GET'])
@requires_token
def get_campaigns_invited_to():
    try:
        user_id = g.user["user_id"]
        conn = get_db()
        
        with conn.cursor() as cursor:
            cursor.execute("""
                SELECT c.campaign_id, c.title
                  FROM campaigns c
                INNER
                  JOIN campaign_members cm ON c.campaign_id = cm.campaign_id
                 WHERE cm.user_id = %s AND c.owner_user_id != %s AND cm.role = 'member'
                """, (user_id, user_id,))
            campaigns = cursor.fetchall()

        return jsonify({"campaigns": campaigns})
    except Exception as e:
        return jsonify({"error": "Unauthorized"}), 401
    finally:
        conn.close()

@campaign_bp.route('/api/create_campaign', methods=['POST'])
@requires_token
def create_campaign():
    try:
        user_id = g.user["user_id"]
        conn = get_db()
        data = request.get_json()
        campaign_id = None

        campaign_name = data.get("campaign_name")
        if not campaign_name:
            return jsonify({"error": "campaign_name is required"}), 400

        with conn.cursor() as cursor:
            cursor.execute("INSERT INTO campaigns (owner_user_id, title) VALUES (%s, %s)", (user_id, campaign_name))
            campaign_id = cursor.lastrowid
        
        with conn.cursor() as cursor:
            cursor.execute("INSERT INTO campaign_members (campaign_id, user_id, role) VALUES (%s, %s, 'owner')", (campaign_id, user_id))
                  
        return jsonify({"campaign_id": campaign_id})
    except Exception as e:
        return jsonify({"error": "Unauthorized"}), 401
    finally:
        conn.close()

@campaign_bp.route('/api/retitle_campaign', methods=['POST'])
@requires_token
def retitle_campaign():
    try:
        user_id = g.user["user_id"]
        conn = get_db()
        data = request.get_json()

        campaign_id = data.get("campaign_id")
        new_title = data.get("new_title")

        if not campaign_id:
            return jsonify({"error": "campaign_id is required"}), 400
        if not new_title:
            return jsonify({"error": "new_title is required"}), 400
        
        with conn.cursor() as cursor:
            cursor.execute("SELECT campaign_id FROM campaign_members WHERE campaign_id = %s AND user_id = %s", (campaign_id, user_id))

            if not cursor.fetchone():
                return jsonify({"error": "Unauthorized"}), 401
            
            cursor.execute("UPDATE campaigns SET title = %s WHERE campaign_id = %s", (new_title, campaign_id))
            
            return jsonify({"message": "Campaign successfully renamed"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()

@campaign_bp.route('/api/edit_active_token', methods=['POST'])
@requires_token
def edit_active_token():
    try:
        user_id = g.user["user_id"]
        conn = get_db()
        data = request.get_json()

        campaign_id = data.get("campaign_id")
        isAdding = data.get("isAdding")

        if not campaign_id:
            return jsonify({"error": "campaign_id is required"}), 400

        with conn.cursor() as cursor:
            cursor.execute("SELECT campaign_id FROM campaign_members WHERE campaign_id = %s AND user_id = %s", (campaign_id, user_id))

            if not cursor.fetchone():
                return jsonify({"error": "Unauthorized"}), 401

        if isAdding:
            position_x = data.get("position_x")
            position_y = data.get("position_y")
            token_id = data.get("token_id")

            with conn.cursor() as cursor:
                cursor.execute("INSERT INTO active_tokens (campaign_id, token_id, position_x, position_y) VALUES (%s, %s, %s, %s)", (campaign_id, token_id, position_x, position_y))
            
            return jsonify({"active_token_id": cursor.lastrowid})
        else: # isRemoving
            active_token_id = data.get("active_token_id")

            if active_token_id is None:
                return jsonify({"error": "active_token_id is required"}), 400

            with conn.cursor() as cursor:
                cursor.execute("DELETE FROM active_tokens WHERE campaign_id = %s AND active_token_id = %s", (campaign_id, active_token_id))
        
        return jsonify({"message": "Token updated successfully"})

    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()


@campaign_bp.route('/api/get_campaign_data', methods=['GET'])
@requires_token
def get_campaign_data():
    try:
        user_id = g.user["user_id"]
        conn = get_db()
        campaign_id = request.args.get("campaign_id")

        if not campaign_id:
            return jsonify({"error": "campaign_id is required"}), 400

        with conn.cursor() as cursor:
            cursor.execute("""
                    SELECT c.campaign_id
                         , c.owner_user_id
                         , c.title
                         , m.image_url
                         , c.last_dice_roll_result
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
        
        with conn.cursor() as cursor:	
            cursor.execute("""
                SELECT at.active_token_id
                     , t.token_id
                     , t.name
                     , at.position_x
                     , at.position_y
                     , t.image_url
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
                SELECT t.token_id, t.name, t.image_url
                  FROM tokens t
                 WHERE t.campaign_id = %s
                  """, (campaign_id,))
            saved_tokens = cursor.fetchall()
            
        return jsonify({"campaign_data": campaign_data, "token_data": token_data, "saved_tokens": saved_tokens})
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()

@campaign_bp.route('/api/invite_to_campaign', methods=['POST'])
@requires_token
def invite_to_campaign():
    try:
        user_id = g.user["user_id"]
        conn = get_db()
        data = request.get_json()

        campaign_id = data.get("campaign_id")
        username_to_invite = data.get("username_to_invite")

        if not campaign_id:
            return jsonify({"error": "campaign_id is required"}), 400
        if not username_to_invite:
            return jsonify({"error": "username_to_invite is required"}), 400
        
        with conn.cursor() as cursor:
            cursor.execute("SELECT campaign_id FROM campaign_members WHERE campaign_id = %s AND user_id = %s AND role = 'owner'", (campaign_id, user_id))

            if not cursor.fetchone():
                return jsonify({"error": "Unauthorized"}), 401
            
            cursor.execute("SELECT user_id FROM users WHERE username = %s", (username_to_invite,))
            target_user = cursor.fetchone()

            if not target_user:
                return jsonify({"error": "User not found"}), 404
            
            target_user_id = target_user["user_id"]

            cursor.execute("SELECT * FROM campaign_members WHERE campaign_id = %s AND user_id = %s", (campaign_id, target_user_id))
            if cursor.fetchone():
                return jsonify({"error": "User is already a member of the campaign"}), 400

            cursor.execute("INSERT INTO campaign_members (campaign_id, user_id, role) VALUES (%s, %s, 'member')", (campaign_id, target_user_id))
        
        return jsonify({"message": "User successfully invited to campaign"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()

@campaign_bp.route('/api/remove_user_from_campaign', methods=['POST'])
@requires_token
def remove_user_from_campaign():
    try:
        user_id = g.user["user_id"]
        conn = get_db()
        data = request.get_json()

        campaign_id = data.get("campaign_id")
        user_id_to_remove = data.get("user_id_to_remove")

        if not campaign_id:
            return jsonify({"error": "campaign_id is required"}), 400
        if not user_id_to_remove:
            return jsonify({"error": "user_id_to_remove is required"}), 400
        
        if user_id == user_id_to_remove:
            return jsonify({"error": "Users cannot remove themselves from a campaign"}), 400
            
        with conn.cursor() as cursor:
            cursor.execute("SELECT campaign_id FROM campaign_members WHERE campaign_id = %s AND user_id = %s AND role = 'owner'", (campaign_id, user_id))

            if not cursor.fetchone():
                return jsonify({"error": "Unauthorized"}), 401

            cursor.execute("SELECT campaign_id FROM campaign_members WHERE campaign_id = %s AND user_id = %s AND role = 'owner'", (campaign_id, user_id_to_remove))
            if cursor.fetchone():
                return jsonify({"error": "Cannot remove the owner of the campaign"}), 400
            
            cursor.execute("DELETE FROM campaign_members WHERE campaign_id = %s AND user_id = %s", (campaign_id, user_id_to_remove))
        
        return jsonify({"message": "User successfully removed from campaign"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()