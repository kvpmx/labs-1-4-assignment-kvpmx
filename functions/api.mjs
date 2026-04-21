import dotenv from "dotenv";
import serverless from "serverless-http";
import { createApp } from "./lib/expressApp.mjs";

dotenv.config();

const app = createApp();
export const handler = serverless(app);
