/**
 * Server-side game catalog: the registry allowlist (ADR-003). Plugins not
 * listed here cannot be started. The catalog pairs the browser manifest with
 * the server runtime module used by the game runtime.
 */
import { MANIFEST_VERSION, SDK_RANGE_V01, validateGameCard, type GameRuntime, type GameTestsDeclaration, type PluginManifest, type PublishedGameManifest } from '@play-platform/contracts';
import { movementRuntime } from '@play-platform/games-movement';
import { graphogramRuntime, GRAPHOGRAM_MODULE_ID } from '@play-platform/games-graphogram';
import { dunnoRuntime, DUNNO_MODULE_ID } from '@play-platform/games-dunno';
import { charadesRuntime, CHARADES_MODULE_ID } from '@play-platform/games-charades';
import { improvRuntime, IMPROV_MODULE_ID } from '@play-platform/games-improv';
import { mafiaRuntime, MAFIA_MODULE_ID } from '@play-platform/games-mafia';
import { coldReadRuntime, COLD_READ_MODULE_ID } from '@play-platform/games-cold-read';
import { gravityPongRuntime, GRAVITY_PONG_MODULE_ID } from '@play-platform/games-gravity-pong';
import { quantumMazeRuntime, QUANTUM_MAZE_MODULE_ID } from '@play-platform/games-quantum-maze';
import { tinyPlanetRuntime, TINY_PLANET_MODULE_ID } from '@play-platform/games-tiny-planet';
import { runtime as sherlockRuntime } from '@play-platform/games-sherlock-hmmms';
import { runtime as chatbotsRuntime } from '@play-platform/games-chatbots';
import { runtime as shoulderRuntime } from '@play-platform/games-over-your-shoulder';
import { semanticRuntime, SEMANTIC_MODULE_ID } from '@play-platform/games-semantic';
import { runtime as pirateRuntime } from '@play-platform/games-pirate-choir';
import { runtime as borrowedRuntime } from '@play-platform/games-borrowed-voices';
import { runtime as marionettesRuntime } from '@play-platform/games-marionettes';
import { runtime as stickyRuntime } from '@play-platform/games-sticky-fingers';
import { runtime as greenRuntime } from '@play-platform/games-green-screen';
import { games as deckGames, createDeckRuntime } from '@play-platform/deck-games';
import { gameRuntime as swordsWizardsRuntime, SWORDS_WIZARDS_MODULE_ID } from '@play-platform/games-swords-and-wizards';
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

/**
 * Declared test suites (ADR-009). Publication requires every game to name the
 * suites that gate its releases, so the acceptance gate is readable from the
 * catalog instead of being tribal knowledge.
 *
 * `gameplay` is the selector registered in scripts/native-gameplay.browser.mjs
 * and run with `npm run test:gameplay -- <selector>`; every native case drives
 * a host and a guest context, hence two players. `unit` is the compiled
 * authoritative runtime suite. Games built on the shared stage runtime point at
 * that package's suite, because that is where their rules are actually covered.
 *
 * Declarations here must stay true: `npm run test:declared-suites` fails when a
 * selector or compiled suite named below does not exist.
 */
const STAGE_RUNTIME_SUITE = 'packages/stage-games/dist/test/stage.test.js';

function gameTests(slug: string, unit = `games/${slug}/dist/test/${slug}.test.js`): GameTestsDeclaration {
  return { gameplay: slug, unit, players: 2 };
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
    // authoritative-ws only: the platform implements no client-authority
    // transport, so advertising one misdeclares the game (ADR-009).
    transports: ['authoritative-ws'],
    agentRoles: ['player', 'observer'],
  },
  tests: gameTests('movement'),
};

