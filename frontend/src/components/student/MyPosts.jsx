import { useState } from 'react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { calculateDistanceKm, estimateFare, findLocationCoords } from '../../constants/locations';
import useAction from './useAction';
import RideForm from './RideForm';
import OfferControls from './OfferControls';
import { card, primary, secondary, danger, muted, heading, when } from './ui';

const get = (url) => api.get(url).then((r) => r.data);
const loadRider = async () => {
  const [posts, seats, offers, vehicles] = await Promise.all(
    ['/rides/mine', '/bookings/for-my-rides', '/ride-offers/mine', '/vehicles/mine'].map(get));
  return { posts, seats, offers, vehicles };
};
const loadPassenger = async () => {
  const [posts, seats] = await Promise.all(['/ride-requests/mine', '/bookings/mine'].map(get));
  return { posts, seats, offers: [], vehicles: [] };
};

// New pins, distance and fare guide for an edited request
const withRoute = (body, old) => {
  const from = findLocationCoords(body.startLocation, 2);
  const to = findLocationCoords(body.endLocation, 0);
  const km = calculateDistanceKm(from.lat, from.lng, to.lat, to.lng);
  if (body.startLocation === old.startLocation && body.endLocation === old.endLocation) return body;
  return { ...body, pickupLat: from.lat, pickupLng: from.lng, dropoffLat: to.lat, dropoffLng: to.lng,
    estimatedDistance: km, estimatedFare: estimateFare(km, old.vehicleType || 'bike') };
};

export default function MyPosts() {
  const { sessionRole } = useAuth();
  const isRider = sessionRole === 'Rider';
  const { data, message, run, reload } = useAction(isRider ? loadRider : loadPassenger);
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const url = isRider ? '/rides' : '/ride-requests';

  if (!data) return <p className={muted}>{message || 'Loading your posts…'}</p>;

  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <h2 className={heading}>{isRider ? 'My scheduled rides' : 'My ride requests'}</h2>
        {isRider && <button className={primary} onClick={() => setCreating(!creating)}>{creating ? 'Close' : 'Post a ride'}</button>}
      </div>
      {message && <p role="status" className={muted}>{message}</p>}
      {creating && (
        <RideForm isOffer vehicles={data.vehicles} submitLabel="Post ride"
          onSubmit={async (body) => { if (await run(() => api.post('/rides', body), 'Ride posted.')) setCreating(false); }} />
      )}
      {data.posts.length === 0 && <p className={muted}>{isRider ? 'No rides yet. Post one to receive seat requests.' : 'No requests yet. Create one from Ride mode.'}</p>}

      {data.posts.map((post) => {
        const open = post.status === (isRider ? 'Available' : 'Open');
        return (
          <div key={post._id} className={card}>
            {editing === post._id ? (
              <RideForm isOffer={isRider} initial={post} vehicles={data.vehicles} submitLabel="Save changes" onCancel={() => setEditing(null)}
                onSubmit={async (body) => {
                  const payload = isRider ? body : withRoute(body, post);
                  if (await run(() => api.put(`${url}/${post._id}`, payload), 'Post updated.')) setEditing(null);
                }} />
            ) : (
              <>
                <p className="font-bold text-sm">{post.startLocation} → {post.endLocation}</p>
                <p className={muted}>{when(post.rideDateTime || post.scheduledTime)}, {post.status}{isRider && `, ${post.seats} seat(s), Tk ${post.fare}`}</p>
                {open && (
                  <div className="flex gap-2 mt-2">
                    <button className={secondary} onClick={() => setEditing(post._id)}>Edit</button>
                    <button className={danger} onClick={() => run(() => api.patch(`${url}/${post._id}/cancel`), 'Post cancelled.')}>Cancel post</button>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}

      <h2 className={`${heading} pt-3`}>{isRider ? 'Seat requests' : 'My seat bookings'}</h2>
      {data.seats.length === 0 && <p className={muted}>{isRider ? 'No one has asked for a seat yet.' : 'Request a seat from the community feed.'}</p>}
      {data.seats.map((b) => (
        <div key={b._id} className={card}>
          <p className="font-bold text-sm">{b.ride?.startLocation} → {b.ride?.endLocation}</p>
          <p className={muted}>
            {isRider ? `${b.passenger?.name} (${b.passenger?.phone || 'no phone'})` : `Rider: ${b.ride?.rider?.name}`}, {when(b.ride?.rideDateTime)}, Tk {b.amount}, {b.status}
            {b.status === 'Confirmed' && `, ${b.paymentStatus}${b.paymentMethod ? ` (${b.paymentMethod})` : ''}`}
          </p>
          {isRider && b.status === 'Pending' && (
            <div className="flex gap-2 mt-2">
              <button className={primary} onClick={() => run(() => api.patch(`/bookings/${b._id}/confirm`), 'Seat confirmed.')}>Confirm seat</button>
              <button className={danger} onClick={() => run(() => api.patch(`/bookings/${b._id}/reject`), 'Request rejected.')}>Reject</button>
            </div>
          )}
          {!isRider && b.status === 'Confirmed' && b.paymentStatus === 'Unpaid' && (
            <div className="flex flex-wrap gap-2 mt-2">
              {['Cash', 'Card', 'Bkash', 'Nagad', 'Pay Later'].filter((m) => m !== 'Pay Later' || b.paymentMethod !== m).map((m) => (
                <button key={m} className={secondary} onClick={() => run(() => api.patch(`/bookings/${b._id}/pay`, { paymentMethod: m }), m === 'Pay Later' ? 'Marked as pay later.' : 'Payment recorded.')}>
                  {m === 'Pay Later' ? 'Pay later' : `Pay by ${m}`}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      {isRider && (
        <>
          <h2 className={`${heading} pt-3`}>Fare offers I sent</h2>
          {data.offers.length === 0 && <p className={muted}>No offers sent yet.</p>}
          {data.offers.map((o) => (
            <div key={o._id} className={card}>
              <p className="font-bold text-sm">{o.request?.startLocation} → {o.request?.endLocation}</p>
              <p className={muted}>Tk {o.fare}, {o.status}</p>
              {o.status === 'Pending' && <OfferControls offer={o} onChange={reload} />}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
