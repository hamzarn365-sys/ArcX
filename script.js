import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    addDoc,
    getDocs,
    query,
    orderBy,
    limit,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// ========================================
// FIREBASE CONFIGURATION
// ========================================

const firebaseConfig = {
    apiKey: "YOUR_FIREBASE_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    appId: "YOUR_FIREBASE_APP_ID"
};

const firebaseReady = !Object.values(firebaseConfig)
    .some(value => value.includes("YOUR_"));

let auth = null;
let db = null;

if (firebaseReady) {
    const firebaseApp = initializeApp(firebaseConfig);
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);
}

// ========================================
// GLOBAL VARIABLES
// ========================================

const $ = id => document.getElementById(id);

let currentUser = null;
let guestSession = false;
let mode = "fun";
let channel = "type";
let webSearch = false;
let isRegister = false;
let chatHistory = [];
let recognition = null;
let listening = false;

const MEMORY_KEY = "arcx_guest_memory";

// ========================================
// NOTIFICATIONS
// ========================================

function toast(message) {
    const element = $("toast");
    if (!element) {
        console.log(message);
        return;
    }

    element.textContent = message;
    element.classList.add("show");

    setTimeout(() => {
        element.classList.remove("show");
    }, 3000);
}

function authMessage(message) {
    $("authMessage").textContent = message;
}

// ========================================
// AUTHENTICATION
// ========================================

function showApp(user = null, guest = false) {
    currentUser = user;
    guestSession = guest;

    $("authScreen").classList.add("hidden");
    $("appScreen").classList.remove("hidden");

    $("userLabel").textContent = guest
        ? "GUEST SESSION"
        : (user.displayName || user.email || "SIGNED IN").toUpperCase();

    $("memoryLabel").textContent = guest
        ? "Guest memory saved on this device."
        : "Your private cloud memory is active.";

    $("profileMemory").textContent = guest ? "LOCAL" : "CLOUD";

    if (guest) {
        try {
            chatHistory = JSON.parse(
                localStorage.getItem(MEMORY_KEY) || "[]"
            );
        } catch {
            chatHistory = [];
        }

        renderHistory();
    } else {
        loadCloudMemory();
    }

    checkStatus();
}

function showAuth() {
    $("appScreen").classList.add("hidden");
    $("authScreen").classList.remove("hidden");
}

$("loginTab").addEventListener("click", () => {
    isRegister = false;
    $("loginTab").classList.add("active");
    $("registerTab").classList.remove("active");
    $("emailSubmit").textContent = "SIGN IN";
    authMessage("");
});

$("registerTab").addEventListener("click", () => {
    isRegister = true;
    $("registerTab").classList.add("active");
    $("loginTab").classList.remove("active");
    $("emailSubmit").textContent = "CREATE ACCOUNT";
    authMessage("");
});

$("emailForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!auth) {
        return authMessage("Configure Firebase in script.js first.");
    }

    const email = $("email").value.trim();
    const password = $("password").value;

    try {
        const result = isRegister
            ? await createUserWithEmailAndPassword(auth, email, password)
            : await signInWithEmailAndPassword(auth, email, password);

        showApp(result.user);
    } catch (error) {
        authMessage(error.message);
    }
});

$("googleBtn").addEventListener("click", async () => {
    if (!auth) {
        return authMessage("Configure Firebase in script.js first.");
    }

    try {
        const provider = new GoogleAuthProvider();
        const result = await signInWithPopup(auth, provider);
        showApp(result.user);
    } catch (error) {
        authMessage(error.message);
    }
});

$("guestBtn").addEventListener("click", () => {
    showApp(null, true);
});

$("signOutBtn").addEventListener("click", async () => {
    try {
        if (currentUser && auth) {
            await signOut(auth);
        }

        currentUser = null;
        guestSession = false;
        chatHistory = [];
        showAuth();
    } catch (error) {
        toast(error.message);
    }
});

if (auth) {
    onAuthStateChanged(auth, user => {
        if (user && !guestSession) {
            showApp(user);
        }
    });
}

// ========================================
// MEMORY SYSTEM
// ========================================

async function saveCloudMessage(role, content) {
    if (!db || !currentUser) return;

    try {
        await addDoc(
            collection(db, "users", currentUser.uid, "messages"),
            {
                role,
                content,
                createdAt: serverTimestamp()
            }
        );
    } catch (error) {
        console.error("Memory error:", error);
        toast("Cloud memory could not be saved.");
    }
}

async function loadCloudMemory() {
    if (!db || !currentUser) return;

    try {
        const messagesQuery = query(
            collection(db, "users", currentUser.uid, "messages"),
            orderBy("createdAt", "desc"),
            limit(40)
        );

        const snapshot = await getDocs(messagesQuery);

        chatHistory = snapshot.docs
            .map(doc => doc.data())
            .reverse()
            .map(item => ({
                role: item.role,
                content: item.content
            }));

        renderHistory();
    } catch (error) {
        console.error("Cloud memory error:", error);
        toast("Cloud memory unavailable. Check Firestore rules.");
    }
}

