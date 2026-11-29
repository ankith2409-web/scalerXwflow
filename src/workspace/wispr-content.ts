type RecordValue = Record<string, unknown>;
export type WisprMeeting = { id: string; title: string };
const record = (value: unknown): value is RecordValue => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// Read known structured envelopes only. Meeting summaries are never original transcripts.
function roots(value: unknown): RecordValue[] {
  const queue = [{ value, depth: 0 }], result: RecordValue[] = [], seen = new Set<object>();
  while (queue.length && result.length < 40) {
    const next = queue.shift()!;
    if (next.depth > 6 || !record(next.value) || seen.has(next.value)) continue;
    const item = next.value; seen.add(item);
    if (item.isError === true) continue;
    result.push(item);
    for (const inner of [item.structuredContent, item.data]) if (record(inner)) queue.push({ value: inner, depth: next.depth + 1 });
    if (Array.isArray(item.content)) for (const block of item.content) {
      if (!record(block) || block.type !== 'text' || typeof block.text !== 'string' || block.text.length > 120000) continue;
      try { const parsed: unknown = JSON.parse(block.text); if (record(parsed)) queue.push({ value: parsed, depth: next.depth + 1 }); } catch { /* Plain notes are not structured meeting data. */ }
    }
  }
  return result;
}

export function parseWisprMeetings(value: unknown): WisprMeeting[] {
  const result = new Map<string, WisprMeeting>();
  for (const item of roots(value)) {
    const list = item.meetings ?? item.results ?? item.items;
    if (!Array.isArray(list)) continue;
    for (const meeting of list) {
      if (!record(meeting)) continue;
      const id = meeting.meeting_id ?? meeting.id;
      if (typeof id !== 'string' || !id.trim() || id.length > 200) continue;
      const name = meeting.title ?? meeting.name;
      const title = typeof name === 'string' && name.trim() ? name.trim().slice(0, 300) : 'Recorded meeting';
      if (!result.has(id)) result.set(id, { id, title });
      if (result.size === 50) return [...result.values()];
    }
  }
  return [...result.values()];
}

function incomplete(metadata: RecordValue, text: string): boolean {
  if (['truncated', 'is_truncated', 'has_more'].some(key => metadata[key] === true)) return true;
  if (['start_char', 'next_start_char'].some(key => typeof metadata[key] === 'number' && metadata[key] > 0)) return true;
  if (typeof metadata.next_cursor === 'string' && metadata.next_cursor) return true;
  return ['total_chars', 'total_characters', 'total_length'].some(key => typeof metadata[key] === 'number' && metadata[key] > text.length);
}

export function parseWisprTranscript(value: unknown): string {
  for (const root of roots(value)) {
    const meeting = record(root.meeting) ? root.meeting : root;
    const candidate = meeting.transcript ?? meeting.transcript_text;
    const metadata = record(candidate) ? candidate : {};
    const text = typeof candidate === 'string' ? candidate : metadata.text ?? metadata.content;
    if (typeof text !== 'string' || !text.trim()) continue;
    if (text.length > 12000 || /\[.*(?:truncated|continuation|start_char).*\]/i.test(text) || incomplete(root, text) || incomplete(meeting, text) || incomplete(metadata, text) || (record(root.view_transcript) && incomplete(root.view_transcript, text)) || (record(meeting.view_transcript) && incomplete(meeting.view_transcript, text))) throw new Error('Transcript too long');
    return text;
  }
  return '';
}
