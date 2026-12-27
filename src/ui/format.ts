import { DateTime } from "luxon";
import { type Prefs, day } from "../domain/core";

export const today = (p: Prefs) => day(Date.now(), p.timezone);
export const date = (n: number, p: Prefs) =>
  DateTime.fromMillis(n, { zone: p.timezone }).toFormat("MMM d, h:mm a");
export const dayOf = (n: number, p: Prefs) =>
  DateTime.fromMillis(n, { zone: p.timezone }).toFormat("MMM d, yyyy");
