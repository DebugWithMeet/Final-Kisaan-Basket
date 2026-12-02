// Shared helper to normalize payment status across new and legacy orders
const resolveOrderPaymentStatus = (order) => {
  if (order.paymentStatus === 'SUCCESS' || order.paymentStatus === 'FAILED') {
    return order.paymentStatus;
  }

  const method = (order.paymentMethod || 'COD').toUpperCase();
  const orderStatus = (order.status || 'PENDING').toUpperCase();

  if (['ONLINE', 'UPI'].includes(method)) {
    if (order.paymentId) return 'SUCCESS';
    if (['CANCELLED', 'REJECTED'].includes(orderStatus)) return 'FAILED';
    return 'PENDING';
  }

  // COD
  if (orderStatus === 'DELIVERED') return 'SUCCESS';
  if (['CANCELLED', 'REJECTED'].includes(orderStatus)) return 'FAILED';
  return 'PENDING';
};

module.exports = { resolveOrderPaymentStatus };
