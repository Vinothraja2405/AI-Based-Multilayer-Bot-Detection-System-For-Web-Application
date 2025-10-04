import os
import jwt
import datetime
import bcrypt
import smtplib
from email.mime.text import MIMEText
from fastapi import FastAPI, HTTPException, Depends, Header, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
from xgboost import XGBClassifier
import numpy as np
from bson import ObjectId
from typing import Optional, Union

# ---------------------------
# Load environment variables
# ---------------------------
load_dotenv()
MONGO_URL = os.getenv("MONGO_URL")
JWT_SECRET = os.getenv("JWT_SECRET")
MODEL_PATH = "bot_xgb_model.json"

# New SMTP config for password reset (MOCK/EXAMPLE - REPLACE WITH REAL CREDENTIALS)
SMTP_SERVER = os.getenv("SMTP_SERVER", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", 587))
# IMPORTANT: Use an App Password for Gmail, not your main password
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "your_email@example.com") 
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "your_app_password") 

# Rate Limit Config (Necessary for the /collect route)
RATE_LIMIT_REQUESTS = 30 # Max requests
RATE_LIMIT_PERIOD_SECONDS = 60 # Per minute

if not MONGO_URL or not JWT_SECRET:
    raise RuntimeError("Missing MONGO_URL or JWT_SECRET environment variables. Check .env file.")

client = AsyncIOMotorClient(MONGO_URL)
db = client["bot_detection"]

# Load XGBoost model
model = XGBClassifier()
if os.path.exists(MODEL_PATH):
    model.load_model(MODEL_PATH)
else:
    raise RuntimeError("Model file not found. Run `python train_model.py` first.")

# ---------------------------
# FastAPI app setup
# ---------------------------
app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------
# Pydantic Models
# ---------------------------
# ... (Keep all existing Pydantic models: HumanRegisterWithFeatures, HumanLoginWithFeatures, 
# BotRegister, BotAction, BotRenewal, BehaviorData, DetectionResult) ...

class HumanRegisterWithFeatures(BaseModel):
    username: str
    email: str
    password: str
    session_id: str
    webdriver: int
    plugins: int
    mouse_entropy: float
    mouse_velocity_var: float
    typing_jitter: float
    clicks: int
    scrolls: int
    touches: int
    idle_mean: float
    api_key_valid: int

class HumanLoginWithFeatures(BaseModel):
    email: str
    password: str
    session_id: str
    webdriver: int
    plugins: int
    mouse_entropy: float
    mouse_velocity_var: float
    typing_jitter: float
    clicks: int
    scrolls: int
    touches: int
    idle_mean: float
    api_key_valid: int

class BotRegister(BaseModel):
    bot_name: str

class BotAction(BaseModel):
    action_type: str
    data: dict

class BotRenewal(BaseModel):
    bot_id: str
    email: str
    password: str

class BehaviorData(BaseModel):
    session_id: str
    webdriver: int
    plugins: int
    mouse_entropy: float
    mouse_velocity_var: float
    typing_jitter: float
    clicks: int
    scrolls: int
    touches: int
    idle_mean: float
    api_key_valid: int
    
class ForgotPasswordRequest(BaseModel):
    email: str

# --- NEW MODEL FOR RESET PASSWORD ---
class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str
# ------------------------------------

class DetectionResult(BaseModel):
    session_id: str
    classification_label: str
    timestamp: datetime.datetime
    bot_id: Optional[str] = None

class DetectionSummaryItem(BaseModel):
    label: str
    count: int


# ---------------------------
# JWT Helpers
# ---------------------------
# ... (Keep all existing JWT helper functions: verify_jwt, optional_verify_bot_token, check_bot_token_manually) ...

async def verify_jwt(authorization: str = Header(...)):
    """Verify human JWT token"""
    try:
        token = authorization.replace("Bearer ", "")
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        if payload.get("is_trusted_bot"):
            raise HTTPException(status_code=401, detail="Invalid token type.")
        user = await db.users.find_one({"_id": ObjectId(payload.get("user_id"))})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def optional_verify_bot_token(authorization: Optional[str] = Header(None)):
    """Optional bot JWT verification; returns bot dict or None. This raises 401 on failure (for blocking routes like /bot-action)"""
    if not authorization:
        return None
    try:
        token = authorization.replace("Bearer ", "")
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        if not payload.get("is_trusted_bot"):
            raise HTTPException(status_code=401, detail="Invalid token for a bot")
        bot = await db.bots.find_one({"_id": ObjectId(payload.get("bot_id")), "bot_token": token})
        if not bot:
            raise HTTPException(status_code=401, detail="Bot not found or token revoked")
        return bot
    except jwt.InvalidTokenError:
        # Keep original blocking behavior for /bot-action
        raise HTTPException(status_code=401, detail="Invalid token Untrusted bot")

