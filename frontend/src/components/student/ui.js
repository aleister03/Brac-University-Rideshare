// Shared class names and formatters for the student screens
export const card = 'rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4';
export const input = 'w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500';
const base = 'px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40 ';
export const primary = base + 'bg-indigo-600 text-white hover:bg-indigo-700';
export const secondary = base + 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700';
export const danger = base + 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100';
export const muted = 'text-xs text-slate-500 dark:text-slate-400';
export const heading = 'text-xl font-black font-heading text-slate-900 dark:text-white';

export const when = (d) => (d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');
// value for <input type="datetime-local"> in the viewer's own time zone
export const toLocalInput = (d) => (d ? new Date(new Date(d) - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
export const errorText = (err) => err.response?.data?.message || err.message || 'Something went wrong';
