import { useState } from 'react';
import api from '../../api/axios';
import { errorText } from './ui';

// Sends the user's GPS position to the admins' SOS Alerts tab
export default function SosAlert() {
  const [state, setState] = useState({ busy: false, message: '' });

  const fail = (message) => setState({ busy: false, message: `Alert not sent: ${message}. Call a hotline above.` });

  const send = () => {
    if (!navigator.geolocation) return fail('this browser cannot share location');
    setState({ busy: true, message: 'Getting your location…' });
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const ride = await api.get('/active-rides/mine').then((r) => r.data).catch(() => null);
          await api.post('/sos', { activeRideId: ride?._id, lat: coords.latitude, lng: coords.longitude });
          setState({ busy: false, message: 'Alert sent to campus admins with your location.' });
        } catch (e) {
          fail(errorText(e));
        }
      },
      (e) => fail(e.message),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div>
      <button onClick={send} disabled={state.busy} className="w-full py-4 rounded-xl font-black text-sm bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer">
        Send SOS alert now
      </button>
      {state.message && <p role="alert" className="text-xs font-bold mt-2 text-center">{state.message}</p>}
    </div>
  );
}
