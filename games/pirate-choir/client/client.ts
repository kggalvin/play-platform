import { createStageClient } from '@play-platform/stage-games/client';
export function create() { return createStageClient('Pirate Choir', 'pirate-choir', new URL('art.svg', import.meta.url).href); }