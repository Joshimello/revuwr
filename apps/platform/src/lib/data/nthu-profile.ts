import { z } from 'zod';

const nthuProfile = z.object({
	success: z.literal(true),
	inschool: z.literal(true),
	uuid: z.string().trim().min(1).max(255),
	userid: z.string().trim().min(1).max(254),
	email: z.string().max(254).nullish(),
	name: z.string().max(255).nullish(),
	name_en: z.string().max(255).nullish()
});

export function parseNthuProfile(value: unknown) {
	const result = nthuProfile.safeParse(value);
	return result.success ? result.data : null;
}
