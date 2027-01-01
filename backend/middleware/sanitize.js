// Rejects MongoDB operators (e.g. { "$ne": null }) sent in a body or query string
const hasOperator = (value) =>
  value !== null && typeof value === 'object' &&
  Object.entries(value).some(([k, v]) => k.startsWith('$') || k.includes('.') || hasOperator(v));

module.exports = (req, res, next) => {
  if (hasOperator(req.body) || hasOperator(req.query)) {
    return res.status(400).json({ message: 'Invalid input' });
  }
  next();
};
