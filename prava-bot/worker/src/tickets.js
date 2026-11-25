export const TICKET_SIZE = 20;

// Preserve historical numbering: users' saved progress uses ticket indices.
export function buildTickets(questions) {
  const all = questions.map(q => String(q.id));
  const legacy = all.filter(id => !id.startsWith("R-"));
  const count = Math.floor(legacy.length / TICKET_SIZE);
  const tickets = [];
  for (let k = 0; k < count; k++) {
    tickets.push(legacy.slice(Math.round(k * legacy.length / count),
      Math.round((k + 1) * legacy.length / count)).slice(0, TICKET_SIZE));
  }
  // Include the previously omitted and illustrated questions in new tickets.
  const used = new Set(tickets.flat());
  const byTopic = new Map();
  for (const q of questions) {
    if (used.has(String(q.id))) continue;
    if (!byTopic.has(q.t)) byTopic.set(q.t, []);
    byTopic.get(q.t).push(String(q.id));
  }
  const remaining = [];
  while (byTopic.size) {
    for (const [topic, ids] of byTopic) {
      remaining.push(ids.shift());
      if (!ids.length) byTopic.delete(topic);
    }
  }
  for (let i = 0; i < remaining.length; i += TICKET_SIZE) {
    const ticket = remaining.slice(i, i + TICKET_SIZE);
    // Fill the final ticket with distinct existing questions if necessary.
    for (const id of all) {
      if (ticket.length >= TICKET_SIZE) break;
      if (!ticket.includes(id)) ticket.push(id);
    }
    tickets.push(ticket);
  }
  return tickets;
}
