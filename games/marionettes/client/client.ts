import { createHandClient } from '@play-platform/hand-games/client';
export function create() { return createHandClient('marionettes', import.meta.url); }