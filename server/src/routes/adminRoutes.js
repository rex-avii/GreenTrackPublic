const express = require("express");
const c = require("../controllers/adminController");
const { requireAuth, requireAdmin } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth, requireAdmin);

router.get("/stats", c.stats);
router.get("/users", c.users);
router.get("/users/:userId", c.userDetail);
router.patch("/users/:userId", c.updateUserStatus);
router.get("/activity", c.activity);
router.get("/tips", c.listTips);
router.post("/tips", c.createTip);
router.patch("/tips/:tipId", c.updateTip);
router.delete("/tips/:tipId", c.deleteTip);

module.exports = router;
