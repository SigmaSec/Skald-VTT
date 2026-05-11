import boto3
import uuid
from flask import Blueprint, jsonify, request, Response
from botocore.exceptions import ClientError

images_bp = Blueprint('images', __name__)

S3_BUCKET = 'skald-frontend-somehowtaken'
S3_REGION = 'us-east-1'
ALLOWED_EXTENTSIONS = {'png', 'jpg', 'jpeg', 'webp'}
MAX_FILE_SIZE = 10 * 1024 * 1024 #Equals 10MB

s3_client = boto3.client('s3', region_name=S3_REGION)

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENTSIONS

@images_bp.route('/upload', methods=['POST'])
def upload_image():
    if 'file' not in request.files:
        return jsonify({"error": "No file provided"}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No file selected"}), 400
    if not allowed_file(file.filename):
        return jsonify({"error": "File type not allowed"}), 400
    file.seek(0, 2)
    file_size = file.tell()
    file.seek(0)
    if file_size > MAX_FILE_SIZE:
        return jsonify({"error": "File too large. Max 10MB"}), 400
    extension = file.filename.rsplit('.', 1)[1].lower()
    unique_filename = f"uploads/{uuid.uuid4()}.{extension}" ##FIX THIS - UNTIL WE GET THE UUID FROM AWS IT WILL DO NOTHING, I think?
    try:
        s3_client.upload_fileobj(
            file, S3_BUCKET, unique_filename,
            ExtraArgs={'ContentType': file.content_type}
        )
        file_url = f"https://{S3_BUCKET}.s3.{S3_REGION}.amazonaws.com/{unique_filename}"
        return jsonify({"message": "Upload successful", "url":file_url}), 200
    except ClientError as e:
            return jsonify({"error": "Upload failed", "details":str(e)}), 500
    
@images_bp.route('/uploads', methods=['GET'])
def list_images():
    try:
        response = s3_client.list_objects_v2(Bucket=S3_BUCKET, Prefix='uploads/')
        images = []
        if 'Contents' in response:
            for obj in response['Contents']:
                url = f"https://{S3_BUCKET}.s3.{S3_REGION}.amazonaws.com/{obj['Key']}"
                images.append({"filename": obj['Key'], "url": url, "size": obj['Size']})
            return jsonify({"images": images}), 200
    except ClientError as e:
          return jsonify({"error": "Failed to list images", "details": str(e)}), 500
    
@images_bp.route('/uploads/<path:filename>', methods=['GET'])
#@requires_token (maybe technically could be added so that people can't use this as a free image hosting service)
def get_image(filename):
    try:
        image_file = s3_client.get_object(Bucket=S3_BUCKET, Key=f"uploads/{filename}")
        image_bytes = image_file['Body'].read()
        content_type = image_file.get('ContentType', 'application/octet-stream')
        return Response(image_bytes, mimetype=content_type)
    except ClientError as e:
        error_code = e.response.get('Error', {}).get('Code')
        if error_code in ('404', 'NoSuchKey', 'NotFound'):
            return jsonify({"error": "Image not found"}), 404
        else:
            return jsonify({"error": "Failed to retrieve image", "details": str(e)}), 500

# Commenting this out because we don't need to be exposing the delete method lol
# @images_bp.route('/uploads/<path:filename>', methods=['DELETE'])
# def delete_image(filename):
#     try:
#         s3_client.delete_object(Bucket=S3_BUCKET, Key=f"uploads/{filename}")
#         return jsonify({"message": "Image delete successfully"}), 200
#     except ClientError as e:
#         return jsonify({"error": "Deletion failed","details": str(e)}), 500

def upload_image_local(file):
    if not file:
        return jsonify({"error": "No file provided"}), 400
    
    if file.filename == '':
        return jsonify({"error": "No file selected"}), 400
    
    if not allowed_file(file.filename):
        return jsonify({"error": "File type not allowed"}), 400
    
    file.seek(0, 2)
    file_size = file.tell()
    file.seek(0)
    
    if file_size > MAX_FILE_SIZE:
        return jsonify({"error": "File too large. Max 10MB"}), 400
    
    extension = file.filename.rsplit('.', 1)[1].lower()
    unique_filename = f"{uuid.uuid4()}.{extension}" ##FIX THIS - UNTIL WE GET THE UUID FROM AWS IT WILL DO NOTHING, I think?
    file_path = f"uploads/{unique_filename}"
    try:
        s3_client.upload_fileobj(
            file, S3_BUCKET, file_path,
            ExtraArgs={'ContentType': file.content_type}
        )

        return jsonify({"message": "Upload successful", "url":unique_filename}), 200
    except ClientError as e:
        return jsonify({"error": "Upload failed", "details":str(e)}), 500