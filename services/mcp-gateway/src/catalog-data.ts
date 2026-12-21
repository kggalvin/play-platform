/**
 * Static catalog surface for the standalone gateway (read-only tools).
 * Mirrors the session-service GameCatalog default entries without importing
 * the session service.
 */
export function catalogGames(): { id: string; version: string; agentRoles: string[] }[] {
  return [
    { id: 'org.play.movement', version: '0.1.0', agentRoles: ['player', 'observer'] },
    { id: 'org.play.movement.alt', version: '0.1.1', agentRoles: ['player', 'observer'] },
  ];
}

export function catalogCapabilities(): unknown {
  return {
    games: catalogGames(),
    movementActions: [
      { type: 'move', payload: { dx: 'number', dy: 'number' }, maxStep: 4, bounds: { width: 10, height: 10 } },
    ],
    note: 'Standalone gateway: session-bound state requires the session service bridge.',
  };
}