const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const Expense = require("../models/Expense");
const Income = require("../models/Income");
const Bill = require("../models/Bill");
const Subscription = require("../models/Subscription");
const SavingsGoal = require("../models/SavingsGoal");
const Budget = require("../models/Budget");
const Notification = require("../models/Notification");
const VerificationCode = require("../models/VerificationCode");
const { createRateLimiter } = require("../utils/rateLimit");
const {
  generateVerificationCode,
  hashVerificationCode,
  codeFingerprint,
  sendVerificationCodeEmail
} = require("../utils/verification");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// COOKIE CONFIGURATION
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  maxAge: 24 * 60 * 60 * 1000,
  path: "/"
};

// GENERATE JWT TOKEN
function generateToken(userId) {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
}

// SET AUTHENTICATION COOKIE
function setAuthCookie(res, userId) {
  const token = generateToken(userId);

  res.cookie("centsToken", token, cookieOptions);
}

// ==========================================
// EMAIL VERIFICATION CODES
// ==========================================

const CODE_TTL_MS = 90 * 1000;
const CODE_COOLDOWN_MS = 60 * 1000;
const CODE_MAX_ATTEMPTS = 5;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Password policy: 8+ characters with upper, lower, digit and special.
// Returns an error message naming the first missing requirement, or null.
function passwordPolicyError(password, label = "Password") {
  if (password.length < 8) {
    return `${label} must contain at least 8 characters.`;
  }
  if (!/[A-Z]/.test(password)) {
    return `${label} must contain at least one uppercase letter.`;
  }
  if (!/[a-z]/.test(password)) {
    return `${label} must contain at least one lowercase letter.`;
  }
  if (!/[0-9]/.test(password)) {
    return `${label} must contain at least one digit.`;
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    return `${label} must contain at least one special character.`;
  }
  return null;
}

// Public-internet abuse guards: code-sending and verification endpoints
// are rate-limited per IP (codes also have their own cooldown/attempts).
const codeSendLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 5,
  message: "Too many verification code requests. Please try again later."
});
const codeVerifyLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: "Too many verification attempts. Please try again later."
});
const loginLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 15,
  message: "Too many login attempts. Please try again later."
});

