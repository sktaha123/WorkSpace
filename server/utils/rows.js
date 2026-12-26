// The database gives at most this many rows at once, and says nothing about the rest.
const PAGE = 1000;
const MOST = 20000; // a stop for a query that would never end

/**
 * Every row of a query that can grow past one page. `query` makes the query anew for each page, and its order must
 * decide between any two rows (end with the id), or rows could be missed between pages.
 */
const allRows = async (query, most = MOST) => {
  const rows = [];
  while (rows.length < most) {
    const { data, error } = await query().range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
};

module.exports = { allRows };
