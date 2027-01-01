import { useState } from 'react';
import { CAMPUS_LOCATIONS } from '../../constants/locations';
import { input, primary, secondary, toLocalInput } from './ui';

// One form for both post types: a rider's scheduled ride and a passenger's request
export default function RideForm({ isOffer, initial, vehicles = [], submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState({
    startLocation: initial?.startLocation || '',
    endLocation: initial?.endLocation || '',
    time: toLocalInput(initial?.rideDateTime || initial?.scheduledTime),
    seats: initial?.seats ?? initial?.seatsNeeded ?? 1,
    fare: initial?.fare ?? '',
    vehicle: initial?.vehicle?._id || initial?.vehicle || vehicles[0]?._id || '',
  });
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }), className: input, required: true });

  const submit = (e) => {
    e.preventDefault();
    const { startLocation, endLocation } = form;
    const time = new Date(form.time).toISOString();
    onSubmit(isOffer
      ? { startLocation, endLocation, rideDateTime: time, seats: +form.seats, fare: +form.fare, ...(form.vehicle && { vehicle: form.vehicle }) }
      : { startLocation, endLocation, scheduledTime: time, seatsNeeded: +form.seats });
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <datalist id="campus-places">{CAMPUS_LOCATIONS.map((l) => <option key={l.id} value={l.name} />)}</datalist>
      <input {...bind('startLocation')} list="campus-places" placeholder="From" />
      <input {...bind('endLocation')} list="campus-places" placeholder="To" />
      <input {...bind('time')} type="datetime-local" aria-label="Departure time" />
      <div className="flex gap-2">
        <input {...bind('seats')} type="number" min="1" max="4" aria-label="Seats" placeholder="Seats" />
        {isOffer && <input {...bind('fare')} type="number" min="1" placeholder="Fare per seat (Tk)" />}
      </div>
      {isOffer && vehicles.length > 0 && (
        <select {...bind('vehicle')} aria-label="Vehicle">
          {vehicles.map((v) => <option key={v._id} value={v._id}>{v.vehicleType}, {v.licensePlate}</option>)}
        </select>
      )}
      <div className="flex gap-2">
        <button type="submit" className={primary}>{submitLabel}</button>
        {onCancel && <button type="button" onClick={onCancel} className={secondary}>Discard changes</button>}
      </div>
    </form>
  );
}
