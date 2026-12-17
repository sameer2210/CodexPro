import mongoose from "mongoose";
import config from "../config/config.js";
import logger from "../utils/logger.js";

const connectToDb = async () => {
  try {
    if (process.env.SKIP_MONGODB === "true") {
      logger.info(
        "Skipping MongoDB connection as per SKIP_MONGODB configuration",
      );
      return;
    }
    const mongoURI = config.MONGODB_URI;
    await mongoose.connect(mongoURI);
    logger.info("MongoDB connected successfully");
  } catch (error) {
    logger.warn(
      { err: error },
      "MongoDB Connection Warning (server continuing without MongoDB)",
    );
  }
};

export default connectToDb;
