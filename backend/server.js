/**
 * ============================================================
 *  SERVER.JS — Main Entry Point
 *  Express + Socket.io + Clerk + MongoDB (Local & Vercel)
 * ============================================================
 */

// Force IPv4 DNS — fixes SRV lookup on IPv6-only networks (e.g. Reliance/Jio)
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');

require('dotenv').config();
const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const cors       = require('cors');
const helmet     = require('helmet');
const { clerkMiddleware } = require('@clerk/express');

const connectDB   = require('./config/db');
const routes      = require('./routes/routes');
const initSocket  = require('./services/socket');
const { generalLimiter, errorHandler, sanitizeInput } = require('./middleware/middleware');

// ─────────────────────────────────────────────
// APP + HTTP SERVER
// ─────────────────────────────────────────────
const app = express();
const isVercel = process.env.VERCEL === '1';

if (isVercel || process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}
const server = http.createServer(app);

// Dynamic CORS Origin Helper - supports FRONTEND_URL, Vercel previews, localhost, and mobile WebViews
const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map(url => url.trim())
  .filter(Boolean);

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  if (process.env.CORS_ORIGIN === '*') return true;
  if (
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:') ||
    origin.endsWith('.vercel.app') ||
    origin.startsWith('tauri://') ||
    origin.startsWith('http://tauri.localhost') ||
    origin.startsWith('https://tauri.localhost') ||
    origin.startsWith('capacitor://') ||
    allowedOrigins.includes('*') ||
    allowedOrigins.includes(origin)
  ) {
    return true;
  }
  return true; // Allow any origin cleanly when deployed as public API
};

const corsOptions = {
  origin: (origin, callback) => {
    callback(null, isOriginAllowed(origin));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

// Socket.io (used in persistent Node server environments)
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      callback(null, isOriginAllowed(origin));
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
});

// ─────────────────────────────────────────────
// GLOBAL MIDDLEWARE
// ─────────────────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(sanitizeInput);

// Clerk — MUST come before any requireAuth / getAuth
app.use(clerkMiddleware());
app.use(generalLimiter);

// ─────────────────────────────────────────────
// ROOT & HEALTH CHECK
// ─────────────────────────────────────────────
app.get('/', (req, res) =>
  res.json({ status: 'ok', service: 'CivicTN Backend API', health: '/health' })
);

app.get('/health', (req, res) =>
  res.json({ status: 'ok', timestamp: new Date().toISOString(), env: process.env.NODE_ENV, vercel: isVercel })
);

// Ensure MongoDB connection is ready for serverless cold starts
app.use('/api', async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────
// API ROUTES
// ─────────────────────────────────────────────
app.use('/api', routes);

// 404
app.use((req, res) =>
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` })
);

// Global error handler
app.use(errorHandler);

// ─────────────────────────────────────────────
// SOCKET.IO
// ─────────────────────────────────────────────
app.set('io', io);
if (!isVercel && require.main === module) {
  initSocket(io);
}

// ─────────────────────────────────────────────
// START (Skipped on Vercel Serverless)
// ─────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

if (!isVercel && require.main === module) {
  connectDB().then(() => {
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use. Run: Stop-Process -Name node -Force`);
        process.exit(1);
      } else {
        throw err;
      }
    });

    server.listen(PORT, () => {
      console.log(`
╔══════════════════════════════════════════════╗
║   🏙️  CivicTN Platform — Backend Running     ║
║   Port  : ${PORT}                               ║
║   Mode  : ${(process.env.NODE_ENV || 'development').padEnd(11)}                 ║
║   Socket: Enabled (Socket.io)                ║
║   DB    : MongoDB Atlas                       ║
╚══════════════════════════════════════════════╝
      `);
    });
  });

  process.on('SIGTERM', () => server.close(() => process.exit(0)));
}

module.exports = app;