async def check_bot_token_manually(authorization: Optional[str] = Header(None)) -> Union[dict, str, None]:
    """
    Check bot token status for /collect route. Returns bot dict, or a status string on failure, or None.
    This avoids raising 401 so /collect can log the failure.
    """
    if not authorization:
        return None # No token provided

    try:
        token = authorization.replace("Bearer ", "")
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        
        # If it's not marked as a trusted bot token, let the flow continue to behavioral classification (return None)
        if not payload.get("is_trusted_bot"):
            return None 

        bot = await db.bots.find_one({"_id": ObjectId(payload.get("bot_id")), "bot_token": token})
        if not bot:
            return "TOKEN_REVOKED" # Valid payload, but token revoked/bot deleted
        
        # Valid trusted bot
        return bot
        
    except jwt.InvalidTokenError:
        return "INVALID_JWT" # Malformed/Expired token


# ---------------------------
# Helper functions
# ---------------------------
CLASSIFICATION_LABELS = {0: "Human", 1: "Malicious Bot", 2: "Trusted Bot", 3: "Invalid Token"}

def send_password_reset_email(email: str, reset_token: str):
    """
    SMTP implementation for sending a password reset email.
    
    NOTE: The frontend link below must match your React router setup.
    We assume the frontend is running on http://localhost:3000 and has a /reset-password route.
    """
    # 💥 CRITICAL CHANGE: Point the link to the correct FRONTEND path
    reset_link = f"http://localhost:3000/reset-password?token={reset_token}" 
    
    msg = MIMEText(f"Click the link to reset your password: {reset_link}\n\nThis link expires in 1 hour.")
    msg['Subject'] = 'Password Reset Request'
    msg['From'] = SMTP_USERNAME
    msg['To'] = email

    try:
        if "example.com" in SMTP_USERNAME or "your_app_password" in SMTP_PASSWORD:
            print(f"\n--- MOCK EMAIL SENT (Credentials not configured) ---")
            print(f"To: {email}")
            print(f"Subject: Password Reset Request")
            print(f"Body: Click the link to reset your password: {reset_link}")
            print(f"--- MOCK EMAIL END ---\n")
            return True
        
        with smtplib.SMTP(SMTP_SERVER, SMTP_PORT) as server:
            server.starttls()
            server.login(SMTP_USERNAME, SMTP_PASSWORD)
            server.sendmail(SMTP_USERNAME, email, msg.as_string())
        print(f"✅ Real email successfully sent to {email}")
        return True
    except Exception as e:
        print(f"❌ Failed to send email to {email}. Error: {e}")
        return False


def classify_and_block(data: BehaviorData):
    features = np.array([
        data.webdriver, data.plugins, data.mouse_entropy,
        data.mouse_velocity_var, data.typing_jitter, data.clicks,
        data.scrolls, data.touches, data.idle_mean, data.api_key_valid
    ]).reshape(1, -1)
    prediction = model.predict(features)[0]
    label_map = {0: "Human", 1: "Malicious Bot", 2: "Trusted Bot"}
    label = label_map.get(prediction, "Unknown")
    if label == "Malicious Bot":
        raise HTTPException(status_code=400, detail="Bot-like behavior detected.")
    return label

def get_classification_integer(data_dict: dict):
    features = np.array([
        data_dict['webdriver'], data_dict['plugins'], data_dict['mouse_entropy'],
        data_dict['mouse_velocity_var'], data_dict['typing_jitter'], data_dict['clicks'],
        data_dict['scrolls'], data_dict['touches'], data_dict['idle_mean'], data_dict['api_key_valid']
    ]).reshape(1, -1)
    return int(model.predict(features)[0])

