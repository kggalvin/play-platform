/**
 * Server-side game catalog: the registry allowlist (ADR-003). Plugins not
 * listed here cannot be started. The catalog pairs the browser manifest with
 * the server runtime module used by the game runtime.
 */
import { MANIFEST_VERSION, SDK_RANGE_V01, validateGameCard, type GameRuntime, type PluginManifest, type PublishedGameManifest } from '@play-platform/contracts';
import { movementRuntime } from '@play-platform/games-movement';
import { graphogramRuntime, GRAPHOGRAM_MODULE_ID } from '@play-platform/games-graphogram';
import { dunnoRuntime, DUNNO_MODULE_ID } from '@play-platform/games-dunno';
import { charadesRuntime, CHARADES_MODULE_ID } from '@play-platform/games-charades';
import { improvRuntime, IMPROV_MODULE_ID } from '@play-platform/games-improv';
import { mafiaRuntime, MAFIA_MODULE_ID } from '@play-platform/games-mafia';
import { coldReadRuntime, COLD_READ_MODULE_ID } from '@play-platform/games-cold-read';
import { runtime as sherlockRuntime } from '@play-platform/games-sherlock-hmmms';
import { runtime as chatbotsRuntime } from '@play-platform/games-chatbots';
import { runtime as shoulderRuntime } from '@play-platform/games-over-your-shoulder';
import { semanticRuntime, SEMANTIC_MODULE_ID } from '@play-platform/games-semantic';
import { runtime as pirateRuntime } from '@play-platform/games-pirate-choir';
import { runtime as borrowedRuntime } from '@play-platform/games-borrowed-voices';
import { runtime as marionettesRuntime } from '@play-platform/games-marionettes';
import { runtime as stickyRuntime } from '@play-platform/games-sticky-fingers';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

function clientManifest(name: string): PluginManifest['client'] {
  const bundle = readFileSync(new URL(`../../../../games/${name}/dist/client.js`, import.meta.url));
  return { entrypoint: `./games/${name}/client.js`, integrity: `sha256-${createHash('sha256').update(bundle).digest('hex')}` };
}

export interface CatalogEntry {
  manifest: PluginManifest;
  /** URL path the browser shell imports for this game's client bundle. */
  clientEntrypoint: string;
  runtime: GameRuntime<unknown>;
}

export const movementManifest: PluginManifest = {
  manifestVersion: MANIFEST_VERSION,
  id: 'org.play.movement',
  version: '0.1.0',
  sdkRange: SDK_RANGE_V01,
  title: 'Movement Arena',
  description: 'A shared grid arena. Move with arrow keys or WASD; everyone sees every move in real time.',
  client: clientManifest('movement'),
  server: {
    moduleId: 'org.play.movement-runtime',
    version: '0.1.0',
  },
  players: { min: 1, max: 8 },
  capabilities: {
    rendering: ['canvas2d'],
    transports: ['authoritative-ws', 'p2p-webrtc-demo'],
    agentRoles: ['player', 'observer'],
  },
};

export const secondGameManifest: PluginManifest = {
  ...movementManifest,
  id: 'org.play.movement.alt',
  version: '0.1.1',
  title: 'Movement Arena (variant)',
  description: 'The same arena with a different runtime revision, used for game-switch testing.',
  client: clientManifest('movement'),
  server: { moduleId: 'org.play.movement-runtime', version: '0.1.1' },
};

