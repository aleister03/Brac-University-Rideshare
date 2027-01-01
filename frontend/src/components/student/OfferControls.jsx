import { useState } from 'react';
import api from '../../api/axios';
import { input, primary, danger, errorText } from './ui';

// Rider's update / withdraw controls for one pending fare offer
export default function OfferControls({ offer, onChange }) {
  const [fare, setFare] = useState(String(offer.fare));
  const [error, setError] = useState('');

  const act = async (request) => {
    setError('');
    try {
      await request();
      await onChange();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div className="mt-2" onClick={(e) => e.stopPropagation()}>
      <div className="flex gap-2 items-center">
        <input className={`${input} !w-24`} inputMode="numeric" aria-label="New fare" value={fare} onChange={(e) => setFare(e.target.value.replace(/\D/g, ''))} />
        <button className={primary} disabled={!+fare || +fare === offer.fare} onClick={() => act(() => api.put(`/ride-offers/${offer._id}`, { fare: +fare }))}>Update fare</button>
        <button className={danger} onClick={() => act(() => api.patch(`/ride-offers/${offer._id}/withdraw`))}>Withdraw</button>
      </div>
      {error && <p role="alert" className="text-xs text-rose-500 mt-1">{error}</p>}
    </div>
  );
}
