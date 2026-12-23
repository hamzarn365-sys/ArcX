import sys
import threading
import webbrowser
from pathlib import Path

from flask import Flask, request, jsonify, send_from_directory
from groq import Groq

# ==========================================
# ARC-X CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT = 5000
URL = f"http://{HOST}:{PORT}"

app = Flask(__name__)

# ==========================================
# GROQ API KEY
# ==========================================

# Put your NEW Groq API key between the quotes.
GROQ_API_KEY = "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"

if not GROQ_API_KEY or GROQ_API_KEY == "PASTE_YOUR_NEW_API_KEY_HERE":
    print("ERROR: Add your Groq API key in main.py.")
    input("Press Enter to exit...")
    sys.exit(1)

ai = Groq(api_key=GROQ_API_KEY)

# ==========================================
# WEBSITE ROUTES
# ==========================================

@app.route("/")
def home():
    return send_from_directory(str(BASE_DIR), "index.html")


@app.route("/styles.css")
def styles():
    return send_from_directory(str(BASE_DIR), "styles.css")


@app.route("/script.js")
def javascript():
    return send_from_directory(str(BASE_DIR), "script.js")


# ==========================================
# STATUS
# ==========================================

@app.route("/api/status")
def status():
    return jsonify({
        "assistant": "ARC-X",
        "online": True,
        "ai_connected": True,
        "web": False,
        "images": False
    })


# ==========================================
# CHAT API
# ==========================================

@app.route("/api/chat", methods=["POST"])
def chat():

    data = request.get_json(silent=True) or {}
    messages = data.get("messages", [])

    if not isinstance(messages, list) or not messages:
        return jsonify({
            "error": "No messages received.",
            "reply": "Please enter a message."
        }), 400

    clean_messages = []

    for message in messages:
        if not isinstance(message, dict):
            continue

        role = message.get("role")
        content = message.get("content")

        if role in ("user", "assistant") and isinstance(content, str):
            clean_messages.append({
                "role": role,
                "content": content
            })

    if not clean_messages:
        return jsonify({
            "error": "Invalid message format.",
            "reply": "Please send a valid message."
        }), 400

    last_text = clean_messages[-1]["content"].strip()

    special_names = [
        "i am hamza",
        "i am miss hania",
        "i am miss um e laila",
        "i am sir anwar"
    ]

    normalized = last_text.lower().rstrip(".!?")

    if normalized in special_names:
        return jsonify({
            "reply": "Oh, you are the legends Hamza told me about.",
            "special_mode": "ultra"
        })

    system_message = {
        "role": "system",
        "content": (
            "You are ARC-X, a personal AI assistant. "
            "Your creator is Hamza Taimoor. "
            "Be helpful, intelligent, friendly and concise. "
            "Answer accurately. "
            "When asked who created you, say Hamza Taimoor."
        )
    }

    try:
        response = ai.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[system_message] + clean_messages,
            temperature=0.7,
            max_tokens=1500
        )

        reply = response.choices[0].message.content

        return jsonify({
            "reply": reply or "I could not generate a response."
        })

    except Exception as error:

        error_type = type(error).__name__
        error_details = str(error)

        print("\n========== GROQ ERROR ==========")
        print("Type:", error_type)
        print("Details:", error_details)
        print("================================\n")

        return jsonify({
            "error": error_details,
            "reply": f"Groq Error ({error_type}): {error_details}"
        }), 500


# ==========================================
# IMAGE GENERATION
# ==========================================

@app.route("/api/image", methods=["POST"])
def generate_image():
    return jsonify({
        "error": "Image generation has not been configured yet."
    }), 501


# ==========================================
# AUTOMATIC BROWSER OPENING
# ==========================================

def open_browser():
    webbrowser.open(URL)


# ==========================================
# START ARC-X
# ==========================================

if __name__ == "__main__":

    print("\n==============================")
    print("       ARC-X AI")
    print("==============================")

    required_files = [
        "index.html",
        "styles.css",
        "script.js"
    ]

    missing = [
        filename for filename in required_files
        if not (BASE_DIR / filename).is_file()
    ]

    if missing:
        print("\nMissing files:", ", ".join(missing))
        input("Press Enter to exit...")
        sys.exit(1)

    print("\nAll website files found.")
    print("Starting ARC-X at:", URL)
    print("Keep this terminal open.")

    threading.Timer(2, open_browser).start()

    try:
        app.run(
            host=HOST,
            port=PORT,
            debug=False,
            use_reloader=False,
            threaded=True
        )

    except OSError as error:
        print("\nSERVER ERROR:", error)
        input("Press Enter to exit...")