
const express = require("express");
const mongoose = require("mongoose");

const Subscription = require("../models/Subscription");
const Expense = require("../models/Expense");
const Notification = require("../models/Notification");
const authMiddleware = require("../middleware/authMiddleware");
const { buildListQuery } = require("../utils/listQuery");

const router = express.Router();

// Protect every subscription route
router.use(authMiddleware);

const allowedFields = [
  "name",
  "provider",
  "category",
  "amount",
  "billingCycle",
  "startDate",
  "nextRenewalDate",
  "status",
  "reminderDays",
  "notes"
];

const handleError = (res, error, message) => {
  if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      message: error.message
    });
  }

  console.error(message, error);

  return res.status(500).json({
    message
  });
};

const isValidDate = value =>
  !Number.isNaN(new Date(value).getTime());

// Subscription categories that Expense does not have map to its closest match.
const EXPENSE_CATEGORY_MAP = {
  Entertainment: "Entertainment",
  Music: "Entertainment",
  Software: "Other",
  Education: "Education",
  Gaming: "Entertainment",
  Shopping: "Shopping",
  Other: "Other"
};

const advanceCycle = (date, billingCycle) => {
  const next = new Date(date);
  if (billingCycle === "Yearly") {
    next.setFullYear(next.getFullYear() + 1);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next;
};


// CREATE SUBSCRIPTION
router.post("/", async (req, res) => {
  try {
    const {
      name,
      provider,
      category,
      amount,
      billingCycle,
      startDate,
      nextRenewalDate,
      status,
      reminderDays,
      notes
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      !category ||
      amount === undefined ||
      amount === null ||
      amount === "" ||
      !billingCycle ||
      !startDate ||
      !nextRenewalDate
    ) {
      return res.status(400).json({
        message: "Please provide all required subscription details."
      });
    }

    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        message: "Amount must be a valid positive number."
      });
    }

    if (
      !isValidDate(startDate) ||
      !isValidDate(nextRenewalDate)
    ) {
      return res.status(400).json({
        message: "Please provide valid subscription dates."
      });
    }

    if (new Date(nextRenewalDate) < new Date(startDate)) {
      return res.status(400).json({
        message: "Next renewal date cannot be before the start date."
      });
    }

    const subscription = await Subscription.create({
      user: req.userId,
      name: name.trim(),
      provider,
      category,
      amount: numericAmount,
      billingCycle,
      startDate,
      nextRenewalDate,
      status,
      reminderDays,
      notes
    });

    return res.status(201).json({
      message: "Subscription added successfully.",
      subscription
    });

  } catch (error) {
    return handleError(res, error, "Could not add subscription.");
  }
});


// GET ALL SUBSCRIPTIONS
router.get("/", async (req, res) => {
  try {
    const { filter, limit, skip, error } = buildListQuery(req.query, "nextRenewalDate");

    if (error) {
      return res.status(400).json({ message: error });
    }

    let query = Subscription.find({
      user: req.userId,
      ...filter
    }).sort({ nextRenewalDate: 1 });

    if (skip) query = query.skip(skip);
    if (limit) query = query.limit(limit);

    const subscriptions = await query;

    return res.status(200).json({
      count: subscriptions.length,
      subscriptions
    });

  } catch (error) {
    return handleError(res, error, "Could not fetch subscriptions.");
  }
});


// GET ONE SUBSCRIPTION
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid subscription ID."
      });
    }

    const subscription = await Subscription.findOne({
      _id: id,
      user: req.userId
    });

    if (!subscription) {
      return res.status(404).json({
        message: "Subscription not found."
      });
    }

    return res.status(200).json({
      subscription
    });

  } catch (error) {
    return handleError(res, error, "Could not fetch subscription.");
  }
});


