import { addDays } from "./words.ts";

const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** 달력 파일은 한 줄이 75바이트까지고, 넘으면 다음 줄을 빈칸으로 시작한다. 한글이 가운데서 잘리지 않게 글자마다 잰다. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let folded = "";
  let size = 0;
  for (const letter of line) {
    const bytes = encoder.encode(letter).length;
    if (size + bytes > 75) {
      folded += "\r\n ";
      size = 1;
    }
    folded += letter;
    size += bytes;
  }
  return folded;
}

type DayEvent = { id: string; day: string; title: string; description: string };
/** 하루 종일 일정 하나. day는 YYYY-MM-DD */
export function allDayEvent({ id, day, title, description }: DayEvent, now = new Date()): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//rent-reality-check//KO",
    "BEGIN:VEVENT",
    `UID:${id}@rent-reality-check`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;VALUE=DATE:${day.replaceAll("-", "")}`,
    `DTEND;VALUE=DATE:${addDays(day, 1).replaceAll("-", "")}`,
    `SUMMARY:${escape(title)}`,
    `DESCRIPTION:${escape(description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].map((line) => `${fold(line)}\r\n`).join("");
}
/** 일정을 파일로 받게 한다. 휴대폰에서는 달력 앱이 연다. */
export function saveEvent(event: DayEvent) {
  const url = URL.createObjectURL(new Blob([allDayEvent(event)], { type: "text/calendar" }));
  Object.assign(document.createElement("a"), { href: url, download: `${event.title}.ics` }).click();
  // 바로 지우면 사파리가 파일을 받지 못한다
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
