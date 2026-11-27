import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import zlib from "zlib";
import crypto from "crypto";
import { env } from "./config/env";
import { rateLimiter } from "./middleware/rateLimiter";
import { errorHandler } from "./middleware/errorHandler";
import routes from "./routes";
import path from "path";
import { logger } from "./utils/logger";

const app = express();

// Trust proxy to ensure correct IP is used for rate limiting when behind a reverse proxy (like Render)
app.set('trust proxy', 1);

// Request ID + lightweight gzip compression for JSON/text responses (> 1 KB)
app.use((req, res, next) => {
  const reqId = (req.headers["x-request-id"] as string) || crypto.randomBytes(6).toString("hex");
  (req as any).requestId = reqId;
  res.setHeader("X-Request-Id", reqId);

  const acceptEncoding = String(req.headers["accept-encoding"] || "");
  if (!acceptEncoding.includes("gzip")) {
    next();
    return;
  }

  const origJson = res.json.bind(res);
  res.json = ((body: any) => {
    try {
      const payload = Buffer.from(JSON.stringify(body), "utf8");
      if (payload.length < 1024 || res.headersSent) {
        return origJson(body);
      }
      const compressed = zlib.gzipSync(payload, { level: 6 });
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Encoding", "gzip");
      res.setHeader("Vary", "Accept-Encoding");
      res.setHeader("Content-Length", String(compressed.length));
      return res.end(compressed);
    } catch {
      return origJson(body);
    }
  }) as any;

  next();
});

// ——————————————————————————————————————————————
// Root & Health Routes
// ——————————————————————————————————————————————
app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'مرحبًا بك في واجهة برمجة تطبيقات دراسة الجدوى',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      health: '/health',
      api: '/api',
      auth: '/api/auth',
      users: '/api/users',
      projects: '/api/projects',
      reports: '/api/reports',
      feasibility: '/api/feasibility',
    },
  });
});

app.get('/health', (_req, res) => {
  res.status(200).json({ success: true, status: 'ok', timestamp: new Date().toISOString() });
});

// ——————————————————————————————————————————————
// CORS — محدود للـ Frontend domains
// ——————————————————————————————————————————————
const allowedOrigins = env.CORS_ORIGIN
  ? env.CORS_ORIGIN.split(',').map((o: string) => o.trim())
  : [];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, curl, etc.)
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.log(`CORS blocked origin: ${origin}`);
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    allowedHeaders: ["Content-Type", "Authorization", "x-workspace-id", "X-Workspace-Id"],
  })
);

// ——————————————————————————————————————————————
// Security & Body Parsing
// ——————————————————————————————————————————————
app.use(helmet());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// ——————————————————————————————————————————————
// Logging
// ——————————————————————————————————————————————
app.use(
  morgan("combined", {
    stream: {
      write: (message: string) => logger.info(message.trim()),
    },
  })
);

// ——————————————————————————————————————————————
// Rate Limiting
// ——————————————————————————————————————————————
app.use(rateLimiter);

// ——————————————————————————————————————————————
// API Routes
// ——————————————————————————————————————————————
app.use("/api", routes);
// Serve static files (environment page)
app.use(express.static(path.join(__dirname, "public")));


// ——————————————————————————————————————————————
// 404 Handler
// ——————————————————————————————————————————————
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "RESOURCE_NOT_FOUND",
      message: "المسار المطلوب غير موجود.",
    },
  });
});

// ——————————————————————————————————————————————
// Global Error Handler
// ——————————————————————————————————————————————
app.use(errorHandler);

export default app;
