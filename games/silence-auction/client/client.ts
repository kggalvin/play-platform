import type { GamePlugin } from '@play-platform/contracts';
import { createDeckClient } from '@play-platform/deck-games/client';
export function create(): GamePlugin { return createDeckClient('silence-auction'); }
