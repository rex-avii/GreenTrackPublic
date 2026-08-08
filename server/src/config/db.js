const mongoose = require("mongoose");
const env = require("./env");

async function connectDB() {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.MONGO_URL, { dbName: env.DB_NAME });
  console.log(`[db] connected to ${env.DB_NAME}`);
}

module.exports = { connectDB, mongoose };