function saveMessage(role, content) {
    chatHistory.push({ role, content });
    chatHistory = chatHistory.slice(-40);

    if (guestSession) {
        localStorage.setItem(MEMORY_KEY, JSON.stringify(chatHistory));
    } else if (currentUser) {
        saveCloudMessage(role, content);
    }
}

// ========================================
// CHAT DISPLAY
// ========================================

function addMessage(role, content, save = true) {
    const log = $("chatLog");
    const wrapper = document.createElement("div");

    wrapper.className = role === "user"
        ? "message user-message"
        : "message assistant-message";

    const heading = document.createElement("b");
    heading.textContent = role === "user" ? "YOU" : "ARC-X";

    const paragraph = document.createElement("p");
    paragraph.textContent = content;

    wrapper.append(heading, paragraph);
    log.append(wrapper);
    log.scrollTop = log.scrollHeight;

    if (save) {
        saveMessage(role, content);
    }
}

function renderHistory() {
    const log = $("chatLog");
    log.innerHTML = "";

    if (chatHistory.length === 0) {
        addMessage(
            "assistant",
            "Systems online. I am ARC-X, created by Hamza Taimoor. How can I help?",
            false
        );
        return;
    }

    chatHistory.forEach(item => {
        addMessage(item.role, item.content, false);
    });

    log.scrollTop = log.scrollHeight;
}

// ========================================
// API STATUS
// ========================================

async function checkStatus() {
    try {
        const response = await fetch("/api/status");
        if (!response.ok) throw new Error("Status request failed");

        const data = await response.json();

        $("aiStatus").textContent =
            data.ai_connected ? "ONLINE" : "OFFLINE";

        $("webStatus").textContent =
            data.web ? "READY" : "NOT SET";

        $("imageStatus").textContent =
            data.images ? "READY" : "NOT SET";

    } catch (error) {
        console.error(error);

        $("aiStatus").textContent = "OFFLINE";
        $("webStatus").textContent = "OFFLINE";
        $("imageStatus").textContent = "OFFLINE";
    }
}

// ========================================
// MODES
// ========================================

function setMode(nextMode) {
    mode = nextMode;

    document.body.classList.remove("extreme", "ultra");

    if (mode === "extreme") {
        document.body.classList.add("extreme");
    }

    if (mode === "ultra") {
        document.body.classList.add("ultra");
    }

    document.querySelectorAll(".mode-btn").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.mode === mode
        );
    });

    $("profileMode").textContent = mode.toUpperCase();
    $("coreMode").textContent = mode.toUpperCase() + " / ACTIVE";

    $("modeNote").textContent = {
        fun: "CYAN CORE · NORMAL OPERATION",
        extreme: "RED CORE · HIGH ENERGY",
        ultra: "PURPLE CORE · ULTRA PRO MAX"
    }[mode];
}

document.querySelectorAll(".mode-btn").forEach(button => {
    button.addEventListener("click", () => {
        setMode(button.dataset.mode);
    });
});

// ========================================
// SPECIAL NAME RECOGNITION
// ========================================

function isLegend(text) {
    const normalized = text
        .toLowerCase()
        .trim()
        .replace(/[.!?]+$/, "")
        .replace(/\s+/g, " ");

    return [
        "i am hamza",
        "i am miss hania",
        "i am miss um e laila",
        "i am sir anwar"
    ].includes(normalized);
}

// ========================================
// SEND MESSAGE TO ARC-X
// ========================================

async function sendMessage(text) {
    const message = text.trim();
    if (!message) return;

    addMessage("user", message);
    $("messageInput").value = "";

    if (isLegend(message)) {
        setMode("ultra");
    }

    const typing = document.createElement("div");
    typing.id = "typingIndicator";
    typing.className = "message assistant-message";
    typing.textContent = "ARC-X is processing...";

    $("chatLog").append(typing);
    $("chatLog").scrollTop = $("chatLog").scrollHeight;

    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: chatHistory.slice(-16),
                mode: mode,
                web_search: webSearch
            })
        });

        // Read response safely, even if the server returns non-JSON.
        const raw = await response.text();

        let data;

        try {
            data = JSON.parse(raw);
        } catch {
            throw new Error(
                "Server returned an unreadable response: " +
                raw.slice(0, 300)
            );
        }

        $("typingIndicator")?.remove();

        // Python may send either error or reply when something fails.
        if (!response.ok) {
            throw new Error(
                data.reply || data.error || `HTTP error ${response.status}`
            );
        }

        if (!data.reply) {
            throw new Error("The server returned no reply.");
        }

        if (data.special_mode === "ultra") {
            setMode("ultra");
        }

        addMessage("assistant", data.reply);

        if (channel === "voice") {
            speak(data.reply);
        }

    } catch (error) {
        $("typingIndicator")?.remove();

        console.error("ARC-X chat error:", error);

        addMessage(
            "assistant",
            "Connection error: " + error.message
        );
    }
}

