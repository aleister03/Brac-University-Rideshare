import { useEffect, useRef, useState } from 'react';
import socket from '../../api/socket';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';

export default function ChatBox({ rideId, otherName }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    // Load history
    api.get(`/chat/${rideId}`).then(r => setMessages(r.data)).catch(() => {});

    const handleMsg = (msg) => {
      if (msg.bookingId === rideId) setMessages(prev => [...prev, msg]);
    };
    socket.on('receive_message', handleMsg);

    return () => socket.off('receive_message', handleMsg);
  }, [rideId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    await api.post('/chat', { bookingId: rideId, message: text.trim() });
    setText('');
  };

  return (
    <div className="flex flex-col h-80">
      <div className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-2">💬 Chat with {otherName}</div>
      <div className="flex-1 overflow-y-auto space-y-2 border border-slate-200 dark:border-slate-700 rounded-xl p-3 bg-slate-50 dark:bg-slate-950 mb-2">
        {messages.length === 0 && <p className="text-gray-400 text-xs text-center pt-4">No messages yet</p>}
        {messages.map((msg, i) => {
          const isMine = msg.sender === user.id || msg.senderName === user.name;
          return (
            <div key={i} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-xs px-3 py-2 rounded-2xl text-sm ${isMine ? 'bg-indigo-600 text-white rounded-br-sm' : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm'}`}>
                {!isMine && <div className="text-xs font-medium text-indigo-600 dark:text-indigo-300 mb-0.5">{msg.senderName}</div>}
                <div>{msg.message}</div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
      <form onSubmit={sendMessage} className="flex gap-2">
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Type a message..."
          className="flex-1 min-w-0 px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
        <button type="submit" className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-sm hover:bg-indigo-700">Send</button>
      </form>
    </div>
  );
}
