import { expect, test } from 'vitest';
import { parseNthuProfile } from './nthu-profile';

test('requires affirmative booleans and a valid provider identity', () => {
	const profile = { success: true, inschool: true, uuid: 'subject', userid: 'identifier' };
	expect(parseNthuProfile(profile)).toMatchObject(profile);
	for (const invalid of [
		{ ...profile, inschool: 'false' },
		{ ...profile, inschool: '0' },
		{ ...profile, success: 'true' },
		{ ...profile, uuid: ' ' },
		{ ...profile, userid: 42 },
		null
	]) {
		expect(parseNthuProfile(invalid)).toBeNull();
	}
});
