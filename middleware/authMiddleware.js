const jwt = require("jsonwebtoken");

const authMiddleware = (req, res, next) => {
  try {
    const token = req.cookies?.centsToken;

    // API callers always get JSON; page navigations get redirected to login.
    // (Branching on the path, not Accept: fetch() sends Accept: */*,
    // which also matches html and would wrongly redirect API calls.)
    const requestPath = (req.originalUrl || "").split("?")[0];
    const isApiRequest =
      requestPath === "/api" || requestPath.startsWith("/api/");

    if (!token) {
      if (isApiRequest) {
        return res.status(401).json({
          message: "Access denied. Please login."
        });
      }
      return res.redirect("/");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is not configured.");
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (!decoded || !decoded.userId) {
      if (isApiRequest) {
        return res.status(401).json({
          message: "Invalid authentication token."
        });
      }
      return res.redirect("/");
    }

    req.userId = decoded.userId;
    next();
  } catch (error) {
    const requestPath = (req.originalUrl || "").split("?")[0];
    const isApiRequest =
      requestPath === "/api" || requestPath.startsWith("/api/");

    if (isApiRequest) {
      return res.status(401).json({
        message: "Invalid or expired token."
      });
    }
    return res.redirect("/");
  }
};

module.exports = authMiddleware;
