const isText = (v, max = 200) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isOptionalText = (v, max = 200) => v === undefined || (typeof v === 'string' && v.length <= max);
const isPositive = (v) => typeof v !== 'boolean' && Number.isFinite(Number(v)) && Number(v) > 0;
const isCoordinate = (lat, lng) =>
  typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
const PAYMENT_METHODS = ['Cash', 'Card', 'Bkash', 'Nagad', 'Pay Later'];

module.exports = { isText, isOptionalText, isPositive, isCoordinate, PAYMENT_METHODS };
