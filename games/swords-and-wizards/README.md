# swords-and-wizards

Independent movement starter owned by play-platform.

- Implement rules in src/index.ts and rendering/lifecycle in client/client.ts.
- Run npm install, npm run build, and npm test from the platform root in Docker.
- Register org.play.swords-and-wizards explicitly in services/session-service/src/catalog.ts.
- Add the package dependency and TypeScript reference to session-service when registering.
- Use clientManifest('swords-and-wizards') and server module org.play.swords-and-wizards-runtime.
- No little-games sources, published links, storage, or services are modified.

See ../../docs/little-games-integration.md for authority and rollout gates.

## Homepage Game Card (Required)

- Set a nonblank title (at most 80 characters) and description (at most 240 characters) in the catalog manifest. Both must be single-line plain text describing implemented gameplay.
- Run SDK validateManifest(manifest, { requireGameCard: true }) before publication.
- GET /api/games must return the registered manifest; HomeScreen creates its card automatically. Do not maintain a second card registry.
- Verify one [data-game-card="org.play.swords-and-wizards"] card and click it in Playwright; the new session must start this game.
- Run npm run test:game-cards through test-utilities against the integration stack before release.

See ../../docs/game-registration.md for the SDK/API contract and acceptance gate.
