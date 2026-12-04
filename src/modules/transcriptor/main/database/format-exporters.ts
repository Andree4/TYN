import type { StoredSegment, ExportFormat } from "../../shared/database.types";

/**
 * Formats a time in seconds to HH:MM:SS,mmm (SRT format) or HH:MM:SS.mmm (standard format).
 *
 * @param seconds - Non-negative number of seconds
 * @param useComma - True to use comma as millisecond separator (SRT standard), false for dot
 * @returns Formatted time string
 */
export function formatSecondsToTime(seconds: number, useComma = false): string {
  const validSecs = Math.max(0, isNaN(seconds) ? 0 : seconds);
  const totalMs = Math.round(validSecs * 1000);

  const hours = Math.floor(totalMs / 3600000);
  const minutes = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  const mmm = String(millis).padStart(3, "0");
  const separator = useComma ? "," : ".";

  return `${hh}:${mm}:${ss}${separator}${mmm}`;
}

/**
 * Exports transcription segments into standard SubRip (.srt) subtitle format.
 *
 * Example block:
 * 1
 * 00:00:01,500 --> 00:00:03,800
 * [TÚ] Hola mundo
 * (Hello world)
 *
 * @param segments - Array of stored segments
 * @returns Formatted SRT string
 */
export function exportToSrt(segments: StoredSegment[]): string {
  if (!segments || segments.length === 0) {
    return "";
  }

  return segments
    .map((segment, index) => {
      const startTimeStr = formatSecondsToTime(segment.startTime, true);
      const endTimeStr = formatSecondsToTime(segment.endTime, true);
      const speakerPrefix = segment.speaker ? `[${segment.speaker}] ` : "";
      const originalLine = `${speakerPrefix}${segment.originalText || ""}`;

      const lines: string[] = [
        String(index + 1),
        `${startTimeStr} --> ${endTimeStr}`,
        originalLine,
      ];

      if (segment.translatedText && segment.translatedText.trim().length > 0) {
        lines.push(`(${segment.translatedText.trim()})`);
      }

      return lines.join("\n");
    })
    .join("\n\n");
}

/**
 * Exports transcription segments into clean conversational text log (.txt).
 *
 * Example line:
 * [00:00:01] TÚ: Hola mundo | Hello world
 *
 * @param segments - Array of stored segments
 * @returns Formatted conversational text string
 */
export function exportToTxt(segments: StoredSegment[]): string {
  if (!segments || segments.length === 0) {
    return "";
  }

  return segments
    .map((segment) => {
      const timeStr = formatSecondsToTime(segment.startTime, false).split(
        ".",
      )[0];
      const speaker = segment.speaker || "UNKNOWN";
      const text = segment.originalText || "";
      const translation =
        segment.translatedText && segment.translatedText.trim().length > 0
          ? ` | ${segment.translatedText.trim()}`
          : "";

      return `[${timeStr}] ${speaker}: ${text}${translation}`;
    })
    .join("\n");
}

/**
 * Exports transcription segments into indented JSON format (.json).
 *
 * @param segments - Array of stored segments
 * @returns Pretty-printed JSON string
 */
export function exportToJson(segments: StoredSegment[]): string {
  return JSON.stringify(segments, null, 2);
}

/**
 * Exports transcription segments into WebVTT (.vtt) subtitle format.
 *
 * Example block:
 * WEBVTT
 *
 * 00:00:01.500 --> 00:00:03.800
 * <v TÚ>Hola mundo
 * (Hello world)
 *
 * @param segments - Array of stored segments
 * @returns Formatted WebVTT string
 */
export function exportToVtt(segments: StoredSegment[]): string {
  const header = "WEBVTT\n\n";
  if (!segments || segments.length === 0) {
    return header;
  }

  const cues = segments.map((segment) => {
    const startTimeStr = formatSecondsToTime(segment.startTime, false);
    const endTimeStr = formatSecondsToTime(segment.endTime, false);
    const speakerPrefix = segment.speaker ? `<v ${segment.speaker}>` : "";
    const originalLine = `${speakerPrefix}${segment.originalText || ""}`;

    const lines: string[] = [`${startTimeStr} --> ${endTimeStr}`, originalLine];

    if (segment.translatedText && segment.translatedText.trim().length > 0) {
      lines.push(`(${segment.translatedText.trim()})`);
    }

    return lines.join("\n");
  });

  return `${header}${cues.join("\n\n")}`;
}

/**
 * Universal dispatcher for exporting segments to various formats.
 *
 * @param segments - Array of stored segments
 * @param format - Desired export format ('srt' | 'vtt' | 'txt' | 'json')
 * @returns Formatted string
 */
export function exportSegments(
  segments: StoredSegment[],
  format: ExportFormat,
): string {
  switch (format) {
    case "srt":
      return exportToSrt(segments);
    case "vtt":
      return exportToVtt(segments);
    case "txt":
      return exportToTxt(segments);
    case "json":
      return exportToJson(segments);
    default:
      throw new Error(`Unsupported export format: ${format}`);
  }
}
