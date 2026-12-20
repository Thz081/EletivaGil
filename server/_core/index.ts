import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { Server as SocketIOServer } from "socket.io";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { getAllElectives, getAllEnrollmentCounts } from "../db";

// Export io so routers can emit events
export let io: SocketIOServer;

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

// Broadcast current vacancy counts to all connected clients
export async function broadcastVacancies() {
  if (!io) return;
  try {
    const electiveList = await getAllElectives();
    const counts = await getAllEnrollmentCounts();
    const payload = electiveList.map((e) => ({
      id: e.id,
      enrolledCount: counts[e.id] ?? 0,
      maxStudents: e.maxStudents,
      isFull: (counts[e.id] ?? 0) >= e.maxStudents,
    }));
    io.emit("vacancies_update", payload);
  } catch (err) {
    console.error("[WebSocket] Failed to broadcast vacancies:", err);
  }
}

async function startServer() {
  const app = express();
  const server = createServer(app);

  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Socket.IO setup
  io = new SocketIOServer(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
    path: "/socket.io",
  });

  io.on("connection", async (socket) => {
    console.log(`[WebSocket] Client connected: ${socket.id}`);

    // Send current vacancies on connect
    try {
      const electiveList = await getAllElectives();
      const counts = await getAllEnrollmentCounts();
      const payload = electiveList.map((e) => ({
        id: e.id,
        enrolledCount: counts[e.id] ?? 0,
        maxStudents: e.maxStudents,
        isFull: (counts[e.id] ?? 0) >= e.maxStudents,
      }));
      socket.emit("vacancies_update", payload);
    } catch (err) {
      console.error("[WebSocket] Error sending initial vacancies:", err);
    }

    socket.on("disconnect", () => {
      console.log(`[WebSocket] Client disconnected: ${socket.id}`);
    });
  });

  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
