import api from '../../api/axios';
import useAction from './useAction';
import { useAuth } from '../../context/AuthContext';
import { card, primary, muted, heading, when } from './ui';

const load = async () => {
  const [rides, payments] = await Promise.all([api.get('/active-rides/history'), api.get('/payment/history')]);
  return { rides: rides.data, bookings: payments.data.bookings };
};

export default function History() {
  const { user } = useAuth();
  const { data, message, run } = useAction(load);
  if (!data) return <p className={muted}>{message || 'Loading history…'}</p>;

  const row = (item, route, date, amount, paid, settleUrl, canSettle) => (
    <div key={item._id} className={card}>
      <p className="font-bold text-sm">{route?.startLocation} → {route?.endLocation}</p>
      <p className={muted}>{when(date)}, Tk {amount}, {item.paymentMethod}, {paid ? 'paid' : 'not paid yet'}</p>
      {item.transactionReference && <p className={`${muted} font-mono`}>{item.transactionReference}</p>}
      {canSettle && <button className={`${primary} mt-2`} onClick={() => run(() => api.patch(settleUrl), 'Payment recorded.')}>Pay Tk {amount} now</button>}
    </div>
  );

  return (
    <div className="space-y-3">
      <h2 className={heading}>Completed rides</h2>
      {message && <p role="status" className={muted}>{message}</p>}
      {data.rides.length === 0 && <p className={muted}>No completed rides yet.</p>}
      {data.rides.map((r) => row(r, r.request, r.createdAt, r.fare, r.paymentStatus === 'Paid',
        `/active-rides/${r._id}/settle-payment`, r.paymentStatus !== 'Paid' && r.passenger?._id === user.id))}
      <h2 className={`${heading} pt-3`}>Seat booking payments</h2>
      {data.bookings.length === 0 && <p className={muted}>No booking payments yet.</p>}
      {data.bookings.map((b) => row(b, b.ride, b.createdAt, b.amount, b.paymentStatus === 'Paid',
        `/bookings/${b._id}/settle-payment`, b.paymentStatus !== 'Paid' && b.status === 'Confirmed'))}
    </div>
  );
}
