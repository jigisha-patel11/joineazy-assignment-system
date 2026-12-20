export const fmtDate = (d) =>
  new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export const fmtDay = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export function dueLabel(d) {
  const diff = new Date(d).getTime() - Date.now();
  const days = Math.ceil(diff / 86400000);
  if (diff < 0) {
    const ago = Math.max(1, Math.floor(-diff / 86400000));
    return { text: ago === 1 ? 'Overdue by 1 day' : `Overdue by ${ago} days`, overdue: true };
  }
  if (days === 0) return { text: 'Due today', overdue: false };
  return { text: days === 1 ? 'Due tomorrow' : `Due in ${days} days`, overdue: false };
}

// value for <input type="datetime-local">
export function toLocalInput(d) {
  const dt = new Date(d);
  dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
  return dt.toISOString().slice(0, 16);
}
