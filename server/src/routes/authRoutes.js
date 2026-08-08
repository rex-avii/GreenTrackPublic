const express = require("express");
const c = require("../controllers/authController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.post("/request-otp", c.requestOtp);
router.post("/verify-otp", c.verifyOtp);
router.get("/me", requireAuth, c.me);

module.exports = router;
