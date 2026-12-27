const test = require('node:test');
const assert = require('node:assert/strict');

let tables;
let files;
let removeFails;
let calls;
const stub = (path, exports) => { const file = require.resolve(path); require.cache[file] = { id: file, filename: file, loaded: true, exports }; };
const query = (table) => {
  let rows = tables[table] || [];
  const b = {
    select: () => b, order: () => b, lte: (_, day) => { calls.push(['before', day]); return b; }, limit: async () => ({ data: rows, error: null }),
    eq: (k, v) => { rows = rows.filter((r) => !(k in r) || r[k] === v); return b; },
    single: async () => ({ data: rows[0], error: null }),
    in: async (k, ids) => ({ data: rows.filter((r) => ids.includes(r[k])), error: null }),
    range: async (from, to) => ({ data: rows.slice(from, to + 1), error: tables.failing === table ? new Error('down') : null }),
  };
  return b;
};
// Like the real one: folders have no id, and a page has an end.
const list = async (bucket, prefix, { limit, offset, search = '' }) => {
  const start = `${bucket}/${prefix ? `${prefix}/` : ''}`;
  const found = new Map();
  files.filter((f) => f.startsWith(start)).forEach((f) => { const [first, ...rest] = f.slice(start.length).split('/'); found.set(first, rest.length ? null : 'id'); });
  return { data: [...found].map(([name, id]) => ({ name, id })).filter((f) => f.name.includes(search)).slice(offset, offset + limit), error: null };
};
stub('../config/supabase', {
  supabaseAdmin: {
    from: query,
    rpc: async (name, args) => { calls.push([name, args.p_company]); return { data: true, error: null }; },
    storage: { from: (bucket) => ({
      list: (prefix, options) => list(bucket, prefix, options),
      remove: async (paths) => {
        if (removeFails) return { error: new Error('down') };
        files = files.filter((f) => !paths.includes(f.slice(bucket.length + 1)));
        return { error: null };
      },
    }) },
  },
});
const { eraseCompanies } = require('../jobs/erase-companies');
const { companyData } = require('../utils/company-data');
const { isOpen, erasedOn } = require('../config/closing');

test.beforeEach(() => { calls = []; files = []; removeFails = false; tables = {}; });

test('nobody works in a suspended or closed company', () => {
  assert.deepEqual([{ status: 'ACTIVE' }, { status: 'SUSPENDED' }, { status: 'CLOSED' }, null].map(isOpen), [true, false, false, false]);
  assert.equal(erasedOn('2026-12-01T10:00:00Z'), '2026-12-31T10:00:00.000Z');
});

test('after 30 days every file of the company goes, and none of another', async () => {
  tables.companies = [{ id: 'acme', logo: 'https://x.co/storage/v1/object/public/worksphere-files/logos/owner_1_my%20logo.png' }];
  const many = Array.from({ length: 1005 }, (_, i) => `worksphere-private/chat/acme/c1/${i}.jpg`);
  const others = ['worksphere-private/chat/other/c2/a.jpg', 'worksphere-files/logos/other_1.png', 'worksphere-files/logos/owner_2_b.png'];
  files = [...many, ...others, 'worksphere-private/proof/acme/t1/a.jpg', 'worksphere-files/logos/owner_1_my logo.png', 'worksphere-files/logos/acme_1_old.png'];
  assert.equal(await eraseCompanies(new Date('2026-12-31T10:00:00Z')), 1);
  assert.deepEqual(files, others);
  assert.deepEqual(calls, [['before', '2026-12-01T10:00:00.000Z'], ['erase_company', 'acme']]);
});

test('when the files cannot be removed, the company waits for the next time', async () => {
  tables.companies = [{ id: 'acme', logo: null }];
  files = ['worksphere-private/proof/acme/t1/a.jpg'];
  removeFails = true;
  assert.equal(await eraseCompanies(), 0);
  assert.equal(calls.some(([name]) => name === 'erase_company'), false);
});

test('the download has every row with names, or it fails', async () => {
  tables = {
    companies: [{ id: 'acme', task_fields: [{ id: 'f', name: 'Car number', type: 'TEXT' }, { id: 'y', name: 'Paid', type: 'YESNO' }] }],
    task_sales: [{ task_id: 0, items: [{ name: 'Haircut', price: 300, qty: 2 }], total: '600.00' }],
    profiles: [{ id: 'u1', name: 'Meera' }, { id: 'u2', name: 'Ravi (left)' }],
    company_members: [{ id: 'm', user_id: 'u1', role: 'OWNER', status: 'ACTIVE' }],
    tasks: Array.from({ length: 1500 }, (_, i) => ({ id: i, title: `Task ${i}`, assigned_to: 'u2', status: 'IN_PROGRESS', verification_status: 'NONE', details: { f: 'MH 01', y: false } })),
    okr_cycles: [{ id: 'q', name: 'Q4' }],
    objectives: [{ id: 'o1', cycle_id: 'q', title: 'Grow' }, { id: 'o2', repeats: 'MONTH', title: 'Empty' }],
    key_results: [{ id: 'k', objective_id: 'o1', title: 'Shops', target_value: '10.0000' }],
    goal_entries: [{ id: 'e', key_result_id: 'k', user_id: 'u2', day: '2026-12-01', amount: '500.0000' }],
  };
  const sheets = Object.fromEntries((await companyData('acme')).map((s) => [s.name, s.rows]));
  assert.deepEqual(Object.keys(sheets), ['Tasks', 'Customers', 'Price list', 'People', 'Attendance', 'Leave', 'Paid', 'Daily count', 'Goals', 'Goal amounts']);
  assert.equal(sheets.Tasks.length, 1501);
  assert.deepEqual([sheets.Tasks[1][4], sheets.Tasks[1][6]], ['Ravi (left)', 'In progress']);
  assert.deepEqual([sheets.Tasks[1].slice(-4), sheets.Tasks[2].slice(-4)], [[600, '2 x Haircut', 'MH 01', 'No'], ['', '', 'MH 01', 'No']]);
  assert.deepEqual(sheets.Goals.slice(1).map((r) => [r[0], r[1], r[5], r[9]]), [['Q4', 'Grow', 'Shops', 10], ['Every month', 'Empty', '', '']]);
  assert.deepEqual(sheets['Goal amounts'][1], ['2026-12-01', 'Shops', 'Ravi (left)', 500, '']);
  Object.values(sheets).forEach((rows) => rows.forEach((row) => assert.equal(row.length, rows[0].length)));
  tables.failing = 'attendance';
  await assert.rejects(companyData('acme'));
});
