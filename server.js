import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { randomUUID as uuid } from "crypto";

const app = express();
app.use(cors());
app.use(express.json());

const SECRET = "EMERGENCY_SECRET_KEY";

// 👤 Users
let users = [
  { id: "1", username: "admin", password: bcrypt.hashSync("123", 10), role: "admin" },
  { id: "2", username: "hospital", password: bcrypt.hashSync("123", 10), role: "hospital", hospitalId: "h1" }
];

// 🏥 Hospitals
let hospitals = [
  { id: "h1", name: "القصر العيني", lat: 30.0276, lng: 31.2101, beds: 10, icu: 3, cases: ["heart", "accident", "bleeding"] }
];

// 🚨 SOS
let sosList = [];

/* ========================= 🔐 AUTH ========================= */
app.post("/login", (req, res) => {
  const { username, password } = req.body;
  const user = users.find(u => u.username === username);
  if (!user) return res.status(404).json({ msg: "User not found" });
  const valid = bcrypt.compareSync(password, user.password);
  if (!valid) return res.status(401).json({ msg: "Wrong password" });
  const token = jwt.sign(
    { id: user.id, role: user.role, hospitalId: user.hospitalId },
    SECRET,
    { expiresIn: "2h" }
  );
  res.json({ token, role: user.role });
});

function auth(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.sendStatus(401);
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.sendStatus(403);
  }
}

/* ========================= 🧠 AI SIMPLE DETECTION ========================= */
function detectCase(text) {
  text = text.toLowerCase();
  if (text.includes("قلب")) return "heart";
  if (text.includes("نزيف")) return "bleeding";
  if (text.includes("حادث")) return "accident";
  return "unknown";
}

/* ========================= 🏥 SMART HOSPITAL SELECT ========================= */
function bestHospital(lat, lng, type) {
  return hospitals.map(h => {
    const dist = Math.sqrt(Math.pow(h.lat - lat, 2) + Math.pow(h.lng - lng, 2));
    let score = 0;
    score += h.beds * 2;
    score += h.icu * 3;
    score -= dist * 10;
    if (h.cases.includes(type)) score += 50;
    return { ...h, score };
  }).sort((a, b) => b.score - a.score)[0];
}

/* ========================= 🚨 SOS SYSTEM ========================= */
app.post("/sos", auth, (req, res) => {
  const { lat, lng, text } = req.body;
  const type = detectCase(text);
  const hospital = bestHospital(lat, lng, type);
  const sos = { id: uuid(), lat, lng, caseType: type, hospital, time: new Date().toISOString() };
  sosList.push(sos);
  res.json(sos);
});

/* ========================= 📊 DASHBOARD DATA ========================= */
app.get("/dashboard", auth, (req, res) => {
  if (req.user.role === "hospital") {
    return res.json(sosList.filter(s => s.hospital.id === req.user.hospitalId));
  }
  res.json({ hospitals, sosList });
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
