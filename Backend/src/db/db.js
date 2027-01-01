import mongoose from "mongoose";
import config from "../config/config.js";
import logger from "../utils/logger.js";

const connectToDb = async ({ throwOnError = false } = {}) => {
  try {
    if (process.env.SKIP_MONGODB === "true") {
      logger.info(
        "Skipping MongoDB connection as per SKIP_MONGODB configuration",
      );
      return false;
    }
    const mongoURI = config.MONGODB_URI;
    await mongoose.connect(mongoURI, {
      maxPoolSize: Number(process.env.MONGO_MAX_POOL_SIZE) || 20,
      minPoolSize: Number(process.env.MONGO_MIN_POOL_SIZE) || 2,
      serverSelectionTimeoutMS: 10_000,
      socketTimeoutMS: 45_000,
      autoIndex: !config.IS_PRODUCTION,
    });
    logger.info("MongoDB connected successfully");
    return true;
  } catch (error) {
    logger.warn(
      { err: error },
      "MongoDB Connection Warning (server continuing without MongoDB)",
    );
    if (throwOnError) {
      throw error;
    }
    return false;
  }
};

export default connectToDb;
