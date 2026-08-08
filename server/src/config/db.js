const mongoose = require("mongoose");
const env = require("./env");

// Mongo can still be starting up when the API boots (pod cold start), so retry
// instead of exiting — an exited process means a permanent 502.
async function connectDB(attempts = 30) {
  mongoose.set("strictQuery", true);
  for (let i = 1; i <= attempts; i += 1) {
    try {
      await mongoose.connect(env.MONGO_URL, { dbName: env.DB_NAME, serverSelectionTimeoutMS: 3000 });
      console.log(`[db] connected to ${env.DB_NAME}`);
      return;
    } catch (e) {
      console.error(`[db] connect attempt ${i}/${attempts} failed: ${e.message}`);
      if (i === attempts) throw e;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

module.exports = { connectDB, mongoose };
