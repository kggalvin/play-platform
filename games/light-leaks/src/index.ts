import type { GameRuntime } from '@play-platform/contracts';
import { createDeckRuntime } from '@play-platform/deck-games';
export const runtime = createDeckRuntime('light-leaks') as unknown as GameRuntime<Record<string, unknown>>;
