import pymysql
import os
import random
from flask import Blueprint, jsonify, request, g

from .token import requires_token

dice_bp = Blueprint('dice', __name__)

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

@dice_bp.route('/api/roll', methods=['GET'])
@requires_token
def roll_api():
	sides = min(max( int(request.args.get('sides')), 1 ), 128) # Limit because of 255 varchar limit :)
	roll_count = min(max( int(request.args.get('roll_count')), 1 ), 32) # :))
	campaign_id = request.args.get('campaign_id')
	user_id = g.user["user_id"]

	if campaign_id is None:
		return jsonify({"error": "Missing campaign_id parameter"}), 400
	
	conn = get_db()

	with conn.cursor() as cursor:
		cursor.execute("""
				 SELECT c.campaign_id
				   FROM campaigns c
				 INNER 
				   JOIN campaign_members cm
				     ON c.campaign_id = cm.campaign_id
				  WHERE c.campaign_id = %s
				    AND cm.user_id = %s
				 """, (campaign_id, user_id))
		campaign = cursor.fetchone()

	if not campaign:
		return jsonify({"error": "Unauthorized"}), 401

	if roll_count <= 0 or sides <= 0:
		return jsonify({"error": "Sides and roll_count must be positive integers"}), 400

	total = 0
	roll_list = []

	for _ in range(roll_count):
		roll_result = random.randint(1, int(sides))
		total += roll_result
		roll_list.append(roll_result)

	result = jsonify({
		"rolls": roll_list,
		"disadvantage": min(roll_list),
		"advantage": max(roll_list),
		"total": total
	})

	try:	
		with conn.cursor() as cursor:
			cursor.execute("""
				UPDATE campaigns
				   SET last_dice_roll_result = %s
				 WHERE campaign_id = %s
			""", (result.get_data(as_text=True), campaign_id))
	finally:
		conn.close()
	
	return result
