import { reviewRequests, event } from "./stores";
import type { ExpandedReviews } from "./types";
import { api } from "$lib/data/client";
import { toast } from "svelte-sonner";
import { page } from "$lib/page-store";
import { get } from "svelte/store";

export const refreshReviewRequests = async () => {
  try {
    const records = await api.list<ExpandedReviews>('reviews', {
      where: { reviewEvent: get(page).params.id },
      sort: '-created',
      include: 'applications,questions,applications.responder'
    });
    reviewRequests.set(records);
    const record = await api.read('events', get(page).params.id)
    event.set(record);
  }
  catch (err) {
    if (err instanceof Error) {
      toast.error(err.message);
    }
    else {
      toast.error('An error occurred');
    }
  }
}