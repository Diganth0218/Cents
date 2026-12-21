// Shared helpers for list endpoints: optional month/from/to date filtering
// plus limit/skip pagination. All parameters are optional, so existing
// callers that fetch everything keep working unchanged.

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function monthRange(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 1));
  return { start, end };
}

// Returns { filter, limit, skip } or { error } when a parameter is invalid.
// dateField is the document field the date range applies to.
function buildListQuery(query = {}, dateField = "date") {
  const filter = {};
  const range = {};

  if (query.month !== undefined) {
    if (typeof query.month !== "string" || !MONTH_PATTERN.test(query.month)) {
      return { error: "Month must be in YYYY-MM format." };
    }
    const { start, end } = monthRange(query.month);
    range.$gte = start;
    range.$lt = end;
  }

  if (query.from !== undefined) {
    const from = new Date(query.from);
    if (Number.isNaN(from.getTime())) {
      return { error: "Invalid 'from' date." };
    }
    range.$gte = from;
  }

  if (query.to !== undefined) {
    const to = new Date(query.to);
    if (Number.isNaN(to.getTime())) {
      return { error: "Invalid 'to' date." };
    }
    // Include the whole 'to' day when a plain date (YYYY-MM-DD) is given.
    if (typeof query.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.to)) {
      to.setUTCDate(to.getUTCDate() + 1);
      range.$lt = to;
    } else {
      range.$lte = to;
    }
  }

  if (Object.keys(range).length > 0) {
    filter[dateField] = range;
  }

  let limit;
  if (query.limit !== undefined) {
    limit = Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
      return { error: "Limit must be an integer between 1 and 500." };
    }
  }

  let skip = 0;
  if (query.skip !== undefined) {
    skip = Number(query.skip);
    if (!Number.isInteger(skip) || skip < 0) {
      return { error: "Skip must be a non-negative integer." };
    }
  }

  return { filter, limit, skip };
}

module.exports = { buildListQuery, monthRange, MONTH_PATTERN };
