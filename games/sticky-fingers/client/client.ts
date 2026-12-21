import { createHandClient } from '@play-platform/hand-games/client';
export function create() { return createHandClient('sticky-fingers', import.meta.url); }