// Creates (or replaces) a pending code and emails it. Returns an error
// object { status, message } on cooldown / send failure, otherwise {}.
async function issueVerificationCode({ email, purpose, userId = null, name = null, passwordHash = null }) {
  const existing = await VerificationCode.findOne({ email, purpose });

  if (existing && Date.now() - existing.createdAt.getTime() < CODE_COOLDOWN_MS) {
    return {
      status: 429,
      message: "Please wait a minute before requesting another code."
    };
  }

  // Atomically claim a code that no other active record holds: the unique
  // codeKey index makes MongoDB reject a duplicate even if two requests
  // race, in which case we simply generate a fresh code and retry.
  let code = null;

  for (let attempt = 0; attempt < 10 && !code; attempt++) {
    const candidate = generateVerificationCode();

    try {
      await VerificationCode.findOneAndUpdate(
        { email, purpose },
        {
          $set: {
            codeHash: hashVerificationCode(email, candidate),
            codeKey: codeFingerprint(candidate),
            attempts: 0,
            expiresAt: new Date(Date.now() + CODE_TTL_MS),
            userId,
            name: name || "",
            passwordHash: passwordHash || ""
          }
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      code = candidate;
    } catch (error) {
      if (error.code === 11000) {
        continue;
      }
      throw error;
    }
  }

  if (!code) {
    return {
      status: 503,
      message: "Could not generate a unique verification code. Please try again."
    };
  }

  let sendResult;
  try {
    sendResult = await sendVerificationCodeEmail(email, code, purpose);
  } catch (error) {
    console.error("Verification email send failed:", error);
    await VerificationCode.deleteOne({ email, purpose });

    if (error.code === "SMTP_NOT_CONFIGURED") {
      return {
        status: 503,
        message: "Email service is not configured. Please contact support."
      };
    }

    return {
      status: 502,
      message: "Could not send the verification email. Please try again."
    };
  }

  return { devMode: Boolean(sendResult && sendResult.devMode) };
}

// Validates a submitted code against the pending record.
// Returns { record } on success, or { status, message } on failure.
async function checkVerificationCode(email, purpose, code) {
  const record = await VerificationCode.findOne({ email, purpose });

  if (!record) {
    return { status: 400, message: "No verification code was requested for this email." };
  }

  if (record.expiresAt < new Date()) {
    await record.deleteOne();
    return { status: 400, message: "This code has expired. Please request a new one." };
  }

  if (record.attempts >= CODE_MAX_ATTEMPTS) {
    await record.deleteOne();
    return { status: 400, message: "Too many incorrect attempts. Please request a new code." };
  }

  if (
    typeof code !== "string" ||
    hashVerificationCode(email, code) !== record.codeHash
  ) {
    record.attempts += 1;
    await record.save();
    return { status: 400, message: "Invalid verification code." };
  }

  return { record };
}

// Finds an account that already uses this email (primary or additional).
async function findUserByAnyEmail(email) {
  return User.findOne({
    $or: [
      { email },
      { "additionalEmails.email": email }
    ]
  });
}

// ==========================================
// USER REGISTRATION
// ==========================================

router.post("/register", codeSendLimiter, async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        message: "Please provide valid registration details."
      });
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedName || !normalizedEmail || !password) {
      return res.status(400).json({
        message: "All fields are required."
      });
    }

    const passwordError = passwordPolicyError(password);

    if (passwordError) {
      return res.status(400).json({ message: passwordError });
    }

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      return res.status(400).json({
        message: "Please enter a valid email address."
      });
    }

    const existingUser = await findUserByAnyEmail(normalizedEmail);

    if (existingUser) {
      return res.status(409).json({
        message: "Email already registered. Please sign in."
      });
    }

    // Step 1 of signup: hold the details, email a verification code.
    // The account is only created once the code is confirmed.
    const hashedPassword = await bcrypt.hash(password, 10);

    const issueError = await issueVerificationCode({
      email: normalizedEmail,
      purpose: "register",
      name: normalizedName,
      passwordHash: hashedPassword
    });

    if (issueError.status) {
      return res.status(issueError.status).json({
        message: issueError.message
      });
    }

    return res.status(200).json({
      message: "Verification code sent to your email.",
      email: normalizedEmail,
      devMode: Boolean(issueError.devMode)
    });

  } catch (error) {
    console.error("Registration error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        message: "Email already registered. Please sign in."
      });
    }

    return res.status(500).json({
      message: "Registration failed. Please try again."
    });
  }
});


// ==========================================
// USER LOGIN
// ==========================================

router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Email and password are required."
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase()
    });

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    setAuthCookie(res, user._id);

    return res.status(200).json({
      message: "Login successful.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });

  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      message: "Login failed."
    });
  }
});

// ==========================================
// GET LOGGED-IN USER PROFILE
// ==========================================

router.get("/profile", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId)
      .select("-password");

    if (!user) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    return res.status(200).json({
      message: "Profile fetched successfully.",
      user
    });

  } catch (error) {
    console.error("Profile fetch error:", error);

    return res.status(500).json({
      message: "Could not fetch profile."
    });
  }
});

// ==========================================
// UPDATE USER PROFILE
// ==========================================

router.put("/profile", authMiddleware, async (req, res) => {
  try {
    const { name, email } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string"
    ) {
      return res.status(400).json({
        message: "Name and email are required."
      });
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedName || !normalizedEmail) {
      return res.status(400).json({
        message: "Name and email cannot be empty."
      });
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(normalizedEmail)) {
      return res.status(400).json({
        message: "Please enter a valid email address."
      });
    }

    const existingUser = await User.findOne({
      email: normalizedEmail,
      _id: { $ne: req.userId }
    });

    if (existingUser) {
      return res.status(409).json({
        message: "This email address is already registered."
      });
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      {
        name: normalizedName,
        email: normalizedEmail
      },
      {
        new: true,
        runValidators: true
      }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    return res.status(200).json({
      message: "Profile updated successfully.",
      user
    });

  } catch (error) {
    console.error("Profile update error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        message: "This email address is already registered."
      });
    }

    return res.status(500).json({
      message: "Unable to update profile."
    });
  }
});