# ---------------------------
# Routes
# ---------------------------
@app.post("/register/human")
async def register_human(data: HumanRegisterWithFeatures):
    classification = classify_and_block(data)
    existing_user = await db.users.find_one({"email": data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    hashed_password = bcrypt.hashpw(data.password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    user = {"username": data.username, "email": data.email, "password": hashed_password}
    await db.users.insert_one(user)
    await db.sessions.update_one(
        {"session_id": data.session_id},
        {"$set": {"classification": classification, "features": data.dict()}},
        upsert=True
    )
    return {"message": "Human user registered successfully"}

@app.post("/login/human")
async def login_human(data: HumanLoginWithFeatures):
    classification = classify_and_block(data)
    user = await db.users.find_one({"email": data.email})
    if not user or not bcrypt.checkpw(data.password.encode('utf-8'), user["password"].encode('utf-8')):
        raise HTTPException(status_code=400, detail="Invalid credentials")
    await db.users.update_one({"_id": user["_id"]}, {"$set": {"current_session_id": data.session_id}})
    await db.sessions.update_one(
        {"session_id": data.session_id},
        {"$set": {"classification": classification, "features": data.dict()}},
        upsert=True
    )
    token = jwt.encode(
        {"user_id": str(user["_id"]), "exp": datetime.datetime.utcnow() + datetime.timedelta(days=1)},
        JWT_SECRET,
        algorithm="HS256"
    )
    await db.users.update_one({"_id": user["_id"]}, {"$set": {"login_token": token}})
    return {"message": "Login successful", "token": token}

@app.post("/forgot-password")
async def forgot_password(data: ForgotPasswordRequest):
    user = await db.users.find_one({"email": data.email})

    if user:
        # 1. Generate a secure, short-lived reset token
        reset_token = jwt.encode(
            {"user_id": str(user["_id"]), "exp": datetime.datetime.utcnow() + datetime.timedelta(hours=1)}, # 1 hour expiry
            JWT_SECRET,
            algorithm="HS256"
        )
        
        # 2. Send the email with the reset link
        send_password_reset_email(data.email, reset_token)
        
    return {"message": "If a matching account was found, a password reset link has been sent to the email address."}

# --- NEW ROUTE TO HANDLE PASSWORD RESET ---
@app.post("/reset-password")
async def reset_password(data: ResetPasswordRequest):
    try:
        # 1. Decode and verify the token
        payload = jwt.decode(data.token, JWT_SECRET, algorithms=["HS256"])
        user_id = payload.get("user_id")

        if not user_id:
            raise HTTPException(status_code=400, detail="Invalid or expired reset token.")

        # 2. Find the user
        user = await db.users.find_one({"_id": ObjectId(user_id)})
        if not user:
            raise HTTPException(status_code=404, detail="User not found.")

        # 3. Hash the new password
        hashed_password = bcrypt.hashpw(data.new_password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
        
        # 4. Update the password in the database
        await db.users.update_one(
            {"_id": ObjectId(user_id)},
            {"$set": {"password": hashed_password}}
        )

        return {"message": "Password updated successfully. You can now log in with your new password."}

    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=400, detail="The password reset link has expired.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=400, detail="Invalid reset token.")
    except Exception as e:
        # Catch other errors like invalid ObjectId format
        print(f"Reset password error: {e}")
        raise HTTPException(status_code=500, detail="An error occurred during password reset.")
# ----------------------------------------

@app.get("/my-bots")
async def get_my_bots(user: dict = Depends(verify_jwt)):
# ... (rest of the /my-bots route) ...
    bots_cursor = db.bots.find({"owner_id": str(user["_id"])})
    bots = []
    async for bot in bots_cursor:
        bots.append({
            "_id": str(bot["_id"]),
            "bot_name": bot["bot_name"],
            "bot_token": bot["bot_token"]
        })
    return {"bots": bots}

@app.post("/register/bot")
async def register_bot(data: BotRegister, user: dict = Depends(verify_jwt)):
# ... (rest of the /register/bot route) ...
    
    # 💥 CRITICAL CHANGE: Check for existing bot name
    existing_bot = await db.bots.find_one({"bot_name": data.bot_name})
    if existing_bot:
        # Check if the existing bot is owned by the current user
        if existing_bot["owner_id"] == str(user["_id"]):
             raise HTTPException(status_code=400, detail=f"You already own a bot named '{data.bot_name}'.")
        else:
             # Disallow global duplicate bot names
             raise HTTPException(status_code=400, detail=f"A bot named '{data.bot_name}' is already registered by another user.")
    # -----------------------------------------------
    
    bot_info = {"bot_name": data.bot_name, "owner_id": str(user["_id"])}
    result = await db.bots.insert_one(bot_info)
    bot_id = str(result.inserted_id)
    bot_token = jwt.encode(
        {"bot_id": bot_id, "owner_id": str(user["_id"]), "is_trusted_bot": True,
         "exp": datetime.datetime.utcnow() + datetime.timedelta(days=90)},
        JWT_SECRET, algorithm="HS256"
    )
    await db.bots.update_one({"_id": ObjectId(bot_id)}, {"$set": {"bot_token": bot_token}})
    return {"message": "Trusted bot registered", "bot_id": bot_id, "owner_email": user["email"], "bot_token": bot_token}

@app.delete("/delete/bot/{bot_id}")
async def delete_bot(bot_id: str, user: dict = Depends(verify_jwt)):
# ... (rest of the /delete/bot route) ...
    bot = await db.bots.find_one({"_id": ObjectId(bot_id), "owner_id": str(user["_id"])})
    if not bot:
        raise HTTPException(status_code=404, detail="Bot not found or you are not the owner")
    await db.bots.delete_one({"_id": ObjectId(bot_id)})
    return {"message": "Bot deleted successfully"}

@app.post("/renew/bot_token_with_password")
async def renew_bot_token_with_password(data: BotRenewal, user: dict = Depends(verify_jwt)):
# ... (rest of the /renew/bot_token_with_password route) ...
    human = await db.users.find_one({"email": data.email})
    if not human or not bcrypt.checkpw(data.password.encode('utf-8'), human["password"].encode('utf-8')):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    bot = await db.bots.find_one({"_id": ObjectId(data.bot_id), "owner_id": str(human["_id"])})
    if not bot:
        raise HTTPException(status_code=404, detail="Bot not found or you are not the owner")
    new_bot_token = jwt.encode(
        {"bot_id": str(bot["_id"]), "owner_id": str(user["_id"]), "is_trusted_bot": True,
         "exp": datetime.datetime.utcnow() + datetime.timedelta(days=90)},
        JWT_SECRET, algorithm="HS256"
    )
    await db.bots.update_one({"_id": ObjectId(data.bot_id)}, {"$set": {"bot_token": new_bot_token}})
    return {"message": "Bot token renewed successfully", "bot_id": data.bot_id, "new_token": new_bot_token}

@app.post("/bot-action")
async def trusted_bot_action(data: BotAction, bot: dict = Depends(optional_verify_bot_token)):
# ... (rest of the /bot-action route) ...
    # The optional_verify_bot_token dependency will raise 401 if a token is present but invalid/expired/revoked
    if not bot:
        raise HTTPException(status_code=401, detail="Bot authentication required")
    print(f"✅ Trusted bot '{bot['bot_name']}' performing '{data.action_type}'")
    return {"message": f"Action '{data.action_type}' completed successfully by bot '{bot['bot_name']}'."}

@app.post("/collect")
async def collect_behavior_data(data: BehaviorData, token_status: Optional[Union[dict, str]] = Depends(check_bot_token_manually)):
# ... (rest of the /collect route) ...
    timestamp = datetime.datetime.utcnow()
    user_id = None
    bot_id = None
    classification = 0 # Default classification

    if isinstance(token_status, dict):
        # Case 1: Valid Trusted Bot
        bot = token_status
        classification = 2
        user_id = str(bot['owner_id'])
        bot_id = str(bot['_id'])
        
        # 💥 CRITICAL CHANGE: Implement Rate Limiting Check for Trusted Bots
        
        # 1. Check current rate limit window
        rate_limit_window = datetime.datetime.utcnow() - datetime.timedelta(seconds=RATE_LIMIT_PERIOD_SECONDS)
        
        # 2. Count requests made by this bot within the window
        request_count = await db.rate_limits.count_documents({
            "bot_id": bot_id,
            "timestamp": {"$gte": rate_limit_window}
        })
        
        if request_count >= RATE_LIMIT_REQUESTS:
            print(f"❌ Rate limit exceeded for trusted bot '{bot['bot_name']}' ({request_count} requests in {RATE_LIMIT_PERIOD_SECONDS}s)")
            # Return a 429 status code for rate limiting
            raise HTTPException(
                status_code=429, 
                detail=f"Rate limit exceeded: Max {RATE_LIMIT_REQUESTS} requests per {RATE_LIMIT_PERIOD_SECONDS} seconds."
            )

        # 3. Log the current request for rate limiting purposes
        await db.rate_limits.insert_one({
            "bot_id": bot_id,
            "timestamp": timestamp
        })

        print(f"✅ Trusted bot '{bot['bot_name']}' sent data for session {data.session_id}")
        
    elif token_status == "INVALID_JWT" or token_status == "TOKEN_REVOKED":
        # Case 2: Invalid Token
        classification = 3
        print(f"❌ Invalid token/revoked token for session {data.session_id}")
    else:
        # Case 3: Human or Malicious Bot
        classification = get_classification_integer(data.model_dump())
        if classification == 1:
            print(f"❌ Untrusted/Malicious Bot detected for session {data.session_id}")
        else:
            print(f"🟢 Human session {data.session_id}")

    # Store detection record (only if not rate limited)
    detection_record = {
        "session_id": data.session_id,
        "user_id": user_id,
        "bot_id": bot_id,
        "classification": classification,
        "timestamp": timestamp,
        "features": data.model_dump()
    }
    await db.detections.insert_one(detection_record)

    return {"message": "Data collected and classified.", "classification": classification}
    
@app.get("/detections", response_model=list[DetectionResult])
async def get_detection_history(current_user: dict = Depends(verify_jwt)):
# ... (rest of the /detections route) ...
    records_cursor = db.detections.find().sort("timestamp", -1).limit(100)
    results = []
    async for record in records_cursor:
        results.append({
            "session_id": record["session_id"],
            "classification_label": CLASSIFICATION_LABELS.get(record["classification"], "Unknown"),
            "timestamp": record["timestamp"],
            "bot_id": str(record["bot_id"]) if record["bot_id"] else None
        })
    return results

@app.get("/detection-summary", response_model=list[DetectionSummaryItem])
async def get_detection_summary(current_user: dict = Depends(verify_jwt)):
    """
    Returns a count of classifications (Human, Malicious Bot, Trusted Bot, Invalid Token)
    for the current user's associated detection records from the last 24 hours.
    """
    time_24_hours_ago = datetime.datetime.utcnow() - datetime.timedelta(hours=24)
    
    # Use the string ID from the dependency
    user_id_str = current_user["_id"]

    pipeline = [
        {
            "$match": {
                # Filter by records associated with the user OR their bots
                "$or": [
                    {"user_id": user_id_str},
                    # Note: We filter for all records in the last 24h as per the original detection list, 
                    # but typically, a dashboard shows *all* activity being monitored.
                    # For simplicity, we stick to the last 24h as requested by the frontend, 
                    # assuming a small-scale app.
                    {"timestamp": {"$gte": time_24_hours_ago}},
                ]
            }
        },
        {
            "$group": {
                "_id": "$classification",
                "count": {"$sum": 1}
            }
        },
        {
            "$project": {
                "label": {
                    "$switch": {
                        "branches": [
                            {"case": {"$eq": ["$_id", 0]}, "then": "Human"},
                            {"case": {"$eq": ["$_id", 1]}, "then": "Malicious Bot"},
                            {"case": {"$eq": ["$_id", 2]}, "then": "Trusted Bot"},
                            {"case": {"$eq": ["$_id", 3]}, "then": "Invalid Token"}
                        ],
                        "default": "Unknown"
                    }
                },
                "count": 1,
                "_id": 0
            }
        }
    ]

    summary = await db.detections.aggregate(pipeline).to_list(length=None)
    
    # Ensure all labels are present, even if count is 0
    default_summary = {
        "Human": 0,
        "Malicious Bot": 0,
        "Trusted Bot": 0,
        "Invalid Token": 0
    }

    # Overwrite defaults with actual counts
    for item in summary:
        default_summary[item['label']] = item['count']

    # Convert back to the desired list format
    final_summary = [
        {"label": k, "count": v} for k, v in default_summary.items()
    ]
    
    return final_summary