// UPDATE SUBSCRIPTION
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid subscription ID."
      });
    }

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "No valid fields provided for update."
      });
    }

    if (updates.name !== undefined) {
      if (
        typeof updates.name !== "string" ||
        !updates.name.trim()
      ) {
        return res.status(400).json({
          message: "Subscription name cannot be empty."
        });
      }

      updates.name = updates.name.trim();
    }

    if (updates.amount !== undefined) {
      const numericAmount = Number(updates.amount);

      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        return res.status(400).json({
          message: "Amount must be a valid positive number."
        });
      }

      updates.amount = numericAmount;
    }

    if (
      updates.startDate !== undefined &&
      !isValidDate(updates.startDate)
    ) {
      return res.status(400).json({
        message: "Invalid start date."
      });
    }

    if (
      updates.nextRenewalDate !== undefined &&
      !isValidDate(updates.nextRenewalDate)
    ) {
      return res.status(400).json({
        message: "Invalid next renewal date."
      });
    }

    // Check the combined dates, including unchanged existing values.
    const existing = await Subscription.findOne({
      _id: id,
      user: req.userId
    });

    if (!existing) {
      return res.status(404).json({
        message: "Subscription not found."
      });
    }

    const finalStartDate = updates.startDate ?? existing.startDate;
    const finalRenewalDate =
      updates.nextRenewalDate ?? existing.nextRenewalDate;

    if (new Date(finalRenewalDate) < new Date(finalStartDate)) {
      return res.status(400).json({
        message: "Next renewal date cannot be before the start date."
      });
    }

    const subscription = await Subscription.findOneAndUpdate(
      {
        _id: id,
        user: req.userId
      },
      updates,
      {
        new: true,
        runValidators: true
      }
    );

    return res.status(200).json({
      message: "Subscription updated successfully.",
      subscription
    });

  } catch (error) {
    return handleError(res, error, "Could not update subscription.");
  }
});


// MARK RENEWED: log the payment as an expense and roll the renewal date
// forward to the next cycle (skipping any cycles already past).
router.post("/:id/mark-renewed", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid subscription ID."
      });
    }

    const subscription = await Subscription.findOne({
      _id: id,
      user: req.userId
    });

    if (!subscription) {
      return res.status(404).json({
        message: "Subscription not found."
      });
    }

    if (subscription.status !== "Active") {
      return res.status(400).json({
        message: "Only an active subscription can be marked as renewed."
      });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const previousRenewal = new Date(subscription.nextRenewalDate);

    let nextRenewalDate = advanceCycle(previousRenewal, subscription.billingCycle);
    while (nextRenewalDate < today) {
      nextRenewalDate = advanceCycle(nextRenewalDate, subscription.billingCycle);
    }

    subscription.nextRenewalDate = nextRenewalDate;
    await subscription.save();

    const expense = await Expense.create({
      user: req.userId,
      title: subscription.provider
        ? `${subscription.name} (${subscription.provider})`
        : subscription.name,
      amount: subscription.amount,
      category: EXPENSE_CATEGORY_MAP[subscription.category] || "Other",
      description: `Subscription renewal: ${subscription.name}`,
      // Back-date to the scheduled renewal when marking an overdue one paid.
      date: previousRenewal < today ? previousRenewal : today,
      paymentMethod: "UPI"
    });

    await Notification.deleteMany({
      user: req.userId,
      refId: String(subscription._id)
    });

    return res.status(200).json({
      message: "Subscription marked as renewed.",
      subscription,
      expense
    });
  } catch (error) {
    return handleError(res, error, "Could not mark subscription as renewed.");
  }
});

// DELETE SUBSCRIPTION
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid subscription ID."
      });
    }

    const subscription = await Subscription.findOneAndDelete({
      _id: id,
      user: req.userId
    });

    if (!subscription) {
      return res.status(404).json({
        message: "Subscription not found."
      });
    }

    return res.status(200).json({
      message: "Subscription deleted successfully."
    });

  } catch (error) {
    return handleError(res, error, "Could not delete subscription.");
  }
});

module.exports = router;
