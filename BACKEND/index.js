import express, { urlencoded } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import compression from "compression";
import { environment } from "./config/environment.js";
import connectDB from "./utils/db.js";
import userRoute from "./routes/user.route.js";
import postRoute from "./routes/post.route.js";
import messageRoute from "./routes/message.route.js";
import storyRoute from "./routes/story.route.js";
import collectionRoute from "./routes/collection.route.js";
import aiRoute from "./routes/ai.route.js";
import noteRoute from "./routes/note.route.js";
import pulseRoute from "./routes/pulse.route.js";
import linkPreviewRoute from "./routes/linkPreview.route.js";
import capsuleRoute from "./routes/capsule.route.js";
import askRoute from "./routes/ask.route.js";
import { removeLegacyStoryTtlIndex, startStoryCleanup } from "./utils/storyCleanup.js";
import { startScheduledPostPublisher } from "./utils/scheduledPostPublisher.js";
import { startCapsuleUnlockNotifier } from "./utils/capsuleUnlockNotifier.js";
import { app, server } from "./socket/socket.js";

const { server: serverConfig, client: clientConfig, runtime } = environment;

//middlewares
app.use(compression());
app.use(express.json());
app.use(cookieParser());
app.use(urlencoded({ extended: true }));
const corsOptions = {
  origin: (origin, callback) =>
    callback(
      null,
      !runtime.isProduction ||
        !origin ||
        clientConfig.allowedOrigins.includes(origin),
    ),
  credentials: true,
};
app.use(cors(corsOptions));

app.get("/api/v1/health", (req, res) => {
  res.status(200).json({ status: "ok", timestamp: Date.now() });
});

// yha pr apni api ayengi
app.use("/api/v1/user", userRoute);
app.use("/api/v1/post", postRoute);
app.use("/api/v1/message", messageRoute);
app.use("/api/v1/story", storyRoute);
app.use("/api/v1/collection", collectionRoute);
app.use("/api/v1/ai", aiRoute);
app.use("/api/v1/note", noteRoute);
app.use("/api/v1/pulse", pulseRoute);
app.use("/api/v1/link-preview", linkPreviewRoute);
app.use("/api/v1/capsule", capsuleRoute);
app.use("/api/v1/ask", askRoute);

const startServer = async () => {
  const databaseConnected = await connectDB();
  if (!databaseConnected) {
    console.error("Server was not started because MongoDB is unavailable.");
    process.exitCode = 1;
    return;
  }

  await removeLegacyStoryTtlIndex();
  startStoryCleanup();
  startScheduledPostPublisher();
  startCapsuleUnlockNotifier();
  server.listen(serverConfig.port, serverConfig.host, () => {
    console.log(
      `Server listening at http://${serverConfig.host}:${serverConfig.port}`,
    );
  });
};

const gracefulShutdown = () => {
  server.close(() => {
    process.exit(0);
  });
};
process.once("SIGUSR2", () => {
  server.close(() => {
    process.kill(process.pid, "SIGUSR2");
  });
});
process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);

startServer();

