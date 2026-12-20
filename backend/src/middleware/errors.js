const { ZodError } = require('zod');

// Wrap async handlers so rejected promises reach the error middleware
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return res.status(400).json({ error: `${first.path.join('.') || 'Input'}: ${first.message}` });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.code === '23505') return res.status(409).json({ error: 'That value is already in use.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
}

module.exports = { wrap, HttpError, errorHandler };