// ==========================================
// CHANGE PASSWORD
// ==========================================

router.put("/change-password", authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      !currentPassword ||
      !newPassword
    ) {
      return res.status(400).json({
        message: "Both passwords are required."
      });
    }

    const newPasswordError = passwordPolicyError(newPassword, "New password");

    if (newPasswordError) {
      return res.status(400).json({ message: newPasswordError });
    }

    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    const passwordMatches = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!passwordMatches) {
      return res.status(400).json({
        message: "Current password is incorrect."
      });
    }

    const samePassword = await bcrypt.compare(
      newPassword,
      user.password
    );

    if (samePassword) {
      return res.status(400).json({
        message: "New password must be different from the current password."
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);

    await user.save();

    // Issue a fresh token after changing the password.
    setAuthCookie(res, user._id);

    return res.status(200).json({
      message: "Password changed successfully."
    });

  } catch (error) {
    console.error("Password change error:", error);

    return res.status(500).json({
      message: "Unable to change password."
    });
  }
});

// ==========================================
// UPDATE PROFILE PICTURE
// ==========================================
// Accepts any image format as a base64 data URL (max ~5MB decoded),
// or "" to remove it. Only the image type is checked, never the subtype.

const PROFILE_PIC_PATTERN =
  /^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/i;
const MAX_PROFILE_PIC_LENGTH = 7000000;

router.put("/profile-picture", authMiddleware, async (req, res) => {
  try {
    const { profilePic } = req.body;

    if (typeof profilePic !== "string") {
      return res.status(400).json({
        message: "Please select a profile picture to upload."
      });
    }

    if (
      profilePic !== "" &&
      (!PROFILE_PIC_PATTERN.test(profilePic) ||
        profilePic.length > MAX_PROFILE_PIC_LENGTH)
    ) {
      return res.status(400).json({
        message: "Profile picture must be an image under 5 MB."
      });
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: { profilePic } },
      { new: true, runValidators: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    return res.status(200).json({
      message: profilePic
        ? "Profile picture updated successfully."
        : "Profile picture removed.",
      user
    });
  } catch (error) {
    console.error("Profile picture update error:", error);

    return res.status(500).json({
      message: "Unable to update profile picture."
    });
  }
});

// ==========================================
// UPDATE USER PREFERENCES
// ==========================================

const ALLOWED_CURRENCIES = ["INR", "USD", "EUR", "GBP"];

router.put("/preferences", authMiddleware, async (req, res) => {
  try {
    const { currency, greetingEnabled } = req.body;

    const updates = {};

    if (currency !== undefined) {
      if (typeof currency !== "string" || !ALLOWED_CURRENCIES.includes(currency)) {
        return res.status(400).json({
          message: "Currency must be one of INR, USD, EUR, GBP."
        });
      }
      updates["preferences.currency"] = currency;
    }

    if (greetingEnabled !== undefined) {
      if (typeof greetingEnabled !== "boolean") {
        return res.status(400).json({
          message: "greetingEnabled must be true or false."
        });
      }
      updates["preferences.greetingEnabled"] = greetingEnabled;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "No valid preferences provided."
      });
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: updates },
      { new: true, runValidators: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    return res.status(200).json({
      message: "Preferences updated successfully.",
      user
    });

  } catch (error) {
    console.error("Preferences update error:", error);

    return res.status(500).json({
      message: "Unable to update preferences."
    });
  }
});

// ==========================================
// VERIFY REGISTRATION CODE (completes signup)
// ==========================================

router.post("/verify-register", codeVerifyLimiter, async (req, res) => {
  try {
    const { email, code } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Email and verification code are required."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const { record, status, message } = await checkVerificationCode(
      normalizedEmail,
      "register",
      code
    );

    if (!record) {
      return res.status(status).json({ message });
    }

    const existingUser = await findUserByAnyEmail(normalizedEmail);

    if (existingUser) {
      await record.deleteOne();
      return res.status(409).json({
        message: "Email already registered. Please sign in."
      });
    }

    const user = await User.create({
      name: record.name,
      email: normalizedEmail,
      password: record.passwordHash
    });

    await record.deleteOne();
    setAuthCookie(res, user._id);

    return res.status(201).json({
      message: "Account created successfully.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });

  } catch (error) {
    console.error("Verify registration error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        message: "Email already registered. Please sign in."
      });
    }

    return res.status(500).json({
      message: "Could not verify the code. Please try again."
    });
  }
});

