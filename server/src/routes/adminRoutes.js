const express = require("express");
const c = require("../controllers/adminController");
const { requireAuth, requireAdmin } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth, requireAdmin);

router.get("/stats", c.stats);

router.get("/users", c.users);
router.get("/users/:userId", c.userDetail);
router.patch("/users/:userId", c.updateUserStatus);
router.patch("/users/:userId/role", c.updateUserRole);
router.delete("/users/:userId", c.deleteUser);
router.delete("/users/:userId/data", c.resetUserData);
router.post("/users/:userId/plan", c.generatePlanFor);

router.patch("/entries/:entryId", c.updateEntry);
router.delete("/entries/:entryId", c.deleteEntry);

router.get("/activity", c.activity);
router.get("/activity-actions", c.activityActions);
router.get("/export/:kind", c.exportCsv);

router.get("/tips", c.listTips);
router.post("/tips", c.createTip);
router.patch("/tips/:tipId", c.updateTip);
router.delete("/tips/:tipId", c.deleteTip);

module.exports = router;
