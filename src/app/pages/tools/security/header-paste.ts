/** Reads response headers pasted from `curl -I` or the browser's Network tab. */
export function parseHeaders(raw: string): Map<string, string> {
  const out = new Map<string, string>();
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    // a redirect prints several blocks: only the last response counts
    if (/^HTTP\/[\d.]+\s+\d{3}/i.test(lines[i])) {
      out.clear();
      continue;
    }
    const inline = lines[i].match(/^([A-Za-z0-9-]+)\s*:\s*(.*)$/);
    if (inline && inline[2]) {
      const key = inline[1].toLowerCase();
      out.set(key, out.has(key) ? `${out.get(key)}, ${inline[2]}` : inline[2]);
    } else if (/^[A-Za-z0-9-]+:?$/.test(lines[i]) && lines[i].includes('-') && lines[i + 1] && !lines[i + 1].endsWith(':')) {
      // some browsers copy the name and the value on separate lines
      out.set(lines[i].replace(/:$/, '').toLowerCase(), lines[++i]);
    }
  }
  return out;
}

export interface Check {
  name: string;
  value: string;
  status: 'good' | 'warning' | 'bad' | 'missing';
  note: string;
}