// ==========================================
// RESEND REGISTRATION CODE
// ==========================================

router.post("/resend-code", codeSendLimiter, async (req, res) => {
  try {
    const { email } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Email is required."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const pending = await VerificationCode.findOne({
      email: normalizedEmail,
      purpose: "register"
    });

    if (!pending || !pending.passwordHash) {
      return res.status(400).json({
        message: "Please fill the registration form again."
      });
    }

    const issueError = await issueVerificationCode({
      email: normalizedEmail,
      purpose: "register",
      name: pending.name,
      passwordHash: pending.passwordHash
    });

    if (issueError.status) {
      return res.status(issueError.status).json({
        message: issueError.message
      });
    }

    return res.status(200).json({
      message: "A new verification code has been sent to your email.",
      email: normalizedEmail,
      devMode: Boolean(issueError.devMode)
    });

  } catch (error) {
    console.error("Resend code error:", error);
    return res.status(500).json({
      message: "Could not resend the code. Please try again."
    });
  }
});

// ==========================================
// ADD ANOTHER EMAIL (step 1: send code)
// ==========================================

router.post("/add-email", authMiddleware, codeSendLimiter, async (req, res) => {
  try {
    const { email } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Please enter the email address to add."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      return res.status(400).json({
        message: "Please enter a valid email address."
      });
    }

    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    if (normalizedEmail === user.email) {
      return res.status(400).json({
        message: "This is already your primary email address."
      });
    }

    if (user.additionalEmails.some(entry => entry.email === normalizedEmail)) {
      return res.status(409).json({
        message: "This email is already linked to your account."
      });
    }

    if (user.additionalEmails.length >= 1) {
      return res.status(409).json({
        message: "Only one recovery email can be linked to an account. Remove the existing one first."
      });
    }

    const owner = await findUserByAnyEmail(normalizedEmail);

    if (owner) {
      return res.status(409).json({
        message: "This email is already linked to an account."
      });
    }

    const issueError = await issueVerificationCode({
      email: normalizedEmail,
      purpose: "add-email",
      userId: user._id
    });

    if (issueError.status) {
      return res.status(issueError.status).json({
        message: issueError.message
      });
    }

    return res.status(200).json({
      message: "Verification code sent to the new email.",
      email: normalizedEmail,
      devMode: Boolean(issueError.devMode)
    });

  } catch (error) {
    console.error("Add email error:", error);
    return res.status(500).json({
      message: "Could not send the verification email. Please try again."
    });
  }
});

// ==========================================
// RESEND ADD-EMAIL CODE
// ==========================================

router.post("/resend-add-email-code", authMiddleware, codeSendLimiter, async (req, res) => {
  try {
    const { email } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Email is required."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const pending = await VerificationCode.findOne({
      email: normalizedEmail,
      purpose: "add-email",
      userId: req.userId
    });

    if (!pending) {
      return res.status(400).json({
        message: "Please add the email again to receive a new code."
      });
    }

    const issueError = await issueVerificationCode({
      email: normalizedEmail,
      purpose: "add-email",
      userId: req.userId
    });

    if (issueError.status) {
      return res.status(issueError.status).json({
        message: issueError.message
      });
    }

    return res.status(200).json({
      message: "A new verification code has been sent to that email.",
      email: normalizedEmail,
      devMode: Boolean(issueError.devMode)
    });

  } catch (error) {
    console.error("Resend add-email code error:", error);
    return res.status(500).json({
      message: "Could not resend the code. Please try again."
    });
  }
});

// ==========================================
// VERIFY ADD-EMAIL CODE (links the email)
// ==========================================

