# WebRTC Game Concepts Catalog

> Product ideation brief for programmer agents. These are proposed game designs, not implemented features. All games should integrate with a reusable lobby and game-plugin SDK.

## Shared platform assumptions

- Browser-first, invite-by-link multiplayer lobby with guest identities, player presence, ready state, game selection, and return-to-lobby flow.
- Games are independent plugins declaring ID, version, supported player counts, input requirements, and networking mode.
- Platform owns signaling, WebRTC data channels, STUN/TURN configuration, reconnection, and lifecycle management; plugins own gameplay.
- Support peer-to-peer mesh for small casual games, host-authoritative simulation when needed, and optional server authority for competitive or persistent games.
- Audio/video and device sensor permissions are opt-in, with fallback controls where feasible.
- Every game should support clean mount/start/pause/resume/destroy lifecycle and report results back to lobby.

## A. Instant competitive games

### 1. Pocket Arena
- **Pitch:** Fast top-down arena battles.
- **Players:** 2–8 proposed.
- **Core loop:** Move, dodge, collect power-ups, score eliminations, rematch.
- **Networking:** Host-authoritative positions, hits, and scores.
- **MVP:** One map, one ability, round timer, scoreboard.

### 2. Gravity Pong
- **Pitch:** Pong with shifting gravity wells and altered ball trajectories.
- **Players:** 2–4 proposed.
- **Core loop:** Control paddles, anticipate physics, score points.
- **Networking:** Host-authoritative ball simulation; transmit paddle inputs.
- **MVP:** Two-player match, one gravity modifier, score to win.

### 3. Pixel Racers
- **Pitch:** Short miniature races with obstacles and pickups.
- **Players:** 2–6 proposed.
- **Core loop:** Steer, accelerate, use boosts, finish laps.
- **Networking:** Host-authoritative or server-authoritative movement.
- **MVP:** One track, two vehicles, lap ranking.

### 4. TagVerse
- **Pitch:** Multiplayer tag in a portal-filled arena.
- **Players:** 2–10 proposed.
- **Core loop:** Chase, evade, teleport, pass the tag.
- **Networking:** Authoritative tag collision and player positions.
- **MVP:** One arena, portals, timed rounds.

### 5. Micro Royale
- **Pitch:** Compact last-player-standing arena with destructible terrain.
- **Players:** 4–12 proposed.
- **Core loop:** Loot, avoid hazards, survive shrinking play area.
- **Networking:** Server authority recommended for fairness.
- **MVP:** Small map, simple pickups, elimination and victory state.

## B. Camera-based social games

### 6. Mirror Wars
- **Pitch:** Copy another player's movements in timed challenges.
- **Core loop:** One player performs gestures, others mimic, players vote or score.
- **Inputs:** Optional camera; manual scoring fallback.
- **MVP:** Prompt timer, side-by-side video, voting.

### 7. Face Quest
- **Pitch:** Solve playful expression-based challenges.
- **Core loop:** Receive expression prompts, complete challenges, earn points.
- **Inputs:** Opt-in camera and optional on-device expression detection.
- **MVP:** Manual judging mode, prompt deck, scorekeeping.

### 8. Camera Charades
- **Pitch:** Video charades with live guesses.
- **Core loop:** Actor gets secret prompt; others guess before timer ends.
- **Inputs:** Camera/video, chat or spoken guesses.
- **MVP:** Prompt list, video tiles, answer validation, turn rotation.

### 9. Shadow Puppets
- **Pitch:** Collaboratively create and perform shadow animations.
- **Core loop:** Players manipulate silhouettes and stage a scene.
- **Inputs:** Camera optional; pointer/touch alternative.
- **MVP:** Shared silhouette canvas, simple recording-free performance mode.

### 10. Reality Remix
- **Pitch:** Place virtual props into another participant's camera scene.
- **Core loop:** One player places objects, another interacts with them.
- **Inputs:** Opt-in camera, pointer/touch, optional gesture tracking.
- **MVP:** Shared video view with synchronized overlay objects.

## C. Cooperative puzzle games

### 11. Split Reality
- **Pitch:** Players receive different views or clues for the same puzzle.
- **Core loop:** Communicate information and coordinate solutions.
- **Networking:** Reliable puzzle events and per-player private views.
- **MVP:** Three asymmetric puzzles, shared win condition.

### 12. Quantum Maze
- **Pitch:** Actions in one maze transform a partner's maze.
- **Core loop:** Move blocks and switches to unlock both routes.
- **Networking:** Authoritative shared puzzle state.
- **MVP:** Two linked rooms, switches, exit conditions.

### 13. Signal Lost
- **Pitch:** Cooperate under constrained communication rules.
- **Core loop:** Exchange limited signals to solve challenges.
- **Networking:** Reliable signal delivery, rules enforced by platform/game.
- **MVP:** Icon-only communication and three puzzle rounds.

### 14. Remote Escape Room
- **Pitch:** Each player investigates a different room with complementary clues.
- **Core loop:** Search, report findings, unlock shared progression.
- **Networking:** Reliable inventory and puzzle updates.
- **MVP:** Two rooms, linked locks, countdown.

### 15. Human Circuit
- **Pitch:** Each player operates part of a shared virtual machine.
- **Core loop:** Coordinate switches, timing, and signal flow.
- **Networking:** Reliable controls and synchronized machine state.
- **MVP:** Three components and progressively harder circuits.

## D. Shared worlds and creative play

