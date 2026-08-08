const express = require("express");
const c = require("../controllers/footprintController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);
router.post("/calculate", c.calculate);
router.get("/entries", c.listEntries);
router.get("/summary", c.summary);

module.exports = router;
