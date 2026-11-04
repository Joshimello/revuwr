import type { UsersResponse } from '@repo/db/types'
import { writable } from 'svelte/store'
import { type ExpandedUsersResponse } from './types'

export const users = writable<ExpandedUsersResponse[]>([])