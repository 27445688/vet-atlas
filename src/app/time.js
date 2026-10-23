// “3 小时前”: how long ago, in the words people use.
export function relTime(ts, now = Date.now()) {
  const diff = Math.max(0, now - ts), min = Math.floor(diff / 60e3), hours = Math.floor(diff / 3600e3);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  const day = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const days = Math.round((day(now) - day(ts)) / 86400e3);
  if (days <= 1) return '昨天';
  if (days < 7) return `${days} 天前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
