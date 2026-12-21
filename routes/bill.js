
const express = require("express");
const mongoose = require("mongoose");

const Bill = require("../models/Bill");
const Notification = require("../models/Notification");
const authMiddleware = require("../middleware/authMiddleware");
const { buildListQuery } = require("../utils/listQuery");

const router = express.Router();

router.use(authMiddleware);

const allowedFields = [
  "title",
  "provider",
  "category",
  "amount",
  "dueDate",
  "status",
  "paidDate",
  "billingCycle",
  "reminderDays",
  "notes"
];

const isValidDate = value =>
  !Number.isNaN(new Date(value).getTime());

const getDateKey = date => {
  const d = new Date(date);

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
};

const getBillStatus = bill => {
  if (bill.status === "Paid") {
    return "Paid";
  }

  const today = getDateKey(new Date());
  const dueDate = new Date(bill.dueDate).toISOString().slice(0, 10);

  return dueDate < today ? "Overdue" : "Unpaid";
};

const formatBill = bill => {
  const data = bill.toObject();

  data.displayStatus = getBillStatus(bill);

  return data;
};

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


// CREATE BILL
router.post("/", async (req, res) => {
  try {
    const {
      title,
      provider,
      category,
      amount,
      dueDate,
      status,
      paidDate,
      billingCycle,
      reminderDays,
      notes
    } = req.body;

    if (
      typeof title !== "string" ||
      !title.trim() ||
      !category ||
      amount === undefined ||
      amount === null ||
      amount === "" ||
      !dueDate
    ) {
      return res.status(400).json({
        message: "Please provide all required bill details."
      });
    }

    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        message: "Amount must be a valid positive number."
      });
    }

    if (!isValidDate(dueDate)) {
      return res.status(400).json({
        message: "Please provide a valid due date."
      });
    }

    if (
      paidDate !== undefined &&
      paidDate !== null &&
      paidDate !== "" &&
      !isValidDate(paidDate)
    ) {
      return res.status(400).json({
        message: "Please provide a valid payment date."
      });
    }

    const billStatus = status || "Unpaid";

    const bill = await Bill.create({
      user: req.userId,
      title: title.trim(),
      provider,
      category,
      amount: numericAmount,
      dueDate,
      status: billStatus,
      paidDate:
        billStatus === "Paid"
          ? (paidDate || new Date())
          : null,
      billingCycle,
      reminderDays,
      notes
    });

    return res.status(201).json({
      message: "Bill added successfully.",
      bill: formatBill(bill)
    });

  } catch (error) {
    return handleError(res, error, "Failed to add bill.");
  }
});


// GET ALL USER BILLS
router.get("/", async (req, res) => {
  try {
    const { filter, limit, skip, error } = buildListQuery(req.query, "dueDate");

    if (error) {
      return res.status(400).json({ message: error });
    }

    let query = Bill.find({
      user: req.userId,
      ...filter
    }).sort({ dueDate: 1 });

    if (skip) query = query.skip(skip);
    if (limit) query = query.limit(limit);

    const bills = await query;

    const formattedBills = bills.map(formatBill);

    return res.status(200).json({
      count: formattedBills.length,
      bills: formattedBills
    });

  } catch (error) {
    return handleError(res, error, "Failed to fetch bills.");
  }
});


// GET ONE BILL
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid bill ID."
      });
    }

    const bill = await Bill.findOne({
      _id: id,
      user: req.userId
    });

    if (!bill) {
      return res.status(404).json({
        message: "Bill not found."
      });
    }

    return res.status(200).json({
      bill: formatBill(bill)
    });

  } catch (error) {
    return handleError(res, error, "Failed to fetch bill.");
  }
});


// UPDATE BILL
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid bill ID."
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

    if (updates.title !== undefined) {
      if (
        typeof updates.title !== "string" ||
        !updates.title.trim()
      ) {
        return res.status(400).json({
          message: "Bill title cannot be empty."
        });
      }

      updates.title = updates.title.trim();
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
      updates.dueDate !== undefined &&
      !isValidDate(updates.dueDate)
    ) {
      return res.status(400).json({
        message: "Invalid due date."
      });
    }

    if (
      updates.paidDate !== undefined &&
      updates.paidDate !== null &&
      updates.paidDate !== "" &&
      !isValidDate(updates.paidDate)
    ) {
      return res.status(400).json({
        message: "Invalid payment date."
      });
    }

    const existingBill = await Bill.findOne({
      _id: id,
      user: req.userId
    });

    if (!existingBill) {
      return res.status(404).json({
        message: "Bill not found."
      });
    }

    if (updates.status === "Paid") {
      updates.paidDate =
        updates.paidDate || existingBill.paidDate || new Date();
    }

    if (updates.status === "Unpaid") {
      updates.paidDate = null;
    }

    const bill = await Bill.findOneAndUpdate(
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

    // Recurring bills: paying one creates the next cycle's bill, and any
    // alerts for the paid bill are cleared.
    let nextBill = null;

    const justPaid =
      existingBill.status !== "Paid" && bill.status === "Paid";

    if (justPaid) {
      await Notification.deleteMany({
        user: req.userId,
        refId: String(bill._id)
      });

      if (bill.billingCycle === "Monthly" || bill.billingCycle === "Yearly") {
        const advance = date => {
          const next = new Date(date);
          if (bill.billingCycle === "Monthly") {
            next.setMonth(next.getMonth() + 1);
          } else {
            next.setFullYear(next.getFullYear() + 1);
          }
          return next;
        };

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let nextDueDate = advance(bill.dueDate);
        while (nextDueDate < today) {
          nextDueDate = advance(nextDueDate);
        }

        const alreadyExists = await Bill.findOne({
          user: req.userId,
          title: bill.title,
          dueDate: nextDueDate,
          billingCycle: bill.billingCycle,
          status: "Unpaid"
        });

        if (!alreadyExists) {
          nextBill = await Bill.create({
            user: req.userId,
            title: bill.title,
            provider: bill.provider,
            category: bill.category,
            amount: bill.amount,
            dueDate: nextDueDate,
            status: "Unpaid",
            paidDate: null,
            billingCycle: bill.billingCycle,
            reminderDays: bill.reminderDays,
            notes: bill.notes
          });
        }
      }
    }

    return res.status(200).json({
      message: "Bill updated successfully.",
      bill: formatBill(bill),
      ...(nextBill ? { nextBill: formatBill(nextBill) } : {})
    });

  } catch (error) {
    return handleError(res, error, "Failed to update bill.");
  }
});


// DELETE BILL
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid bill ID."
      });
    }

    const bill = await Bill.findOneAndDelete({
      _id: id,
      user: req.userId
    });

    if (!bill) {
      return res.status(404).json({
        message: "Bill not found."
      });
    }

    return res.status(200).json({
      message: "Bill deleted successfully."
    });

  } catch (error) {
    return handleError(res, error, "Failed to delete bill.");
  }
});

module.exports = router;
