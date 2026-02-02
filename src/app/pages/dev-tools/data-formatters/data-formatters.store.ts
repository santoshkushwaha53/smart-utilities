import { Injectable } from '@angular/core';

export type FormatterId = 'json'|'xml'|'yaml'|'csv'|'ini'|'md'|'clean';

export type ToolOutput = {
  id: FormatterId;
  title: string;
  ext: string;        // json/xml/yaml/csv/ini/md/txt
  mime: string;       // application/json, text/plain...
  content: string;    // output text
};

@Injectable({ providedIn: 'root' })
export class DataFormattersStore {
  private map = new Map<FormatterId, ToolOutput>();

  set(out: ToolOutput) { this.map.set(out.id, out); }
  get(id: FormatterId) { return this.map.get(id); }
  getAll() { return Array.from(this.map.values()); }
}
