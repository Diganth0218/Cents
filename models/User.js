
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  // Extra email addresses linked to this account (each verified by code).
  additionalEmails: [{
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    verified: {
      type: Boolean,
      default: true
    },
    addedAt: {
      type: Date,
      default: Date.now
    }
  }],
  // Profile picture stored as a base64 data URL (validated on upload).
  profilePic: {
    type: String,
    default: ""
  },
  preferences: {
    currency: {
      type: String,
      enum: ["INR", "USD", "EUR", "GBP"],
      default: "INR"
    },
    greetingEnabled: {
      type: Boolean,
      default: true
    }
  }
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);
