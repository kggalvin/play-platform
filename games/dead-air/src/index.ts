import type { GameRuntime } from '@play-platform/contracts';
import { createDeckRuntime } from '@play-platform/deck-games';
export const runtime = createDeckRuntime('dead-air') as unknown as GameRuntime<Record<string, unknown>>;
