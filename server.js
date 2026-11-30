require("dotenv").config();
const express = require("express");
const path = require("path");
const OpenAI = require("openai");

const app = express();
const PORT = process.env.PORT || 3000;
let MODEL = process.env.AI_MODEL || "llama-3.3-70b-versatile";

app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public")));

// If no API key is set, the app runs in DEMO mode (fake answers) so you can test the UI.
// Works with Groq (free) by default. Groq uses the same format as OpenAI.
const API_KEY = process.env.AI_API_KEY || "";
const hasKey = API_KEY.length > 10 && !API_KEY.includes("your-key");
const client = hasKey
  ? new OpenAI({
      apiKey: API_KEY,
      baseURL: process.env.AI_BASE_URL || "https://api.groq.com/openai/v1",
    })
  : null;

// Very simple rate limiter (per IP, 20 requests / minute)
const hits = new Map();
function rateLimit(req, res, next) {
  const ip = req.ip;
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= 20) {
    return res.status(429).json({ error: "Too many requests. Please wait a minute." });
  }
  recent.push(now);
  hits.set(ip, recent);
  next();
}

// Calls the AI and always returns parsed JSON.
// Some models don't support JSON mode, so we retry without it if needed.
async function askJSON(messages, temperature) {
  let text;
  try {
    const r = await client.chat.completions.create({
      model: MODEL, temperature, messages,
      response_format: { type: "json_object" },
    });
    text = r.choices[0].message.content;
  } catch (err) {
    if (err.status === 400) {
      const r = await client.chat.completions.create({ model: MODEL, temperature, messages });
      text = r.choices[0].message.content;
    } else {
      throw err;
    }
  }
  const match = text.match(/\{[\s\S]*\}/); // grab the JSON part even if extra text is around it
  return JSON.parse(match ? match[0] : text);
}

// ---------- 1) GENERATE EMAIL ----------
app.post("/api/generate", rateLimit, async (req, res) => {
  try {
    const { type, tone, details, senderName, recipientName } = req.body;
    if (!type || !details || details.trim().length < 5) {
      return res.status(400).json({ error: "Please choose a type and enter some details." });
    }

    if (!client) {
      return res.json({
        demo: true,
        subject: `${type} - Request`,
        body: `Dear ${recipientName || "Sir/Madam"},\n\n[DEMO MODE] This is a sample ${tone || "professional"} email about: ${details}\n\nThank you for your time.\n\nRegards,\n${senderName || "Your Name"}`,
      });
    }

    const data = await askJSON([
        {
          role: "system",
          content:
            'You write clear, professional emails. Reply ONLY with JSON: {"subject": "...", "body": "..."}. Use \\n for line breaks in body.',
        },
        {
          role: "user",
          content: `Write a ${tone || "professional"} email.
Type: ${type}
Sender name: ${senderName || "Not given"}
Recipient name: ${recipientName || "Not given"}
Details: ${details}`,
        },
      ], 0.7);
    res.json({ subject: data.subject, body: data.body });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: friendlyError(err) });
  }
});

// ---------- 2) CLASSIFY EMAIL ----------
app.post("/api/classify", rateLimit, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || email.trim().length < 10) {
      return res.status(400).json({ error: "Please paste an email (at least 10 characters)." });
    }

    if (!client) {
      return res.json({
        demo: true,
        category: /win|free|lottery|click/i.test(email) ? "Spam" : "Important",
        priority: "Medium",
        confidence: 0.8,
        summary: "[DEMO MODE] Add your OpenAI key to get real analysis.",
        suggestedAction: "Review manually",
        reason: "Demo keyword check only.",
      });
    }

    const data = await askJSON([
        {
          role: "system",
          content: `You are an email triage assistant. Classify the email.
Reply ONLY with JSON in this exact shape:
{
  "category": "Spam" | "Important" | "Promotional" | "Personal" | "Complaint" | "Support" | "Other",
  "priority": "High" | "Medium" | "Low",
  "confidence": number between 0 and 1,
  "summary": "one sentence summary",
  "suggestedAction": "short recommended action",
  "reason": "why you chose this category"
}`,
        },
        { role: "user", content: email },
      ], 0);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: friendlyError(err) });
  }
});

app.get("/api/health", (req, res) => res.json({ ok: true, demoMode: !client, model: MODEL }));

function friendlyError(err) {
  if (err.status === 401) return "Invalid API key. Check your .env file.";
  if (err.status === 404) return "Model not found: " + MODEL + ". Restart the server (npm start) to auto-pick a model.";
  if (err.status === 429) return "AI rate limit reached. Wait a minute and try again.";
  return "Server error: " + (err.message || "unknown") + " (see terminal for details)";
}

// Pick a model that really exists on your account (model names change over time)
async function pickModel() {
  if (!client) return;
  try {
    const list = await client.models.list();
    const ids = list.data.map((m) => m.id);
    if (ids.includes(MODEL)) return;

    const preferred = [
      "llama-3.3-70b-versatile",
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
      "llama-3.1-8b-instant",
      "meta-llama/llama-4-scout-17b-16e-instruct",
    ];
    const bad = /whisper|tts|guard|playai|embed|compound/i;
    const found =
      preferred.find((p) => ids.includes(p)) || ids.find((id) => !bad.test(id));
    if (found) {
      console.log(`Model "${MODEL}" not available. Switching to "${found}".`);
      MODEL = found;
    }
    console.log("Available models:", ids.join(", "));
  } catch (e) {
    console.log("Could not check models:", e.message);
  }
}

pickModel().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
    console.log(client ? `Using model: ${MODEL}` : "DEMO MODE: no API key found in .env");
  });
});
