const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config();

const cookieParser = require("cookie-parser");
const authMiddleware = require("./middleware/authMiddleware");

// API ROUTES
const authRoutes = require("./routes/auth");
const expenseRoutes = require("./routes/expense");
const subscriptionRoutes = require("./routes/subscription");
const billRoutes = require("./routes/bill");
const incomeRoutes = require("./routes/income");
const savingsRoutes = require("./routes/savings");
const budgetRoutes = require("./routes/budget");
const notificationRoutes = require("./routes/notification");

const app = express();
const PORT = process.env.PORT || 5000;

// Behind a hosting platform's proxy in production: trust it so client
// IPs (used for rate limiting) and HTTPS detection are correct.
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// MIDDLEWARE
// 10mb limit so profile pictures (<=5MB images, sent as base64) are accepted.
app.use(express.json({ limit: "10mb" }));
app.use(cookieParser());

// Basic security headers for the public deployment.
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (process.env.NODE_ENV === "production") {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }
  next();
});

// STATIC FILES
app.use(express.static(path.join(__dirname, "public")));

// API ROUTE REGISTRATION
app.use("/api/auth", authRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api/bills", billRoutes);
app.use("/api/income", incomeRoutes);
app.use("/api/savings", savingsRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/notifications", notificationRoutes);

// PUBLIC PAGE ROUTES
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "views", "login.html"));
});

app.get("/register", (req, res) => {
  res.sendFile(path.join(__dirname, "views", "register.html"));
});

// PROTECTED PAGE ROUTES
app.get("/dashboard", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "dashboard.html"));
});

app.get("/expenses", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "expenses.html"));
});

app.get("/subscriptions", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "subscriptions.html"));
});

app.get("/income", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "income.html"));
});

app.get("/bills", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "bills.html"));
});

app.get("/insights", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "insights.html"));
});

app.get("/budgets", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "budgets.html"));
});

app.get("/simulator", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "simulator.html"));
});

app.get("/reports", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "reports.html"));
});

app.get("/notifications", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "notifications.html"));
});

app.get("/settings", authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "settings.html"));
});

// HEALTH CHECK (for hosting platforms / load balancers)
app.get("/health", (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  return res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? "ok" : "degraded",
    database: dbConnected ? "connected" : "disconnected",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// 404 FOR UNMATCHED ROUTES
app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ message: "API endpoint not found." });
  }
  return res.status(404).send("Page not found.");
});

// GLOBAL ERROR HANDLER
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === "entity.too.large") {
    return res.status(413).json({
      message: "Uploaded file is too large."
    });
  }

  console.error("Unhandled error:", err);

  if (req.path.startsWith("/api/")) {
    return res.status(500).json({ message: "Internal server error." });
  }
  return res.status(500).send("Something went wrong.");
});

// START SERVER AFTER DATABASE CONNECTION
async function startServer() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing from the .env file.");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing from the .env file.");
    }

    // Production must send verification codes by email: fail fast if the
    // mail service is not configured instead of silently logging codes.
    const missingSmtp = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"].filter(
      key => !process.env[key]
    );

    const hasBrevoApi = Boolean(process.env.BREVO_API_KEY);

    if (
      process.env.NODE_ENV === "production" &&
      !hasBrevoApi &&
      missingSmtp.length > 0
    ) {
      throw new Error(
        `Missing email configuration in production: ${missingSmtp.join(", ")} ` +
        "(or set BREVO_API_KEY). Set the email environment variables on your host."
      );
    }

    if (
      process.env.NODE_ENV !== "production" &&
      !process.env.BREVO_API_KEY &&
      missingSmtp.length > 0
    ) {
      console.warn(
        "Warning: SMTP not configured — verification codes will be printed " +
        "to this terminal (development only). Configure SMTP_* before deploying."
      );
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected");

    const server = app.listen(PORT, () => {
      console.log(`CENTS running at http://localhost:${PORT}`);
    });

    // Drain in-flight requests on platform shutdown (SIGTERM/SIGINT).
    const shutdown = signal => {
      console.log(`${signal} received, shutting down gracefully...`);
      server.close(async () => {
        await mongoose.disconnect();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000).unref();
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));

  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

startServer();