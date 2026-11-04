import { getRecord } from '@repo/db';

export function canApplyToAudience(audience: string, userId: string) {
	if (audience === 'all') return true;
	const { verifiedAffiliation } = getRecord('users', userId);
	return (
		(audience === 'students' && verifiedAffiliation === 'student') ||
		(audience === 'teachers' && verifiedAffiliation === 'teacher')
	);
}
