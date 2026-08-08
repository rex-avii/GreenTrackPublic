const express = require("express");
const c = require("../controllers/recommendationController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);
router.post("/recommendations/generate", c.generate);
router.get("/recommendations", c.list);
router.post("/actions/toggle", c.toggleAction);

module.exports = router;
