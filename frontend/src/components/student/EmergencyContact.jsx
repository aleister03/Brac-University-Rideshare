import { useEffect, useState } from 'react';
import api from '../../api/axios';
import { input, primary, muted, heading, errorText } from './ui';

export default function EmergencyContact() {
  const [form, setForm] = useState({ name: '', phone: '', relation: '' });
  const [message, setMessage] = useState('');

  useEffect(() => {
    api.get('/profile/me')
      .then((r) => r.data?.emergencyContact && setForm((f) => ({ ...f, ...r.data.emergencyContact })))
      .catch((e) => setMessage(errorText(e)));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.put('/profile/emergency-contact', form);
      setMessage('Emergency contact saved.');
    } catch (err) {
      setMessage(errorText(err));
    }
  };

  const field = (key, placeholder, type = 'text') => (
    <input className={input} type={type} required placeholder={placeholder} value={form[key] || ''}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  );

  return (
    <form onSubmit={save} className="space-y-2">
      <h2 className={heading}>Emergency contact</h2>
      <p className={muted}>Saved to your profile. The SOS button alerts campus admins, not this person, so call them yourself in an emergency.</p>
      {field('name', 'Contact name')}
      {field('phone', 'Phone number', 'tel')}
      {field('relation', 'Relationship (e.g. parent)')}
      <button className={primary}>Save contact</button>
      {message && <p role="status" className={muted}>{message}</p>}
    </form>
  );
}
