import { reviewRequests, event } from "./stores";
import type { ExpandedReviews } from "./types";
import { api } from "$lib/data/client";
import { toast } from "svelte-sonner";

export const refreshReviewRequests = async (eventId: string) => {
  try {
    const records = await api.list<ExpandedReviews>('reviews', {
      where: { reviewEvent: eventId },
      sort: '-created',
      include: 'applications,questions,applications.responder'
    });
    reviewRequests.set(records);
    const record = await api.read('events', eventId)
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