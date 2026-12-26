// Days to change one's mind after deleting an account. The database decides with the same number (migration 47).
const KEEP_DAYS = 7;
const closesOn = (closingAt) => new Date(new Date(closingAt).getTime() + KEEP_DAYS * 86400000).toISOString();

module.exports = { KEEP_DAYS, closesOn };
