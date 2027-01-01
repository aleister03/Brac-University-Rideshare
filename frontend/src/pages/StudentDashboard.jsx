import { useState } from 'react';
import Layout from '../components/Layout';
import PassengerView from '../components/student/PassengerView';
import RiderView from '../components/student/RiderView';
import FeedbackForm from '../components/student/FeedbackForm';
import Notifications from '../components/student/Notifications';
import CommunityFeed from '../components/student/CommunityFeed';
import MyPosts from '../components/student/MyPosts';
import History from '../components/student/History';
import Vehicles from '../components/student/Vehicles';
import EmergencyContact from '../components/student/EmergencyContact';
import { useAuth } from '../context/AuthContext';

const pages = {
  feed: CommunityFeed,
  posts: MyPosts,
  history: History,
  vehicles: Vehicles,
  safety: EmergencyContact,
  notifications: Notifications,
  feedback: FeedbackForm,
};

export default function StudentDashboard() {
  const [activeTab, setActiveTab] = useState('main');
  const { sessionRole } = useAuth();
  const isRider = sessionRole === 'Rider';

  const navItems = [
    { key: 'main', label: isRider ? 'Drive' : 'Book a ride', icon: isRider ? '🏍️' : '🗺️' },
    { key: 'feed', label: 'Feed', icon: '📰' },
    { key: 'posts', label: 'My posts', icon: '📝' },
    { key: 'history', label: 'History', icon: '🧾' },
    ...(isRider ? [{ key: 'vehicles', label: 'Vehicles', icon: '🚗' }] : []),
    { key: 'safety', label: 'Emergency contact', icon: '🛡️' },
    { key: 'notifications', label: 'Notifications', icon: '🔔' },
    { key: 'feedback', label: 'Feedback', icon: '⭐' },
  ];
  // Vehicles is rider-only, so fall back to the map after switching roles
  const tab = navItems.some((n) => n.key === activeTab) ? activeTab : 'main';
  const Page = pages[tab];

  return (
    <Layout navItems={navItems} activeTab={tab} setActiveTab={setActiveTab}>
      <div className="h-full flex flex-col">
        <nav className="shrink-0 flex gap-1 overflow-x-auto px-3 py-2 border-b border-slate-200 dark:border-slate-800">
          {navItems.map((n) => (
            <button key={n.key} onClick={() => setActiveTab(n.key)} aria-current={tab === n.key ? 'page' : undefined}
              className={`whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${tab === n.key ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400'}`}>
              {n.label}
            </button>
          ))}
        </nav>
        <div className="flex-1 min-h-0">
          {tab === 'main' ? (
            isRider ? <RiderView /> : <PassengerView />
          ) : (
            <div className="h-full overflow-y-auto p-4 sm:p-8">
              <div className="max-w-xl mx-auto"><Page key={sessionRole} /></div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