// ========================================
// TYPE MODE
// ========================================

$("chatForm").addEventListener("submit", event => {
    event.preventDefault();
    sendMessage($("messageInput").value);
});

// ========================================
// VOICE OUTPUT
// ========================================

function speak(text) {
    if (!("speechSynthesis" in window)) {
        toast("Voice output is unavailable.");
        return;
    }

    window.speechSynthesis.cancel();

    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = "en-US";
    speech.rate = 1;
    speech.pitch = 1;

    window.speechSynthesis.speak(speech);
}

// ========================================
// VOICE INPUT
// ========================================

function setupVoice() {
    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        toast("Use Chrome or Edge for voice recognition.");
        return null;
    }

    const voice = new SpeechRecognition();

    voice.lang = "en-US";
    voice.interimResults = false;
    voice.maxAlternatives = 1;

    voice.onstart = () => {
        listening = true;
        $("voiceStatus").textContent = "LISTENING... SPEAK NOW";
    };

    voice.onend = () => {
        listening = false;
        $("voiceStatus").textContent = "VOICE CHANNEL READY";
    };

    voice.onerror = event => {
        listening = false;
        $("voiceStatus").textContent = "VOICE ERROR: " + event.error;
    };

    voice.onresult = event => {
        const transcript = event.results[0][0].transcript;
        $("messageInput").value = transcript;
        sendMessage(transcript);
    };

    return voice;
}

function setChannel(nextChannel) {
    channel = nextChannel;

    $("typeModeBtn").classList.toggle("active", channel === "type");
    $("voiceModeBtn").classList.toggle("active", channel === "voice");

    $("voiceStatus").textContent =
        channel === "voice"
            ? "VOICE CHANNEL READY"
            : "VOICE CHANNEL STANDBY";
}

$("typeModeBtn").addEventListener("click", () => {
    setChannel("type");

    if (recognition && listening) {
        recognition.stop();
    }
});

$("voiceModeBtn").addEventListener("click", () => {
    setChannel("voice");

    if (!recognition) {
        recognition = setupVoice();
    }

    if (!recognition) return;

    if (listening) {
        recognition.stop();
    } else {
        try {
            recognition.start();
        } catch {
            toast("Voice recognition is starting.");
        }
    }
});

// ========================================
// IMAGE GENERATION
// ========================================

$("imageBtn").addEventListener("click", () => {
    $("imageComposer").classList.toggle("hidden");
});

async function generateImage() {
    const prompt = $("imagePrompt").value.trim();

    if (!prompt) {
        return toast("Describe your image first.");
    }

    const button = $("generateImageBtn");
    button.disabled = true;
    button.textContent = "GENERATING...";

    try {
        const response = await fetch("/api/image", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ prompt })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Image generation failed.");
        }

        const imageUrl = data.image_url || data.image;

        if (!imageUrl) {
            throw new Error("No image URL was returned.");
        }

        const wrapper = document.createElement("div");
        wrapper.className = "message assistant-message";

        const title = document.createElement("b");
        title.textContent = "ARC-X IMAGE ENGINE";

        const image = document.createElement("img");
        image.src = imageUrl;
        image.alt = prompt;
        image.className = "image-result";

        wrapper.append(title, image);
        $("chatLog").append(wrapper);
        $("chatLog").scrollTop = $("chatLog").scrollHeight;

        $("imagePrompt").value = "";

    } catch (error) {
        toast(error.message);
    } finally {
        button.disabled = false;
        button.textContent = "GENERATE";
    }
}

$("generateImageBtn").addEventListener("click", generateImage);

// ========================================
// WEB SEARCH TOGGLE
// ========================================

$("webToggle").addEventListener("click", () => {
    webSearch = !webSearch;

    $("webToggle").textContent =
        "◎ WEB SEARCH: " + (webSearch ? "ON" : "OFF");

    toast(
        webSearch
            ? "Web search selected. Search service is not configured yet."
            : "Web search disabled."
    );
});

// ========================================
// NEW CHAT
// ========================================

$("newChatBtn").addEventListener("click", () => {
    chatHistory = [];

    if (guestSession) {
        localStorage.removeItem(MEMORY_KEY);
    }

    renderHistory();
    toast("New conversation started.");
});

// ========================================
// CLEAR GUEST MEMORY
// ========================================

$("clearMemoryBtn").addEventListener("click", () => {
    if (currentUser) {
        toast("Cloud memory is preserved. Manage it in Firebase.");
        return;
    }

    chatHistory = [];
    localStorage.removeItem(MEMORY_KEY);
    renderHistory();

    toast("Guest chat cleared.");
});

// ========================================
// CLOCK
// ========================================

function updateClock() {
    $("clock").textContent = new Date().toLocaleTimeString();
}

setInterval(updateClock, 1000);
updateClock();

// ========================================
// INITIALIZATION
// ========================================

setMode("fun");
setChannel("type");