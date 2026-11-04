import type { ReviewsResponse } from "@repo/db/types";
import { writable } from "svelte/store";

export const reviewRequests = writable<ReviewsResponse[]>([]);