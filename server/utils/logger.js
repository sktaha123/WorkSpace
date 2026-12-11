// Minimal structured logger: one JSON object per line on stdout/stderr, so Render's log search
// and any future log drain can filter by field. Never pass request bodies, headers or tokens in.

const write = (level, msg, fields) => {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...fields });
  (level === 'error' || level === 'warn' ? process.stderr : process.stdout).write(line + '\n');
};

module.exports = {
  info: (msg, fields = {}) => write('info', msg, fields),
  warn: (msg, fields = {}) => write('warn', msg, fields),
  error: (msg, fields = {}) => write('error', msg, fields),
};
