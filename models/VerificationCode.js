const mongoose = require("mongoose");

// Short-lived verification codes for registration and for linking an
// additional email to an existing account. Only a hash of the code is
// stored; records expire automatically via the TTL index on expiresAt.
const verificationCodeSchema = new mongoose.Schema({

  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  },

  purpose: {
    type: String,
    required: true,
    enum: ["register", "add-email"]
  },

  codeHash: {
    type: String,
    required: true
  },

  // Fingerprint of the code itself (see utils/verification). The unique
  // sparse index below makes MongoDB atomically reject any duplicate
  // active code, even during simultaneous requests.
  codeKey: {
    type: String,
    required: true
  },

  // Owner account for "add-email" codes.
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  },

  // Pending registration details for "register" codes (password pre-hashed).
  name: {
    type: String,
    default: ""
  },

  passwordHash: {
    type: String,
    default: ""
  },

  attempts: {
    type: Number,
    default: 0,
    min: 0
  },

  expiresAt: {
    type: Date,
    required: true
  }

}, { timestamps: true });

verificationCodeSchema.index(
  { email: 1, purpose: 1 },
  { unique: true }
);
verificationCodeSchema.index(
  { codeKey: 1 },
  { unique: true, sparse: true }
);
verificationCodeSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

module.exports = mongoose.model("VerificationCode", verificationCodeSchema);
