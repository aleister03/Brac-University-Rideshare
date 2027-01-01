import { useState } from 'react';
import api from '../../api/axios';
import useAction from './useAction';
import { card, input, primary, secondary, danger, muted, heading } from './ui';

const load = () => api.get('/vehicles/mine').then((r) => r.data);
const empty = { vehicleType: 'Bike', licensePlate: '' };

export default function Vehicles() {
  const { data: vehicles, message, run } = useAction(load);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const reset = () => { setForm(empty); setEditing(null); };

  const submit = async (e) => {
    e.preventDefault();
    const ok = await run(() => (editing ? api.put(`/vehicles/${editing}`, form) : api.post('/vehicles', form)), 'Vehicle saved.');
    if (ok) reset();
  };

  return (
    <div className="space-y-3">
      <h2 className={heading}>My vehicles</h2>
      {message && <p role="status" className={muted}>{message}</p>}
      <form onSubmit={submit} className="space-y-2">
        <select className={input} aria-label="Vehicle type" value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}>
          <option>Bike</option>
          <option>Car</option>
        </select>
        <input className={input} required placeholder="License plate" value={form.licensePlate} onChange={(e) => setForm({ ...form, licensePlate: e.target.value })} />
        <div className="flex gap-2">
          <button className={primary}>{editing ? 'Save changes' : 'Add vehicle'}</button>
          {editing && <button type="button" className={secondary} onClick={reset}>Discard changes</button>}
        </div>
      </form>
      {vehicles?.length === 0 && <p className={muted}>No vehicles added yet.</p>}
      {vehicles?.map((v) => (
        <div key={v._id} className={`${card} flex justify-between items-center gap-2`}>
          <span className="text-sm font-bold">{v.vehicleType}, {v.licensePlate}</span>
          <span className="flex gap-2">
            <button className={secondary} onClick={() => { setEditing(v._id); setForm({ vehicleType: v.vehicleType, licensePlate: v.licensePlate }); }}>Edit</button>
            <button className={danger} onClick={() => run(() => api.delete(`/vehicles/${v._id}`), 'Vehicle removed.')}>Remove</button>
          </span>
        </div>
      ))}
    </div>
  );
}
