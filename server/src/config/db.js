// src/config/db.js
import mongoose from "mongoose";
import { MONGO_URI } from "./env.js";

export async function connectDB() {
  mongoose.set("strictQuery", true);
  await mongoose.connect(MONGO_URI);
  console.log("✅ Mongo connected");
}
