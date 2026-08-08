const express = require("express");

const router = express.Router();
router.get("/", (_req, res) => res.json({ service: "GreenTrack.ai API", stack: "MERN (Express + Mongoose)", status: "ok" }));
router.use("/auth", require("./authRoutes"));
router.use("/footprint", require("./footprintRoutes"));
router.use("/", require("./recommendationRoutes"));
router.use("/admin", require("./adminRoutes"));

module.exports = router;
