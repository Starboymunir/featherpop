// When the daily reminder can arrive (hour of the day on the family's own
// device). Shared by the settings screen and the server.

export const REMINDER_TIMES = [
  { hour: 8, label: "Morning", when: "8 am" },
  { hour: 16, label: "Afternoon", when: "4 pm" },
  { hour: 18, label: "Evening", when: "6 pm" },
] as const;

export const DEFAULT_REMINDER_HOUR = 16;

export function isReminderHour(h: unknown): h is number {
  return REMINDER_TIMES.some((t) => t.hour === h);
}