export const secondGameManifest: PluginManifest = {
  ...movementManifest,
  id: 'org.play.movement.alt',
  version: '0.1.1',
  title: 'Movement Arena (variant)',
  description: 'The same arena with a different runtime revision, used for game-switch testing.',
  client: clientManifest('movement'),
  server: { moduleId: 'org.play.movement-runtime', version: '0.1.1' },
  // Shares the movement runtime and its suites; its own homepage entry is
  // covered by test:game-cards.
  tests: gameTests('movement'),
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
  tests: gameTests('graphogram'),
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
      ...deckGames.map((game): CatalogEntry => ({
        manifest: {
          manifestVersion: MANIFEST_VERSION, id: `org.little-games.${game.id}`, version: '0.1.0', sdkRange: SDK_RANGE_V01,
          title: game.title, description: game.how, client: clientManifest(game.id),
          server: { moduleId: `org.little-games.${game.id}-runtime`, version: '0.1.0' }, players: { min: 1, max: 8 },
          capabilities: { rendering: ['canvas2d'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
          tests: gameTests(game.id, `games/${game.id}/dist/test/game.test.js`),
        },
        clientEntrypoint: `/games/${game.id}/client.js`, runtime: createDeckRuntime(game.id) as unknown as GameRuntime<unknown>,
      })),
      { manifest: { manifestVersion: MANIFEST_VERSION, id: 'org.little-games.green-screen', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Green Screen', description: 'Share the original 90-set studio, wardrobe and props. Arrange the cast and dress session-video cutouts; full camera tracks remain shared by the platform.',
        client: clientManifest('green-screen'), server: { moduleId: 'org.little-games.green-screen-runtime', version: '0.1.0' },
        players: { min: 1, max: 5 }, capabilities: { rendering: ['dom', 'canvas2d'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
        tests: { gameplay: 'green-screen', unit: 'games/green-screen/dist/test/green-screen.test.js', players: 2 } },
        clientEntrypoint: '/games/green-screen/client.js', runtime: greenRuntime },
      ...([
        ['marionettes', 'Marionettes', 'Pull five strings per hand to animate a shared puppet cast. Drag or opt into hand tracking from the session camera.', 2, marionettesRuntime],
        ['sticky-fingers', 'Sticky Fingers', 'Stretch and pluck shared strings with up to two hands per player. Drag or opt into camera tracking; sound starts only when enabled.', 8, stickyRuntime],
      ] as const).map(([slug, title, description, max, runtime]): CatalogEntry => ({
        manifest: { manifestVersion: MANIFEST_VERSION, id: `org.little-games.${slug}`, version: '0.1.0', sdkRange: SDK_RANGE_V01,
          title, description, client: clientManifest(slug), server: { moduleId: `org.little-games.${slug}-runtime`, version: '0.1.0' },
          players: { min: 1, max }, capabilities: { rendering: ['canvas2d'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
          tests: gameTests(slug) },
        clientEntrypoint: `/games/${slug}/client.js`, runtime,
      })),
      { manifest: { manifestVersion: MANIFEST_VERSION, id: 'org.little-games.semantic', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Semantic Systems', description: 'Shared text, color and sound cues with local interpretation, author refinements, Hold and Blackout. No AI analysis yet.',
        client: clientManifest('semantic'), server: { moduleId: SEMANTIC_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 5 }, capabilities: { rendering: ['canvas2d'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
        tests: gameTests('semantic') },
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
          players: { min: 1, max: 8 }, capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
          // Rules live in the shared stage runtime, so that package's suite is
          // this game's authoritative unit coverage.
          tests: gameTests(slug, STAGE_RUNTIME_SUITE) },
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
        tests: gameTests('dunno'),
      }, clientEntrypoint: '/games/dunno/client.js', runtime: dunnoRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.little-games.charades', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Charades', description: 'Take turns performing private prompts. Guess, pass or award points in a shared session.',
        client: clientManifest('charades'), server: { moduleId: CHARADES_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 5 },
        capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
        tests: gameTests('charades'),
      }, clientEntrypoint: '/games/charades/client.js', runtime: charadesRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.little-games.improv', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Improv Studio', description: 'Human ensemble mode: 48 exercises, custom scenes and shared offers.',
        client: clientManifest('improv'), server: { moduleId: IMPROV_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 5 },
        capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
        tests: gameTests('improv'),
      }, clientEntrypoint: '/games/improv/client.js', runtime: improvRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.little-games.mafia', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Mafia', description: 'Private roles, investigations and votes. Up to five people share a table of five to eight with rule-driven bots.',
        client: clientManifest('mafia'), server: { moduleId: MAFIA_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 5 },
        capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
        tests: gameTests('mafia'),
      }, clientEntrypoint: '/games/mafia/client.js', runtime: mafiaRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.little-games.cold-read', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Cold Read', description: 'Shared reading desk: 15 scripts, cast rotation, director cues, branching lines and retakes. Session camera and voice.',
        client: clientManifest('cold-read'), server: { moduleId: COLD_READ_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 8 }, capabilities: { rendering: ['dom'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
        tests: gameTests('cold-read'),
      }, clientEntrypoint: '/games/cold-read/client.js', runtime: coldReadRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.play.swords-and-wizards', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Swords & Wizards',
        description: 'A torch-lit 3D dungeon delve. Choose swords or wizards, then out-roll a rule-driven monster band — d20 attacks vs armor class, server-validated.',
        client: clientManifest('swords-and-wizards'), server: { moduleId: SWORDS_WIZARDS_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 4 },
        capabilities: { rendering: ['webgl'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer', 'dungeon-master'] },
        tests: gameTests('swords-and-wizards', 'games/swords-and-wizards/dist/test/game.test.js'),
      }, clientEntrypoint: '/games/swords-and-wizards/client.js', runtime: swordsWizardsRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.play.gravity-pong', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Gravity Pong',
        description: 'Guard one wall of a neon arena while two drifting gravity wells bend the ball. The server simulates every bounce and point; first wall to five wins.',
        client: clientManifest('gravity-pong'), server: { moduleId: GRAVITY_PONG_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 4 },
        capabilities: { rendering: ['canvas2d'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
        tests: gameTests('gravity-pong'),
      }, clientEntrypoint: '/games/gravity-pong/client.js', runtime: gravityPongRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.play.quantum-maze', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Quantum Maze',
        description: "Two entangled blueprint chambers. Your switches unseal your partner's barriers, and only they can see where your own openings are, so you solve it by describing each other's plans.",
        client: clientManifest('quantum-maze'), server: { moduleId: QUANTUM_MAZE_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 8 },
        capabilities: { rendering: ['canvas2d'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
        tests: gameTests('quantum-maze'),
      }, clientEntrypoint: '/games/quantum-maze/client.js', runtime: quantumMazeRuntime },
      { manifest: {
        manifestVersion: MANIFEST_VERSION, id: 'org.play.tiny-planet', version: '0.1.0', sdkRange: SDK_RANGE_V01,
        title: 'Tiny Planet',
        description: 'A shared low-poly world. Walk a seeded globe, plant props from your own satchel of seed packets, and watch the session clock turn the day over everyone at once.',
        client: clientManifest('tiny-planet'), server: { moduleId: TINY_PLANET_MODULE_ID, version: '0.1.0' },
        players: { min: 1, max: 8 },
        capabilities: { rendering: ['webgl'], transports: ['authoritative-ws'], agentRoles: ['player', 'observer'] },
        tests: gameTests('tiny-planet'),
      }, clientEntrypoint: '/games/tiny-planet/client.js', runtime: tinyPlanetRuntime },
    ]);
  }

  get(gameId: string): CatalogEntry | undefined {
    return this.entries.get(gameId);
  }

  list(): PublishedGameManifest[] {
    return [...this.entries.values()].map((e) => e.manifest);
  }
}