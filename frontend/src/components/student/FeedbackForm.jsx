import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { input, primary, muted, heading, when, errorText } from './ui';

export default function FeedbackForm() {
  const { user } = useAuth();
  const [rides, setRides] = useState([]);
  const [form, setForm] = useState({ rideId: '', rating: 5, comment: '' });
  const [message, setMessage] = useState('');

  // Feedback is stored against completed rides where this user was the passenger
  useEffect(() => {
    api.get('/active-rides/history')
      .then((r) => setRides(r.data.filter((ride) => ride.passenger?._id === user.id)))
      .catch((e) => setMessage(errorText(e)));
  }, [user.id]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/feedback', form);
      setMessage('Feedback submitted.');
      setForm({ rideId: '', rating: 5, comment: '' });
    } catch (err) {
      setMessage(errorText(err));
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <h2 className={heading}>Leave feedback</h2>
      <select className={input} required value={form.rideId} aria-label="Ride" onChange={(e) => setForm({ ...form, rideId: e.target.value })}>
        <option value="">Choose a completed ride</option>
        {rides.map((r) => <option key={r._id} value={r._id}>{r.request?.startLocation} → {r.request?.endLocation}, {when(r.createdAt)}</option>)}
      </select>
      <label className="block text-sm">Rating: {form.rating}/5
        <input type="range" min="1" max="5" value={form.rating} onChange={(e) => setForm({ ...form, rating: +e.target.value })} className="w-full accent-indigo-600" />
      </label>
      <textarea className={input} rows={3} placeholder="How was the ride?" value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
      <button className={primary}>Submit feedback</button>
      {message && <p role="status" className={muted}>{message}</p>}
    </form>
  );
}
