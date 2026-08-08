const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const env = require("./config/env");
const { connectDB } = require("./config/db");
const { Tip } = require("./models");
const { FALLBACK_TIPS } = require("./services/aiService");
const { errorHandler } = require("./middleware/error");
const routes = require("./routes");

async function seedTips() {
  if ((await Tip.countDocuments({})) === 0) {
    await Tip.insertMany(FALLBACK_TIPS.map((t) => ({ ...t, source: "admin" })));
    console.log("[seed] inserted curated recommendation library");
  }
}

async function start() {
  await connectDB();
  await seedTips();

  const app = express();
  app.use(cors({ origin: env.CORS_ORIGINS.includes("*") ? true : env.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(morgan("tiny"));

  app.use("/api", routes);
  app.use((_req, res) => res.status(404).json({ detail: "Not found" }));
  app.use(errorHandler);

  app.listen(env.PORT, "0.0.0.0", () => console.log(`[server] GreenTrack.ai MERN API on :${env.PORT}`));
}

start().catch((e) => {
  console.error("[server] failed to start:", e);
  process.exit(1);
});
