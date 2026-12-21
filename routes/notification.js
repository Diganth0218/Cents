const express = require("express");
const mongoose = require("mongoose");

const Notification = require("../models/Notification");
const Bill = require("../models/Bill");
const Subscription = require("../models/Subscription");
const SavingsGoal = require("../models/SavingsGoal");
const User = require("../models/User");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

const CURRENCY_LOCALES = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB"
};

function makeMoney(currency) {
  const code = CURRENCY_LOCALES[currency] ? currency : "INR";
  return amount =>
    new Intl.NumberFormat(CURRENCY_LOCALES[code], {
      style: "currency",
      currency: code,
      maximumFractionDigits: 2
    }).format(Number(amount) || 0);
}

const dateKey = value => String(value || "").slice(0, 10);

function dayDifference(fromKey, toKey) {
  const from = Date.parse(fromKey);
  const to = Date.parse(toKey);
  if (Number.isNaN(from) || Number.isNaN(to)) return null;
  return Math.round((to - from) / 86400000);
}

const formatDateLabel = value =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });

// Build the alerts a user's current records should have, upserting each by
// its dedupeKey so repeated syncs never create duplicates (and a dismissed
// alert stays dismissed).
async function generateNotifications(userId) {
  const user = await User.findById(userId).select("preferences");
  const money = makeMoney(user?.preferences?.currency);

  const todayKey = new Date().toISOString().slice(0, 10);
  const [bills, subscriptions, goals] = await Promise.all([
    Bill.find({ user: userId }),
    Subscription.find({ user: userId }),
    SavingsGoal.find({ user: userId })
  ]);

  const candidates = [];

  bills.forEach(bill => {
    if (bill.status === "Paid") return;

    const dueKey = dateKey(bill.dueDate);
    const days = dayDifference(todayKey, dueKey);
    if (days === null) return;

    if (days < 0) {
      candidates.push({
        type: "Bill",
        title: `${bill.title} is overdue`,
        message: `Payment of ${money(bill.amount)} was due on ${formatDateLabel(bill.dueDate)}.`,
        status: "Overdue",
        date: bill.dueDate,
        href: "/bills",
        refId: String(bill._id),
        dedupeKey: `bill:${bill._id}:${dueKey}:Overdue`
      });
    } else if (days === 0 || (Number(bill.reminderDays) > 0 && days <= Number(bill.reminderDays))) {
      candidates.push({
        type: "Bill",
        title: days === 0 ? `${bill.title} is due today` : `${bill.title} payment is approaching`,
        message: `Payment of ${money(bill.amount)} is due ${days === 0 ? "today" : `in ${days} day(s)`}.`,
        status: "Upcoming",
        date: bill.dueDate,
        href: "/bills",
        refId: String(bill._id),
        dedupeKey: `bill:${bill._id}:${dueKey}:Upcoming`
      });
    }
  });

  subscriptions.forEach(subscription => {
    if (subscription.status !== "Active") return;

    const renewalKey = dateKey(subscription.nextRenewalDate);
    const days = dayDifference(todayKey, renewalKey);
    if (days === null) return;

    if (days < 0) {
      candidates.push({
        type: "Subscription",
        title: `${subscription.name} renewal date has passed`,
        message: `Check the renewal status of ${subscription.provider || subscription.name}.`,
        status: "Overdue",
        date: subscription.nextRenewalDate,
        href: "/subscriptions",
        refId: String(subscription._id),
        dedupeKey: `subscription:${subscription._id}:${renewalKey}:Overdue`
      });
    } else if (days === 0 || (Number(subscription.reminderDays) > 0 && days <= Number(subscription.reminderDays))) {
      candidates.push({
        type: "Subscription",
        title: days === 0 ? `${subscription.name} renews today` : `${subscription.name} renewal is approaching`,
        message: `A ${String(subscription.billingCycle).toLowerCase()} payment of ${money(subscription.amount)} is scheduled ${days === 0 ? "today" : `in ${days} day(s)`}.`,
        status: "Upcoming",
        date: subscription.nextRenewalDate,
        href: "/subscriptions",
        refId: String(subscription._id),
        dedupeKey: `subscription:${subscription._id}:${renewalKey}:Upcoming`
      });
    }
  });

  goals.forEach(goal => {
    const current = Number(goal.currentAmount) || 0;
    const target = Number(goal.targetAmount) || 0;
    const targetKey = dateKey(goal.targetDate);

    if (goal.status === "Completed" || (target > 0 && current >= target)) {
      candidates.push({
        type: "Savings",
        title: `${goal.title} goal achieved!`,
        message: `You have reached your savings target of ${money(target)}.`,
        status: "Savings",
        date: goal.updatedAt || new Date(),
        href: "/income",
        refId: String(goal._id),
        dedupeKey: `savings:${goal._id}:completed`
      });
      return;
    }

    const days = dayDifference(todayKey, targetKey);

    if (days !== null && days < 0) {
      candidates.push({
        type: "Savings",
        title: `${goal.title} target date has passed`,
        message: `Your goal is ${money(Math.max(0, target - current))} away from completion.`,
        status: "Overdue",
        date: goal.targetDate,
        href: "/income",
        refId: String(goal._id),
        dedupeKey: `savings:${goal._id}:passed:${targetKey}`
      });
    } else if (days !== null && days <= 7) {
      candidates.push({
        type: "Savings",
        title: `${goal.title} target date is approaching`,
        message: `Your savings target is scheduled for ${formatDateLabel(goal.targetDate)}.`,
        status: "Savings",
        date: goal.targetDate,
        href: "/income",
        refId: String(goal._id),
        dedupeKey: `savings:${goal._id}:due:${targetKey}`
      });
    } else if (target > 0 && current / target >= 0.8) {
      candidates.push({
        type: "Savings",
        title: `You're close to your ${goal.title} goal`,
        message: `You've saved ${Math.round((current / target) * 100)}% of your target.`,
        status: "Savings",
        date: new Date(),
        href: "/income",
        refId: String(goal._id),
        dedupeKey: `savings:${goal._id}:close`
      });
    }
  });

  for (const candidate of candidates) {
    await Notification.findOneAndUpdate(
      { user: userId, dedupeKey: candidate.dedupeKey },
      {
        $setOnInsert: {
          ...candidate,
          user: userId,
          isRead: false,
          isDismissed: false
        }
      },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }

  return candidates.length;
}

async function listNotifications(userId, { unreadOnly = false } = {}) {
  const filter = { user: userId, isDismissed: false };
  if (unreadOnly) filter.isRead = false;

  return Notification.find(filter).sort({ isRead: 1, date: 1 });
}

// GENERATE ALERTS FROM CURRENT RECORDS, THEN LIST THEM
router.post("/generate", async (req, res) => {
  try {
    await generateNotifications(req.userId);
    const notifications = await listNotifications(req.userId);

    return res.status(200).json({
      count: notifications.length,
      notifications
    });
  } catch (error) {
    console.error("Notification generation error:", error);
    return res.status(500).json({
      message: "Failed to generate notifications."
    });
  }
});

// GET NOTIFICATIONS (?unread=true for unread only)
router.get("/", async (req, res) => {
  try {
    const notifications = await listNotifications(req.userId, {
      unreadOnly: req.query.unread === "true"
    });

    return res.status(200).json({
      count: notifications.length,
      notifications
    });
  } catch (error) {
    console.error("Notification fetch error:", error);
    return res.status(500).json({
      message: "Failed to fetch notifications."
    });
  }
});

// MARK AS READ
router.patch("/:id/read", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid notification ID." });
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { isRead: true },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ message: "Notification not found." });
    }

    return res.status(200).json({
      message: "Notification marked as read.",
      notification
    });
  } catch (error) {
    console.error("Notification read error:", error);
    return res.status(500).json({
      message: "Failed to update notification."
    });
  }
});

// DISMISS
router.patch("/:id/dismiss", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid notification ID." });
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { isDismissed: true },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ message: "Notification not found." });
    }

    return res.status(200).json({
      message: "Notification dismissed.",
      notification
    });
  } catch (error) {
    console.error("Notification dismiss error:", error);
    return res.status(500).json({
      message: "Failed to dismiss notification."
    });
  }
});

module.exports = router;
