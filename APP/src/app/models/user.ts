export interface UserRecord {
  id: string;            // uuid
  name: string;
  email: string;         // unique
  passwordHash: string;  // sha-256 hex
  createdAt: number;     // epoch ms
}