### 16. Tiny Planet
- **Pitch:** Build and explore a miniature social planet together.
- **Core loop:** Walk, plant, build, decorate, visit.
- **Networking:** Shared world state; persistence optional.
- **MVP:** One small world, avatars, placeable objects.

### 17. Browser Village
- **Pitch:** Persistent neighborhood for friends and lightweight activities.
- **Core loop:** Visit, decorate, interact, launch mini-games.
- **Networking:** Server-backed persistence recommended.
- **MVP:** Village square, homes, presence, one activity.

### 18. Dream Rooms
- **Pitch:** Collaboratively build surreal interactive rooms.
- **Core loop:** Place, resize, animate and explore strange objects.
- **Networking:** Shared object operations and conflict resolution.
- **MVP:** Room editor with a small object palette.

### 19. Portal Playground
- **Pitch:** Move between player-created worlds through portals.
- **Core loop:** Explore, discover portals, publish rooms.
- **Networking:** Room transfer and per-world state.
- **MVP:** Two template worlds and portal transitions.

### 20. Living Canvas
- **Pitch:** Shared drawing surface where creations move and react.
- **Core loop:** Draw objects, animate them, collaborate.
- **Networking:** Reliable drawing operations, optional physics host.
- **MVP:** Shared strokes, movable shapes, simple animation.

## E. Music and experimental social play

### 21. Rhythm Relay
- **Pitch:** Pass a rhythm around the group to create a composition.
- **Core loop:** Add a beat, hand off, replay the evolving loop.
- **Networking:** Timestamped musical events and clock alignment.
- **MVP:** Step sequencer, turn passing, synchronized playback.

### 22. Sound Hunters
- **Pitch:** Find hidden targets using directional audio clues.
- **Core loop:** Navigate, listen, locate sounds, solve objectives.
- **Networking:** Shared positions and target state.
- **MVP:** One map, stereo clues, three hidden objects.

### 23. Gesture Orchestra
- **Pitch:** Conduct shared instruments with gestures.
- **Core loop:** Assign instruments and perform collaboratively.
- **Inputs:** Pointer/touch first, optional camera gestures.
- **MVP:** Four instruments and synchronized note events.

### 24. StoryChain
- **Pitch:** Build a branching interactive story as a group.
- **Core loop:** Each player contributes character choices and story events.
- **Networking:** Reliable turns and shared story history.
- **MVP:** Prompt cards, voting, branching scenes.

### 25. Chaos Controller
- **Pitch:** One player navigates a game while another changes its rules.
- **Core loop:** Runner overcomes changing gravity, weather, and obstacles.
- **Networking:** Authoritative rule changes and movement.
- **MVP:** Platformer with three controller powers.

## F. Phone-to-phone experiences

### 26. Tilt Duel
- **Pitch:** Tilt phones to compete in a shared physics arena.
- **Core loop:** Steer by tilt, bump rivals, score goals.
- **Inputs:** Motion sensors with touch fallback.
- **MVP:** One arena, two players, calibration.

### 27. Pocket Soccer
- **Pitch:** Phones act as controllers for a shared soccer match.
- **Core loop:** Move players, pass, shoot, score.
- **Networking:** Host-authoritative ball physics.
- **MVP:** 1v1 field, virtual joystick, scoring.

### 28. Hot Potato
- **Pitch:** Pass a virtual object between devices before a timer expires.
- **Core loop:** Receive, react, choose next player, pass.
- **Networking:** Reliable ownership transfers and authoritative timer.
- **MVP:** Lobby-linked passing, countdown, elimination.

### 29. Motion Maze
- **Pitch:** Cooperatively navigate a maze using phone movement.
- **Core loop:** Tilt or move to guide a shared object around hazards.
- **Inputs:** Device motion with on-screen fallback.
- **MVP:** One maze, cooperative control, checkpoints.

### 30. Screen Swarm
- **Pitch:** Multiple phones become adjacent windows into one world.
- **Core loop:** Arrange devices, move objects across screen boundaries, coordinate roles.
- **Networking:** Shared coordinates, calibrated screen topology.
- **MVP:** Manual left-to-right device arrangement and object handoff.

## Cross-game platform requirements

### Plugin manifest
Each plugin declares: `id`, `name`, `version`, `apiVersion`, `entry`, `minPlayers`, `maxPlayers`, `networkMode`, `requiredCapabilities`, and optional `category` and `thumbnail`.

### Lifecycle
`mount(context)`, `start()`, `pause()`, `resume()`, `destroy()`; platform passes lobby/player/network interfaces and receives `finishGame(results)`.

### Network API
- `getPlayers()` and local player identity.
- `send(event, payload, { reliable, targetPlayerId })`.
- `on(event, handler)` returning an unsubscribe function.
- Player join/leave, host change, connection status and reconnect events.
- Optional authoritative state snapshots and shared state primitives.

### Lobby flow
Create lobby -> share invite -> players join -> choose compatible game -> ready -> load plugin -> play -> report results -> return to same lobby -> choose another game.

### Safety and robustness
Validate messages and permissions, rate-limit events, use short-lived TURN credentials, handle host departure, and clean up plugin resources. Treat camera/mic/motion as optional permissions; avoid uploading raw media unnecessarily.

## Agent implementation guidance

- Build platform contracts before game-specific code.
- Keep game rendering and mechanics inside each plugin; do not duplicate signaling or lobby logic.
- Make the second reference game using only the public SDK to expose missing abstractions.
- Include a plugin starter template, example manifest, automated contract tests and a demo lobby.
- Treat player counts, difficulty, and proposed MVP scopes above as design targets to validate, not established performance limits.
