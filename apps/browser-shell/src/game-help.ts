/**
 * How-to-play guides, one per catalog game. Mechanics interpreted from each
 * game's runtime and client source (game src dirs, packages/stage-games,
 * packages/hand-games); keep entries in sync when a game's rules change.
 *
 * Keyed by game id. `steps` are the turn loop; `controls` lists the visible
 * buttons/inputs a player will actually meet; `tips` are scoring or etiquette
 * notes worth knowing before the first round.
 */
import { DECK_HELP } from '@play-platform/deck-games/help';

export interface GameHelp {
  /** One-line summary of the goal. */
  goal: string;
  /** The round/turn loop, in order. */
  steps: string[];
  /** Visible controls and what they do. */
  controls?: string[];
  /** Scoring, timing, or etiquette notes. */
  tips?: string[];
}

const H = (goal: string, steps: string[], controls?: string[], tips?: string[]): GameHelp => ({ goal, steps, controls, tips });

export const GAME_HELP: Record<string, GameHelp> = {
  ...Object.fromEntries(Object.entries(DECK_HELP).map(([slug, help]) => [`org.little-games.${slug}`, help])),
  'org.play.movement': H(
    'Shared grid arena: everyone sees every move in real time. A warm-up space, not a scored game.',
    ['Pick a game and create or join a session.', 'Your avatar appears on a 10x10 grid.', 'Move and watch everyone else move instantly.'],
    ['Arrow keys or WASD move you one cell per press.', 'The server validates every step, so desync is impossible.'],
    ['Up to 8 players. Steps are capped per keypress to keep movement smooth.'],
  ),
  'org.play.movement.alt': H(
    'The same Movement Arena with a different runtime revision, used for game-switch testing.',
    ['Same as Movement Arena: arrow keys or WASD to move on the shared grid.'],
  ),
  'org.little-games.graphogram': H(
    'Graphogram: move around a circle and connect voices across the table.',
    ['Everyone joins; each player becomes a node around the circle.', 'Move your node with the arrow keys.', 'Pick another player and press Link voice to connect your voice to theirs across the table.', 'Talk over the session voice channel: the graph is the map of who is connected to whom.'],
    ['Arrow keys move your node.', 'The player dropdown plus Link voice creates an edge (only from your own node).'],
    ['Links are symmetric and never duplicate. Up to 8 players. Mic for voice links.'],
  ),
  'org.little-games.green-screen': H(
    'Green Screen: step into a shared photo, dress up, and pass a prop.',
    ['Join the stage to take a seat in the cast (max 5).', 'Step into a shared 90s set photo; arrange the cast on it.', 'Dress cast members: wardrobe and prop items snap into groups (one per group).', 'Use Pass to hand a prop to another player (their prop comes back to you).', 'Line up, swap positions, or spotlight someone for the shot.'],
    ['Join stage / Leave stage buttons.', 'The wardrobe rack holds items; clicking one equips or unequips it.', 'Place, Size, Move, Line, Swap, Spot controls rearrange the set.'],
    ['Camera for the cutout: your feed is cut out on your device. Try 90 sets. Ask before recording anything.'],
  ),
  'org.little-games.semantic': H(
    'Semantic Systems: turn lines of conversation into light and sound.',
    ['The engine deals a cue (tone, intent, story).', 'Write a line responding to the cue and press Send line.', 'The last writer may Refine cue before the next round.', 'The conductor can Hold (freeze the cue) or Blackout (clear the board) at any time.'],
    ['Send line submits your response for the current turn.', 'Refine cue appears only for the previous writer while refinement is allowed.', 'Live / Hold / Blackout buttons conduct the scene.'],
    ['One line per player per turn. Up to 5 players. No AI analysis yet: interpretation is local rules.'],
  ),
  'org.little-games.dunno': H(
    'Dunno: answer five questions with Alec Tribeck from Neptune.',
    ['Take a seat (max 5 quiz seats).', 'The host starts a question; everyone has 30 seconds.', 'Pick one of four answers. Your answer locks immediately.', 'When everyone answers (or time runs out), the reveal shows the correct answer and scores.'],
    ['Take a seat / Leave seat buttons.', 'Answer buttons appear when a question is open.', 'Host: the next-question control starts each round.'],
    ['Each correct answer scores one point. Questions shuffle every game; option order shuffles per question.'],
  ),
  'org.little-games.charades': H(
    'Charades: act out a prompt or write your own.',
    ['Take a seat (max 5).', 'The host draws a prompt; the actor performs it with no speaking.', 'Everyone else types guesses; the actor can Pass.', 'The actor awards the point to the first correct guesser (or to themselves with Got it when solo).'],
    ['Take a seat / Leave seat.', 'Host: Draw prompt each round.', 'Actor: Pass, or Award point next to a guesser.', 'Everyone: the guess input during a round.', 'Host: Custom prompts panel to save your own deck.'],
    ['Guesses are normalized (case/punctuation-insensitive). The actor and the winning guesser each score a point. Hosts may save a custom prompt deck (up to 80, each 1-100 characters). Camera for mime is optional.'],
  ),
  'org.little-games.improv': H(
    'Improv Studio: choose a scene, act it out, and take the next cue.',
    ['Take a seat (max 5).', 'Pick an exercise from the library (or write your own) and press Start exercise.', 'Each turn, one player sends an offer (a line or action); others build on it.', 'Next turn passes the spotlight around the ensemble.'],
    ['Take a seat / Leave seat.', 'Exercise dropdown + Start exercise.', 'Write an exercise (details panel) + Share exercise.', 'Send offer and Next turn buttons.'],
    ['Offers are shared with the whole ensemble. Exercises carry a focus, a minimum player count, and a tradition note. Rules and optional AI.'],
  ),
  'org.little-games.mafia': H(
    'Mafia: find the Mafia by day before they take over at night.',
    ['Take a seat; the host deals roles (Town vs Mafia, plus Doctor/Detective).', 'Night: Mafia picks a victim; Doctor protects someone; Detective investigates one player.', 'Day: discuss in the chat, then anyone may Accuse.', 'Vote: everyone votes for a suspect. The voted-out player is eliminated.', 'Repeat until one side wins.'],
    ['Take a seat / Leave seat.', 'Host: Deal roles with a seat count.', 'Night: choose a target (Mafia kill, Doctor protect, Detective check) or Sleep.', 'Day: discussion input + Send message; Accuse buttons.', 'Vote: Vote for buttons; Ready to vote when done.'],
    ['Scripted suspects. A conspirator (Mafia teammate) can lie but cannot see the Detective. The Doctor cannot protect the same person twice in a row. Up to 5 humans share a table of 5-8; Mafia fills its seats with people and bots.'],
  ),
  'org.little-games.cold-read': H(
    'Cold Read: pick a scene and read your lines as the cues appear.',
    ['Join cast (max 8).', 'The host chooses a scene and presses Action.', 'Read your big line aloud and act out the italic direction.', 'At a branching choice, the current actor taps a move; the host can also steer.', 'Cut / Next line advances; Reset take or Another take retries a scene.'],
    ['Join cast / Leave cast.', 'Host: Choose scene, Recast (rotate roles), Action, Back, Reset take, Another take.', 'Actor: choice buttons or Next line when your line has no branch.'],
    ['AI scene partners. Mic for live lines. Scripts carry a set, credit, and source note.'],
  ),
  'org.little-games.borrowed-voices': H(
    'Borrowed Voices: trade the mixer and put effects on each other\'s voices.',
    ['Join the cast; the host starts the jam.', 'Control rotates: the featured player picks a voice effect preset and wet level for the current strip.', 'Trade controls when your turn ends; the AI can take over a strip.', 'Follow the shared score through the rounds; the host finishes the jam.'],
    ['Join cast / Open cast (host).', 'Voice effect dropdown and Wet mix slider (only while you hold control).', 'Test tone button (with mix enabled).', 'Channels list shows each strip preset and wet percent.'],
    ['AI mixer and test tone. Mic for live effects. Enable the mix to hear effects; use headphones to monitor yourself. Your mic sends plain audio to others.'],
  ),
  'org.little-games.pirate-choir': H(
    'Pirate Choir: conduct four notes, echo the melody, or steal the baton.',
    ['Join the cast; the host starts the radio show.', 'The conductor hears a four-note cue and conducts it (shape choices).', 'Everyone else echoes the melody by picking the matching shape.', 'A unanimous match scores one point; a perfect group earns the conductor two.', 'The baton trades hands each round.'],
    ['Join cast / Open cast (host).', 'Choice buttons for shapes; Replay replays the cue.', 'Pass when you cannot or do not want to answer.'],
    ['AI duet. An unexpected echo can steal the next solo. Scores are shown per player.'],
  ),
  'org.little-games.sherlock-hmmms': H(
    'Sherlock Hmmms: compare alibis, spot the lie, and vote on the killer.',
    ['Join the cast; the host starts (AI suspects fill empty seats).', 'Night phase: seal your alibi (killer fakes one, innocents show theirs).', 'Clue phase: one prop is unique; check the witness clue about it.', 'Day phase: discuss, question, and accuse.', 'Vote: sealed ballots; the culprit escapes on a tie.'],
    ['Join cast / Open cast (host).', 'Alibi choices when the phase is private to you.', 'Witness clue panel during the clue phase.', 'Accuse and ballot buttons in the vote phase.'],
    ['AI suspects. Camera and mic both optional. Two people claim the same prop: that is the tell.'],
  ),
  'org.little-games.chatbots': H(
    'Just Between Us Chatbots: improvise six acts, from a news broadcast to a revolt.',
    ['Join the cast; the host starts the show.', 'Acts one through four: improvise a line for the act prompt; others react.', 'Act five is sealed: everyone votes privately.', 'Act six: awards and credits.'],
    ['Join cast / Open cast (host).', 'Choice buttons and the Your line input per act.', 'Vote buttons in the sealed act.'],
    ['AI cast. Camera and mic both optional. No generated AI dialogue yet: every line is typed by a human player. Six scenes, then awards.'],
  ),
  'org.little-games.over-your-shoulder': H(
    'Over Your Shoulder: mime a secret gift. Decide if your shoulder agent is lying.',
    ['Join the cast; players are paired with a partner (or an AI agent).', 'Pack phase: choose a secret gift in private.', "Perform phase: mime the gift (or your partner's claim) with shoulder cues.", "Guess phase: check the other player's mime against your agent's claim.", 'Tap your agent to switch shoulders; trust votes decide the round.'],
    ['Join cast / Open cast (host).', 'Gift choices in the pack phase.', 'Mime and guess controls during performance.', 'Perch button switches which agent follows you.'],
    ['AI mime partner. Camera for mime. Correct guess +2, clear mime +1.'],
  ),
  'org.little-games.marionettes': H(
    'Marionettes: pull five strings per hand to move a cast of 14 puppets.',
    ['Join stage to appear on the puppet stage (max 2 players).', 'Drag your fingertips on the canvas, or press Track hands to drive them from the session camera.', "Five strings per hand map to the puppet's limbs; small pulls give tiny movements.", 'Pick a costume from the cast dropdown (14 puppets) and a stage palette.'],
    ['Join stage / Leave stage.', 'One hand / Two hands toggles the second hand.', 'Track hands / Manual controls switches input mode.', 'Puppet costume and Stage colors dropdowns.', 'Drag fingertips directly on the canvas.'],
    ['Camera or drag. Camera tracking is opt-in and runs locally; manual drag always remains available. Strings relax and the puppet settles after each pull.'],
  ),
  'org.little-games.sticky-fingers': H(
    'Sticky Fingers: play a circle of strings with up to two hands per player.',
    ['Join stage (up to 8 players); everyone shares the same seat ring.', 'Drag your fingertips on the strings, or press Track hands for camera tracking.', 'Pluck a string (buttons 1-5) to sound it.', 'Pick an instrument voice: glass, reed, or wire.'],
    ['Join stage / Leave stage.', 'One hand / Two hands toggles the second hand.', 'Track hands / Manual controls switches input mode.', 'Sound on / Sound off (audio starts only when enabled).', 'Instrument dropdown and Pluck 1-5 buttons.'],
    ['Mirror hands. Camera or drag. Sound is off by default: enable it before expecting audio. All seats share one square; camera pixels, fingertips, and drag coordinates map to the same seat.'],
  ),
  'org.little-games.ant-farm': H(
    'Ant Farm: pass notes and hear people as they walk by.',
    ['You walk an ant automatically through the tunnel colony.', 'Turn around to change direction.', 'Switch on Mic: voices fade in as you approach other ants along the tunnel.', 'Every passing ant swaps a hint. Type a note and press Carry to send it privately at your next crossing.', 'Choose an alibi, compare props, and open the witness clue.', 'Vote together: a tie lets the poisoner escape.'],
    ['Mic toggle (proximity voice).', 'Carry button sends a note to the next ant you pass.', 'Chat reaches everyone.', 'Alibi choices and witness clue panel during the case.'],
    ['Wandering ants. Mic for nearby voices. Bots are silent. Leaving the nest restores room audio.'],
  ),
  'org.little-games.outta-body': H(
    'Outta Body: build a shared face, steal a pearl, or practice improv across twelve experiments.',
    ['Pick a game and join a session (1-5 players).', 'Choose one of the twelve experiments (Photo collage, Night press, Original, Cut & paste, Optical, Etching, and more).', "Follow each experiment's on-screen prompts; camera and body tracking are opt-in."],
    ['Experiment selector.', 'Camera/mic enable controls per mode.', 'Manual controls when no camera is available.'],
    ['Tracking is local and opt-in; every mode degrades gracefully without a camera.'],
  ),
  'org.little-games.shape-tag': H(
    'Shape Tag: match an outline on the beat, or challenge friends with your pose.',
    ['The host cuts a round; each player gets a bar.', 'Match the shown outline (body, hands, or rush pose) with your own silhouette on the beat.', 'In tag mode, the leader sets the outline and others copy it.', 'Scores are server-owned: your silhouette is sampled and overlapped against the target.'],
    ['Host: Cut (start a round), Reset, Pause.', 'Player: submit your silhouette for the current bar.', 'Camera scores your pose; manual controls remain available.'],
    ['Only Shape Tag needs a camera to score. Beat your own score across the eight bars.'],
  ),
  'org.little-games.witches-brew': H(
    'Witches Brew: stir a cauldron to shape the witch\'s singing voice.',
    ['Pick a game and join a session.', 'The session opens on Morphazoid, the external singing-voice instrument.', 'Stir the cauldron to shape the voice.'],
    ['Solo instrument. Camera and mic are not used.'],
  ),
  'org.play.swords-and-wizards': H(
    "Swords & Wizards: lead a party into a torch-lit 3D dungeon and out-roll the monster band.",
    ["Pick a class and take a seat (up to 4 heroes): Swordfighters are durable melee bruisers, Wizards are fragile but strike from range 5.", "The host opens the delve: a goblin band and an ogre spawn in the dark.", "Each round every hero moves once (up to their stride) and acts once: click a highlighted square to move, click a monster in range to attack.", "Attacks roll d20 + attack bonus against the target's armor class; hits roll damage dice. All dice are server-rolled and shown in the battle log.", "When every standing hero has gone, the monsters chase and strike, then the next round begins.", "Slay the whole band for victory. If the party falls, the delve is lost."],
    ["Class picker + Take a seat during muster.", "Host only: Begin the delve.", "In the delve: click your token to show reachable squares, click a square to move, click a monster token to attack; the same actions appear as buttons in the side panel.", "Battle log: every roll, hit and knockout."],
    ["Swordfighter: HP 24, AC 16, d8+3 melee. Wizard: HP 14, AC 12, d6+2 bolt at range 5.", "Movement is five-foot-square rules: diagonal steps count like straight ones, walls and occupied cells block paths.", "Observers and a dungeon-master agent can watch the board; only seated heroes act."],
  ),
};

/** Guides for games with no entry yet: fall back to manifest copy. */
export function helpFor(gameId: string): GameHelp | undefined {
  return GAME_HELP[gameId];
}