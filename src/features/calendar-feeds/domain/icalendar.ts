/*
 * iCalendar（RFC 5545）の書き出し。カレンダーアプリが購読するフィード（`text/calendar`）を作る。
 * 時刻のある予定は UTC（末尾が `Z`）で書き、日付だけの予定は `VALUE=DATE` で書く
 */

/** 予定の開始・終了。日付だけ（終日）か、時刻のある瞬間（実際の UTC）か */
export type CalendarEventTime =
  | { kind: "date"; date: string }
  | { kind: "dateTime"; at: Date };

/** カレンダーの予定（VEVENT）の中身 */
export type CalendarEvent = {
  /** 予定を見分ける ID。同じ予定は、中身が変わっても同じ ID で書く（カレンダーアプリが置き換える） */
  uid: string;
  summary: string;
  /** 予定に添えるアプリのページの URL */
  url?: string;
  start: CalendarEventTime;
  /**
   * 終わり（その日・その時刻を含まない）。終日の予定は、最後の日の翌日を書く。
   * 省略すると、終日の予定は 1 日、時刻のある予定は開始と同時に終わる予定になる
   */
  end?: CalendarEventTime;
  /** 繰り返しの規則（`RRULE` の値。例: `FREQ=YEARLY`） */
  rrule?: string;
};

export type CalendarContent = {
  /** カレンダーアプリに表示するカレンダーの名前 */
  name: string;
  /** カレンダーアプリに、読み直す間隔として伝える分数 */
  refreshIntervalMinutes: number;
  events: CalendarEvent[];
  /** フィードを作った日時（`DTSTAMP`） */
  now: Date;
};

const PRODUCT_ID = "-//CANSHI//CANSHI//JA";

/**
 * 日本時間のタイムゾーン（VTIMEZONE）。予定の時刻は UTC で書くため使わないが、VCALENDAR には
 * 1 つ以上の部品が必要（RFC 5545）なため、予定がないときも有効なカレンダーになるよう必ず含める
 */
const TIMEZONE_LINES = [
  "BEGIN:VTIMEZONE",
  "TZID:Asia/Tokyo",
  "BEGIN:STANDARD",
  "DTSTART:19700101T000000",
  "TZOFFSETFROM:+0900",
  "TZOFFSETTO:+0900",
  "TZNAME:JST",
  "END:STANDARD",
  "END:VTIMEZONE",
];

/** 1 行のオクテット数の上限（改行を除く）。超える行は折り返す */
const MAX_LINE_OCTETS = 75;

const encoder = new TextEncoder();

/**
 * TEXT の値をエスケープする。バックスラッシュ・セミコロン・カンマの前にバックスラッシュを付け、
 * 改行は `\n` にする
 */
export function escapeText(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/**
 * 75 オクテットを超える行を、続きの行の先頭に空白 1 つを付けて折り返す。
 * UTF-8 の 1 文字（日本語は 3 オクテット）の途中では切らない
 */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= MAX_LINE_OCTETS) {
    return line;
  }
  const lines: string[] = [];
  let current = "";
  let currentOctets = 0;
  for (const char of line) {
    const octets = encoder.encode(char).length;
    if (currentOctets + octets > MAX_LINE_OCTETS) {
      lines.push(current);
      // 続きの行は先頭の空白も 75 オクテットに数える
      current = " ";
      currentOctets = 1;
    }
    current += char;
    currentOctets += octets;
  }
  lines.push(current);
  return lines.join("\r\n");
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** 実際の UTC の日時を `20261204T090000Z` の形にする */
export function formatUtcDateTime(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

/** `YYYY-MM-DD` を `20261204` の形にする */
export function formatDate(date: string): string {
  return date.replaceAll("-", "");
}

function timeProperty(name: string, time: CalendarEventTime): string {
  return time.kind === "date"
    ? `${name};VALUE=DATE:${formatDate(time.date)}`
    : `${name}:${formatUtcDateTime(time.at)}`;
}

function eventLines(event: CalendarEvent, dtstamp: string): string[] {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${escapeText(event.uid)}`,
    `DTSTAMP:${dtstamp}`,
    timeProperty("DTSTART", event.start),
  ];
  if (event.end) {
    lines.push(timeProperty("DTEND", event.end));
  }
  if (event.rrule) {
    lines.push(`RRULE:${event.rrule}`);
  }
  lines.push(`SUMMARY:${escapeText(event.summary)}`);
  if (event.url) {
    // URL は TEXT ではなく URI のため、エスケープしない。改行が混ざって次の行を作らないよう除く
    lines.push(`URL:${event.url.replace(/[\r\n]/g, "")}`);
  }
  // 予定の時間を「予定あり」にしない（掃除や通院の予定で、ほかの予定の空き時間を埋めない）
  lines.push("TRANSP:TRANSPARENT", "END:VEVENT");
  return lines;
}

/** カレンダー全体（VCALENDAR）を書き出す。行の区切りは CRLF で、最後の行にも付ける */
export function serializeCalendar(content: CalendarContent): string {
  const dtstamp = formatUtcDateTime(content.now);
  const refresh = `PT${content.refreshIntervalMinutes}M`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODUCT_ID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `NAME:${escapeText(content.name)}`,
    `X-WR-CALNAME:${escapeText(content.name)}`,
    `REFRESH-INTERVAL;VALUE=DURATION:${refresh}`,
    `X-PUBLISHED-TTL:${refresh}`,
    "X-WR-TIMEZONE:Asia/Tokyo",
    ...TIMEZONE_LINES,
    ...content.events.flatMap((event) => eventLines(event, dtstamp)),
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}