router.post("/verify-add-email", authMiddleware, codeVerifyLimiter, async (req, res) => {
  try {
    const { email, code } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Email and verification code are required."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const { record, status, message } = await checkVerificationCode(
      normalizedEmail,
      "add-email",
      code
    );

    if (!record) {
      return res.status(status).json({ message });
    }

    if (!record.userId || String(record.userId) !== String(req.userId)) {
      return res.status(400).json({
        message: "This code was not requested for your account."
      });
    }

    const user = await User.findById(req.userId);

    if (!user) {
      await record.deleteOne();
      return res.status(404).json({
        message: "User not found."
      });
    }

    if (
      normalizedEmail === user.email ||
      user.additionalEmails.some(entry => entry.email === normalizedEmail)
    ) {
      await record.deleteOne();
      return res.status(409).json({
        message: "This email is already linked to your account."
      });
    }

    if (user.additionalEmails.length >= 1) {
      await record.deleteOne();
      return res.status(409).json({
        message: "Only one recovery email can be linked to an account. Remove the existing one first."
      });
    }

    const owner = await findUserByAnyEmail(normalizedEmail);

    if (owner) {
      await record.deleteOne();
      return res.status(409).json({
        message: "This email is already linked to an account."
      });
    }

    user.additionalEmails.push({ email: normalizedEmail, verified: true });
    await user.save();
    await record.deleteOne();

    const updatedUser = await User.findById(req.userId).select("-password");

    return res.status(200).json({
      message: "Email address added successfully.",
      user: updatedUser
    });

  } catch (error) {
    console.error("Verify add-email error:", error);
    return res.status(500).json({
      message: "Could not verify the code. Please try again."
    });
  }
});

// ==========================================
// REMOVE AN ADDITIONAL EMAIL
// ==========================================

router.delete("/additional-email", authMiddleware, async (req, res) => {
  try {
    const { email } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Email is required."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    const before = user.additionalEmails.length;
    user.additionalEmails = user.additionalEmails.filter(
      entry => entry.email !== normalizedEmail
    );

    if (user.additionalEmails.length === before) {
      return res.status(404).json({
        message: "That email is not linked to your account."
      });
    }

    await user.save();
    await VerificationCode.deleteOne({
      email: normalizedEmail,
      purpose: "add-email",
      userId: req.userId
    });

    const updatedUser = await User.findById(req.userId).select("-password");

    return res.status(200).json({
      message: "Email address removed from your account.",
      user: updatedUser
    });
  } catch (error) {
    console.error("Remove additional email error:", error);
    return res.status(500).json({
      message: "Could not remove that email. Please try again."
    });
  }
});

// ==========================================
// DELETE ACCOUNT (all user data + logout)
// ==========================================

router.delete("/account", authMiddleware, async (req, res) => {
  try {
    const { password } = req.body;

    if (typeof password !== "string" || !password) {
      return res.status(400).json({
        message: "Please enter your password to confirm deletion."
      });
    }

    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
      return res.status(401).json({
        message: "Current password is incorrect."
      });
    }

    const userId = user._id;
    const primaryEmail = user.email;

    await Promise.all([
      Expense.deleteMany({ user: userId }),
      Income.deleteMany({ user: userId }),
      Bill.deleteMany({ user: userId }),
      Subscription.deleteMany({ user: userId }),
      SavingsGoal.deleteMany({ user: userId }),
      Budget.deleteMany({ user: userId }),
      Notification.deleteMany({ user: userId }),
      VerificationCode.deleteMany({
        $or: [
          { userId },
          { email: primaryEmail, purpose: "register" }
        ]
      })
    ]);

    await User.deleteOne({ _id: userId });

    res.clearCookie("centsToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/"
    });

    return res.status(200).json({
      message: "Your account and all its data have been deleted."
    });

  } catch (error) {
    console.error("Account deletion error:", error);
    return res.status(500).json({
      message: "Could not delete your account. Please try again."
    });
  }
});

// ==========================================
// USER LOGOUT
// ==========================================

router.post("/logout", (req, res) => {
  res.clearCookie("centsToken", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/"
  });

  return res.status(200).json({
    message: "Logout successful."
  });
});

module.exports = router;