export const graphogramManifest: PluginManifest = {
  manifestVersion: MANIFEST_VERSION,
  id: 'org.little-games.graphogram',
  title: 'Graphogram',
  description: 'A voice-link word game: link voices into a graph, guess the hidden words.',
  version: '0.1.0',
  sdkRange: SDK_RANGE_V01,
  client: clientManifest('graphogram'),
  server: { moduleId: GRAPHOGRAM_MODULE_ID, version: '0.1.0' },
  players: { min: 1, max: 8 },
  capabilities: { rendering: ['canvas2d'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
};

export class GameCatalog {
  private entries = new Map<string, CatalogEntry & { manifest: PublishedGameManifest }>();

  constructor(entries: CatalogEntry[]) {
    for (const entry of entries) {
      const validation = validateGameCard(entry.manifest);
      if (!validation.ok) throw new Error(`Cannot publish ${entry.manifest.id}: ${validation.errors.join('; ')}`);
      if (this.entries.has(entry.manifest.id)) throw new Error(`Duplicate game card ID: ${entry.manifest.id}`);
      this.entries.set(entry.manifest.id, { ...entry, manifest: entry.manifest as PublishedGameManifest });
    }
  }

  static default(): GameCatalog {
    return new GameCatalog([
      ...([
        ['marionettes', 'Marionettes', 'Pull five strings per hand to animate a shared puppet cast. Drag or opt into hand tracking from the session camera.', 2, marionettesRuntime],
        ['sticky-fingers', 'Sticky Fingers', 'Stretch and pluck shared strings with up to two hands per player. Drag or opt into camera tracking; sound starts only when enabled.', 8, stickyRuntime],
      ] as const).map(([slug, title, description, max, runtime]): CatalogEntry => ({
        manifest: { manifestVersion: MANIFEST_VERSION, id: `org.little-games.${slug}`, version: '0.1.0', sdkRange: SDK_RANGE_V01,
          title, description, client: clientManifest(slug), server: { moduleId: `org.little-games.${slug}-runtime`, version: '0.1.0' },
          players: { min: 1, max }, capabilities: { rendering: ['canvas2d'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] } },
        clientEntrypoint: `/games/${slug}/client.js`, runtime,
      })),
      { manifest: { manifestVersion: MANIFEST_VERSION, id: 'org.little-games.semantic', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Semantic Systems', description: 'Shared text, color and sound cues with local interpretation, author refinements, Hold and Blackout. No AI analysis yet.',
        client: clientManifest('semantic'), server: { moduleId: SEMANTIC_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 5 }, capabilities: { rendering: ['canvas2d'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] } },
        clientEntrypoint: '/games/semantic/client.js', runtime: semanticRuntime },
      ...([
        ['borrowed-voices', 'Borrowed Voices', 'Opt-in local voice effects, rotating mixer control, a rule-driven conductor and a shared four-part score.', borrowedRuntime],
        ['pirate-choir', 'Pirate Choir', 'Conduct four-note melodies, echo the call and trade the baton. Local opt-in synthesis and server scores.', pirateRuntime],
        ['sherlock-hmmms', 'Sherlock Hmmms', 'Private alibis, witness clues and sealed ballots with rule-driven stand-ins.', sherlockRuntime],
        ['chatbots', 'Just Between Us Chatbots', 'Six shared performance acts and a sealed fifth-act vote. Human dialogue; no generated AI dialogue yet.', chatbotsRuntime],
        ['over-your-shoulder', 'Over Your Shoulder', 'Secret gifts, mime cues, deceptive partners and trust votes. Session camera and voice.', shoulderRuntime],
      ] as const).map(([slug, title, description, runtime]): CatalogEntry => ({
        manifest: { manifestVersion: MANIFEST_VERSION, id: `org.little-games.${slug}`, version: '0.1.0', sdkRange: SDK_RANGE_V01,
          title, description, client: clientManifest(slug), server: { moduleId: `org.little-games.${slug}-runtime`, version: '0.1.0' },
          players: { min: 1, max: 8 }, capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] } },
        clientEntrypoint: `/games/${slug}/client.js`, runtime,
      })),
      { manifest: movementManifest, clientEntrypoint: '/games/movement/client.js', runtime: movementRuntime },
      { manifest: secondGameManifest, clientEntrypoint: '/games/movement/client.js', runtime: movementRuntime },
      { manifest: graphogramManifest, clientEntrypoint: graphogramManifest.client.entrypoint, runtime: graphogramRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.little-games.dunno', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Dunno',
        description: 'Five timed quiz questions with Alec Tribeck from Neptune. Shared rounds and server-validated scores.',
        client: clientManifest('dunno'), server: { moduleId: DUNNO_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 5 },
        capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
      }, clientEntrypoint: '/games/dunno/client.js', runtime: dunnoRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.little-games.charades', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Charades', description: 'Take turns performing private prompts. Guess, pass or award points in a shared session.',
        client: clientManifest('charades'), server: { moduleId: CHARADES_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 5 },
        capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
      }, clientEntrypoint: '/games/charades/client.js', runtime: charadesRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.little-games.improv', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Improv Studio', description: 'Human ensemble mode: 48 exercises, custom scenes and shared offers.',
        client: clientManifest('improv'), server: { moduleId: IMPROV_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 5 },
        capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
      }, clientEntrypoint: '/games/improv/client.js', runtime: improvRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.little-games.mafia', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Mafia', description: 'Private roles, investigations and votes. Up to five people share a table of five to eight with rule-driven bots.',
        client: clientManifest('mafia'), server: { moduleId: MAFIA_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 5 },
        capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
      }, clientEntrypoint: '/games/mafia/client.js', runtime: mafiaRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.little-games.cold-read', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Cold Read', description: 'Shared reading desk: 15 scripts, cast rotation, director cues, branching lines and retakes. Session camera and voice.',
        client: clientManifest('cold-read'), server: { moduleId: COLD_READ_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 8 }, capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
      }, clientEntrypoint: '/games/cold-read/client.js', runtime: coldReadRuntime },
    ]);
  }

  get(gameId: string): CatalogEntry | undefined {
    return this.entries.get(gameId);
  }

  list(): PublishedGameManifest[] {
    return [...this.entries.values()].map((e) => e.manifest);
  }
}