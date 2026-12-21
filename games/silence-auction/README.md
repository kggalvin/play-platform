# Silence Auction

Native Play Platform port. Server-owned rounds and per-player snapshots use the shared deck-games runtime. The client renders session-owned LiveKit video tracks; microphone playback remains in the persistent shell. No PeerJS room or standalone launch.

Rules, controls, scoring, solo bots and graphics are preserved from Game Deck revision 65eda333a0bdeca0e77177237356fb5663c2a733. Upstream provenance is in UPSTREAM.md.

Validation: npm run test:gameplay -- silence-auction; node --test scripts/deck-games.test.mjs; npm test.
