import type { TableLook } from "../lib/tableLook";
import { apiFetch, throwForError } from "./client";

export type AdminUser = {
  userId: string;
  username: string | null;
  eloScore: number;
  blocked: boolean;
  /** Gets the extra tables while they are in test. */
  tester: boolean;
  /** Missing until the backend sends it; a missing value is shown the same as null (no email on record). */
  email?: string | null;
};

/** Who may use the tables besides Classic: nobody, the testers or everyone. */
export type TableMode = "off" | "test" | "prod";
export type AdminTableSettings = { mode: TableMode; defaultLook: TableLook };

export async function fetchAdminUsers(token: string): Promise<AdminUser[]> {
  const response = await apiFetch("/admin/users", token, { method: "GET" });
  await throwForError(response, "load users");
  return response.json() as Promise<AdminUser[]>;
}

export async function setUserBlocked(token: string, userId: string, blocked: boolean): Promise<void> {
  const action = blocked ? "block" : "unblock";
  const response = await apiFetch(`/admin/users/${encodeURIComponent(userId)}/${action}`, token, { method: "POST" });
  await throwForError(response, `${action} this user`);
}

export async function setUserTester(token: string, userId: string, tester: boolean): Promise<void> {
  const response = await apiFetch(`/admin/users/${encodeURIComponent(userId)}/tester`, token, { method: tester ? "PUT" : "DELETE" });
  await throwForError(response, "change the testers");
}

export async function saveTableSettings(token: string, settings: AdminTableSettings): Promise<AdminTableSettings> {
  const response = await apiFetch("/admin/tables", token, { method: "PUT", body: JSON.stringify(settings) });
  await throwForError(response, "save the table settings");
  return response.json() as Promise<AdminTableSettings>;
}
