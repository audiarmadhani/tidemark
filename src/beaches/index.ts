import type { Beach } from "./kit";
import { creek } from "./creek";
import { kettle } from "./kettle";
import { ledge } from "./ledge";
import { marram } from "./marram";
import { reef } from "./reef";
import { tern } from "./tern";

export type { Beach } from "./kit";
/** In the order the list shows them, easiest first. */
export const BEACHES: Beach[] = [marram, kettle, reef, creek, tern, ledge];
export const beachCalled = (id: string | null) => BEACHES.find((b) => b.id === id);
