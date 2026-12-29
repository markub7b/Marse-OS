export function calendarMonth(today: Date, offset: number) {
  const first = new Date(today.getFullYear(), today.getMonth() + offset, 1, 12);
  return {
    title: first.toLocaleDateString('sk-SK', {month:'long', year:'numeric'}),
    start: (first.getDay() + 6) % 7,
    days: new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(),
  };
}
