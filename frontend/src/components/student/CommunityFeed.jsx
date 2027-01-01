import { useCallback, useState } from 'react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import useAction from './useAction';
import { card, input, primary, muted, heading, when } from './ui';

export default function CommunityFeed() {
  const { user, sessionRole } = useAuth();
  const [filters, setFilters] = useState({ location: '', date: '' });
  const loader = useCallback(
    () => api.get('/feed', { params: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) }).then((r) => r.data),
    [filters],
  );
  const { data: posts, message, run } = useAction(loader);
  const set = (key) => (e) => setFilters({ ...filters, [key]: e.target.value });

  return (
    <div className="space-y-3">
      <h2 className={heading}>Community feed</h2>
      <div className="grid sm:grid-cols-3 gap-2">
        <input value={filters.location} onChange={set('location')} className={input} placeholder="Search a place" />
        <input type="date" value={filters.date} onChange={set('date')} className={input} aria-label="Date" />
      </div>
      {message && <p role="status" className={muted}>{message}</p>}
      {posts?.length === 0 && <p className={muted}>No posts match. Clear a filter to see more.</p>}
      {posts?.map((post) => {
        const isOffer = post.postType === 'offer';
        const author = isOffer ? post.rider : post.passenger;
        return (
          <div key={post._id} className={card}>
            <p className={muted}>{author?.name} {isOffer ? 'is offering a ride' : 'needs a ride'}</p>
            <p className="font-bold text-sm my-1">{post.startLocation} → {post.endLocation}</p>
            <p className={muted}>
              {when(post.rideDateTime || post.scheduledTime)}, {isOffer ? `${post.seats} seat(s) left, Tk ${post.fare}` : `${post.seatsNeeded} seat(s) needed`}
              {post.vehicle && `, ${post.vehicle.vehicleType} ${post.vehicle.licensePlate}`}
            </p>
            {isOffer && sessionRole === 'Passenger' && author?._id !== user?.id && (
              <button className={`${primary} mt-2`} onClick={() => run(() => api.post('/bookings', { rideId: post._id }), 'Seat requested. Track it under My posts.')}>
                Request seat
              </button>
            )}
            {!isOffer && sessionRole === 'Rider' && <p className={`${muted} mt-2`}>Send a fare offer from Drive mode.</p>}
          </div>
        );
      })}
    </div>
  );
}
