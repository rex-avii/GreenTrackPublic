const { mongoose } = require("../config/db");
const { v4: uuid } = require("uuid");

const iso = () => new Date().toISOString();

// Hides Mongo internals so API responses stay clean JSON.
const options = {
  versionKey: false,
  toJSON: {
    transform: (_doc, ret) => {
      delete ret._id;
      return ret;
    },
  },
};

const userSchema = new mongoose.Schema(
  {
    user_id: { type: String, default: uuid, unique: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    name: { type: String, default: "" },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
    created_at: { type: String, default: iso },
    last_login: { type: String, default: null },
  },
  options
);

const otpSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, index: true },
    code: { type: String, required: true },
    name: { type: String, default: "" },
    expires_at: { type: String, required: true },
    attempts: { type: Number, default: 0 },
  },
  options
);

const entrySchema = new mongoose.Schema(
  {
    entry_id: { type: String, default: uuid, unique: true },
    user_id: { type: String, required: true, index: true },
    mode: { type: String, default: "simple" },
    inputs: { type: mongoose.Schema.Types.Mixed, required: true },
    breakdown: { type: mongoose.Schema.Types.Mixed, required: true },
    total_kg: { type: Number, required: true },
    created_at: { type: String, default: iso, index: true },
  },
  options
);

const tipSchema = new mongoose.Schema(
  {
    tip_id: { type: String, default: uuid, unique: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: { type: String, default: "General" },
    co2_saving_kg: { type: Number, default: 0 },
    money_saving: { type: Number, default: 0 },
    effort: { type: String, default: "medium" },
    source: { type: String, default: "admin" },
    active: { type: Boolean, default: true },
    created_at: { type: String, default: iso },
  },
  options
);

const actionSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, index: true },
    title: { type: String, required: true },
    co2_saving_kg: { type: Number, default: 0 },
    money_saving: { type: Number, default: 0 },
    done: { type: Boolean, default: true },
    updated_at: { type: String, default: iso },
  },
  options
);
actionSchema.index({ user_id: 1, title: 1 }, { unique: true });

const recommendationSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, index: true },
    entry_id: { type: String, required: true },
    tips: { type: [mongoose.Schema.Types.Mixed], default: [] },
    ai_powered: { type: Boolean, default: false },
    created_at: { type: String, default: iso },
  },
  options
);

const activitySchema = new mongoose.Schema(
  {
    activity_id: { type: String, default: uuid, unique: true },
    user_id: { type: String, required: true, index: true },
    email: { type: String, required: true },
    action: { type: String, required: true },
    detail: { type: String, default: "" },
    created_at: { type: String, default: iso, index: true },
  },
  options
);

module.exports = {
  User: mongoose.model("User", userSchema, "users"),
  Otp: mongoose.model("Otp", otpSchema, "otps"),
  Entry: mongoose.model("Entry", entrySchema, "entries"),
  Tip: mongoose.model("Tip", tipSchema, "tips"),
  Action: mongoose.model("Action", actionSchema, "actions"),
  Recommendation: mongoose.model("Recommendation", recommendationSchema, "recommendations"),
  Activity: mongoose.model("Activity", activitySchema, "activities"),
  iso,
};
