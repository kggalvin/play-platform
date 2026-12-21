import type { GameRuntime } from '@play-platform/contracts';
import { createDeckRuntime } from '@play-platform/deck-games';
export const runtime = createDeckRuntime('hotel-portage') as unknown as GameRuntime<Record<string, unknown>>;
