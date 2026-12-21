var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// vendor/gamebrain/sherlock-hums/scenes.mjs?v=cr2
var sets = {
  verona: { photo: "verona", props: ["letter", "rose"], costumes: ["pearl", "plume"], lens: [[29, 34, 69, 0], [77, 46, 104, -6]] },
  train: { photo: "train", props: ["ticket", "pencil"], costumes: ["cloche", "rail"], lens: [[21, 49, 106, -5], [76, 32, 93, 0]] },
  lighthouse: { photo: "light", props: ["cup", "watch"], costumes: ["wool", "oilskin"], lens: [[23, 57, 108, 8], [77, 36, 99, 9]] },
  observatory: { photo: "telescope", props: ["apple", "glass"], costumes: ["orbit", "velvet"], lens: [[30, 39, 85, -15], [78, 26, 62, 14]] },
  salon: { photo: "salon", props: ["bag", "ticket"], costumes: ["plumage", "cravat"], lens: [[32, 47, 100, 0], [75, 28, 72, 0]] },
  heath: { photo: "heath", props: ["cup", "knife"], costumes: ["root", "thorns", "root"], lens: [[18, 35, 94, 19], [50, 44, 104, 0], [83, 35, 94, -19]] },
  window: { photo: "window", props: ["ticket", "pencil"], costumes: ["fedora", "bun"], lens: [[24, 55, 110, -4], [74, 24, 71, 0]] },
  shop: { photo: "shop", props: ["watch", "cup"], costumes: ["cap", "lens", "bowler"], lens: [[17, 36, 102, -6], [51, 31, 81, 0], [84, 36, 103, 5]] },
  ship: { photo: "ship", props: ["letter", "watch"], costumes: ["navy", "wool"], lens: [[21, 28, 76, -12], [70, 51, 110, -11]] },
  customs: { photo: "customs", props: ["apple", "glass"], costumes: ["rail", "fedora", "rail"], lens: [[17, 34, 93, 0], [51, 48, 109, 0], [84, 23, 66, 0]] },
  news: { photo: "telescope", props: ["pencil", "letter"], costumes: ["bob", "storm"], lens: [[25, 41, 93, 0], [76, 29, 80, 0]] },
  mirror: { photo: "salon", props: ["fan", "comb"], costumes: ["sun", "plumage"], lens: [[50, 49, 100, 0], [85, 21, 71, 8]] },
  diamond: { photo: "shop", props: ["microphone", "baseball"], marks: [[0.5, 0.634], [0.906, 0.792]], costumes: ["booth", "coach"], lens: [[25, 38, 88, 5], [75, 36, 88, -5]] },
  removal: { photo: "salon", props: ["hat", "cup"], marks: [[0.14, 0.824], [0.87, 0.84]], costumes: ["porter", "hauler"], lens: [[24, 29, 64, -8], [76, 38, 86, 8]] },
  council: { photo: "heath", props: ["gavel", "pencil"], marks: [[0.105, 0.768], [0.895, 0.768]], costumes: ["chair", "resident", "minutes"], lens: [[18, 29, 80, 0], [50, 37, 86, 0], [82, 29, 80, 0]] },
  nest: { photo: "heath", props: ["apple", "letter"], costumes: ["ant", "ant"], lens: [[24, 36, 83, 0], [72, 36, 83, 0]] }
};
var filmProps = Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, k === "news" ? [] : v.props]));
var rooms = [
  ["Music room", "A guest killed the pianist at midnight.", "rose", "watch"],
  ["Dressing room", "A guest stabbed the magician backstage.", "comb", "ticket"],
  ["Opera house", "A guest poisoned the tenor before his high note.", "fan", "rose"],
  ["Observatory", "The astronomer died before she could name the new star.", "glass", "watch"],
  ["Glasshouse", "The botanist was found under the night-blooming orchid.", "apple", "cup"],
  ["Dead letter office", "The postmaster died with an unmailed confession in his hand.", "pencil", "letter"]
];
var stories = {};
for (const [set, title, premise, roles, question, caught, escaped] of [
  ["nest", "The Queen Is Dead", "The queen was poisoned in the nursery. Every passing ant swaps a note.", "Poisoner / Worker", "Who doctored the honeydew?", "The nurse scrapes the last poison off the egg.", "The new queen asks for the same breakfast."],
  ["salon", "Tea Through the Window", "The hostess is dead. The tea came through the window. The hand never went back out.", "Killer / Caller", "Who poured the last cup?", "The gardener identifies the glove.", "The house rings for more hot water."],
  ["ship", "The Missing Coast", "Somewhere between Lisbon and Tangier, a spy copied a treaty map. A fishing village hangs in the balance.", "Spy / Delegate", "Who copied the map?", "The captain holds the film up to daylight.", "By dawn the village changes countries."],
  ["lighthouse", "Seven Seconds of Dark", "The keeper was pushed between flashes. His daughter saw a sleeve.", "Killer / Visitor", "Who pushed the keeper?", "His daughter recognizes the cuff.", "The sea gives back one shoe."],
  ["customs", "Diplomatic Fruit", "Two embassies claim the same apple. Someone swallowed the microfilm inside it.", "Courier / Official", "Who ate the dispatch?", "The courier asks for water and a lawyer.", "Both ambassadors are served the core."],
  ["observatory", "A Private Moon", "During the eclipse someone flashed a submarine timetable across the strait.", "Agent / Observer", "Who signalled the fleet?", "The fleet receives a correction.", "Every submarine surfaces at once."],
  ["news", "Dead Air", "A missing anchor just read tomorrow\u2019s obituaries. Someone here spliced the tape.", "Forger / Crew", "Who cut the tape?", "A studio light reveals the seam.", "The anchor begins reading your names."],
  ["heath", "The Crow Inquest", "The bellringer hangs from an oak with a feather under his tongue.", "Killer / Mourner", "Who silenced the bells?", "The crows give back the rope.", "The village wakes to a thirteenth chime."]
]) {
  const props2 = set === "salon" ? ["cup", "fan"] : sets[set].props;
  stories[rooms.length] = { set, title, roles: roles.split(" / "), question, caught, escaped };
  rooms.push([title, premise, ...props2]);
}
var common = ["hat", "pipe", "lens", "knife"];
var objects = [.../* @__PURE__ */ new Set([...common, ...rooms.flatMap((r) => r.slice(2)), ...Object.values(filmProps).flat()])];

// vendor/gamebrain/sherlock-hums/cinema.mjs?v=cr3
var cinema_exports = {};
__export(cinema_exports, {
  begin: () => begin,
  command: () => command,
  programmeOrder: () => programmeOrder,
  scripts: () => scripts,
  tick: () => tick,
  view: () => view
});

// vendor/gamebrain/playtest/green-wear-photos.js
function photo(id, label2, file, size, crop, bounds, edge, mirror = 0) {
  const [x, y, width, height] = bounds;
  return {
    id,
    label: label2,
    x,
    y,
    width,
    height,
    src: new URL(`./green-wear-photos/${file}.jpg`, import.meta.url).href,
    photo: { size, crop, edge, mirror }
  };
}
var photoWigs = [
  photo(
    "regency",
    "Regency curls",
    98176,
    [600, 371],
    "47 34 505 315",
    [-0.78, -0.63, 1.56, 0.96],
    "M52 222Q53 211 62 209Q55 193 75 181Q72 164 98 141Q100 113 147 104L188 83L165 81Q168 70 189 67Q191 51 225 54L242 44L247 51Q284 37 312 37L359 41Q379 50 388 56Q413 55 422 66Q451 45 455 92Q462 117 479 138L506 168Q523 173 536 192Q553 206 543 231Q538 262 503 249Q498 285 462 284Q424 284 418 298Q424 312 402 318Q374 315 371 290Q369 273 385 267Q360 266 360 250C355 234 311 229 288 242Q269 247 259 236Q232 228 215 256Q240 266 229 298Q227 312 198 317Q162 324 141 342Q125 341 129 316Q156 332 173 307Q141 320 124 294Q109 292 105 271Q75 295 59 243Q49 237 52 222Z"
  ),
  photo(
    "court",
    "Court sweep",
    156975,
    [475, 625],
    "91 53 428 374",
    [-0.96, -0.55, 1.92, 1.67],
    "M306 59Q280 68 252 75Q215 80 172 109Q134 137 125 175Q110 197 111 245Q91 302 101 348L117 395L132 419L150 414L155 377L165 358Q188 349 193 331Q205 370 240 352Q261 330 240 317Q220 343 215 314L219 279Q233 273 244 255Q275 258 287 231Q291 210 268 220Q267 239 251 230Q234 200 280 171L306 157Z",
    305
  ),
  photo(
    "filigree",
    "Silver ringlets",
    "metal",
    [960, 720],
    "110 11 844 663",
    [-1.055, -0.627, 2.11, 1.658],
    "M533 81L501 66L489 49L466 70L415 47L350 22L282 30L243 28L191 54Q164 74 165 117L136 138L118 178Q111 250 168 248L175 235L178 309Q142 329 161 348L199 369L181 380Q192 391 203 382L208 402L186 422Q137 439 149 483L168 492L201 475L225 481L257 459L239 448L265 446Q274 436 237 416L269 409L260 381L278 338Q267 308 298 283L333 286L347 325L343 368Q366 398 337 424L342 461L333 486L341 516L333 560L346 585L344 607L364 665L399 650L392 629L404 616L397 594L405 568L395 532L382 517L388 471L386 437L396 397L387 366L396 351L385 315Q417 303 438 286L468 295L501 265L533 254Z",
    532
  )
];
var piece = (group, anchor, ...args) => ({ group, anchor, ...photo(...args) });
var photoPieces = [
  piece(
    "Clothes",
    "neck",
    "scarlet",
    "Embroidered cape",
    174306,
    [450, 625],
    "55 70 328 432",
    [-270, -32, 525, 691],
    "M58 367L107 140Q130 93 200 74Q223 99 232 99L263 80Q323 102 346 155L378 376L364 378L366 448L346 484L330 497L303 473L302 436L309 381L292 388L290 453L247 497L234 351L229 165L216 198L203 384L187 498L142 426L144 468L100 451L95 414L89 388Z"
  ),
  piece(
    "Clothes",
    "neck",
    "ochre",
    "Reboux cape",
    106686,
    [511, 625],
    "24 50 458 459",
    [-251, -37, 502, 503],
    "M161 137L163 107L170 97L161 86Q173 64 210 63L222 58L230 79L260 103L282 77L317 70L345 111L340 134Q386 154 413 241L411 248L479 429Q449 419 431 421Q385 436 383 452Q375 464 332 463Q311 462 294 492Q268 515 226 475L180 470Q147 448 141 454L92 453Q72 478 48 441L29 442L97 258L98 228L119 179Z"
  ),
  piece(
    "Hats",
    "brow",
    "plume",
    "Feather bonnet",
    168438,
    [429, 624],
    "182 26 216 256",
    [-120, -164, 256, 291],
    "M192 212L196 198L207 195L196 179L213 156L204 144L193 154L202 128L210 96L222 89L210 85L231 73L245 77L240 64L266 78L255 59L275 67L273 43L288 64L301 44L307 70L333 61L329 70L361 63L351 69L379 84L367 86L375 106L369 117L377 145L373 152L385 179L377 190L389 211L378 214L383 266L362 276L347 251Q333 199 302 188L241 175Q213 182 200 218Z"
  ),
  piece(
    "Glasses",
    "eyes",
    "lorgnon",
    "Loop spectacles",
    117455,
    [600, 247],
    "29 49 533 161",
    [-121, -31, 198, 60],
    "M31 165Q32 126 68 130C114 143 144 162 151 127Q161 78 214 65L213 57L234 55L237 65Q284 73 300 117Q351 64 414 114Q433 65 475 61L477 53L499 55L499 61C603 87 559 217 478 201Q431 194 413 130Q402 80 333 99Q305 106 301 140C294 213 199 234 161 170Q144 131 74 181Q38 200 31 165Z M35 162Q38 126 73 137Q118 152 142 149Q111 150 70 180Q37 192 35 162Z M155 134C164 46 289 47 298 134C293 224 156 228 155 134Z M418 128C423 44 547 38 555 130C552 218 420 222 418 128Z"
  ),
  piece(
    "Props",
    "lapel",
    "garnet",
    "Bird brooch",
    465244,
    [599, 505],
    "55 111 473 255",
    [-41, -21, 82, 44],
    "M61 176Q62 158 85 164L219 193Q225 177 222 146Q247 104 274 121Q249 156 296 171Q388 117 456 184Q525 181 522 243L500 240L493 262Q510 307 477 337L442 310Q447 271 403 270Q368 274 385 327Q379 365 344 361Q355 323 320 321L286 345L260 308L91 361Q70 362 67 347Z"
  )
];

// vendor/gamebrain/playtest/green-wear-hair.js?v=2
var wig = (id, label2, x, y, width, height) => ({
  id,
  label: label2,
  x,
  y,
  width,
  height,
  src: new URL(`./places/hair-${id}.webp`, import.meta.url).href
});
var wigs = [
  wig("wave", "Waves", -0.915, -0.645, 1.74, 1.74),
  wig("coil", "Curls", -1.025, -0.84, 2.08, 2.08),
  wig("silver", "Silver", -0.79, -0.62, 1.64, 1.64),
  wig("blunt", "Blunt cut", -0.95, -0.735, 1.84, 1.84),
  wig("bouffant", "Bouffant", -1.105, -0.95, 2.21, 2.21),
  wig("powder", "Powdered", -0.965, -0.72, 2.03, 2.03),
  ...photoWigs
];

// vendor/gamebrain/sherlock-hums/bulletin.mjs?v=cr2
var specials = [
  {
    title: "Live from My House",
    set: "news",
    roles: ["Anchor 1", "Anchor 2"],
    note: "Turn on Cam to sit at the desk. Read the fictional edition or load a bulletin.",
    chorus: ["Our signal is coming through the pipes.", "The neighbours have turned their chairs around.", "We are receiving a second moon.", "The phone lines are open.", "The rain has reached the stairs.", "Someone has unplugged the sea."],
    lines: [
      [0, "Look just beyond the lens.", "Live from my house. We begin with a rehearsal.", "dial"],
      [0, "Read this as a matter of public record.", "The stairs have voted to become a waterfall."],
      [1, "Indicate a spot at the back of the room.", "Visibility is poor near the curtains."],
      [0, "Lower your voice.", "And now, a report from inside the house."],
      [1, "Describe one small thing you can actually see.", "I can confirm the following with my own eyes\u2026"],
      [0, "Wait for a signal from the ceiling.", "That is all from us. Back to your house.", "dial"]
    ]
  },
  {
    title: "The Good Suit",
    set: "mirror",
    roles: ["Self", "Reflection"],
    note: "Daily affirmations \xB7 Your reflection answers. Each new line changes the fitting.",
    chorus: ["My trousers have decided to forgive me.", "I decline to become a monument.", "I forgive the ceiling.", "I grant myself the use of both hands.", "My name fits again.", "The key may stay under the mat."],
    lines: [
      [0, "Look yourself in the eye.", "My face has carried me through every meeting so far.", "bell"],
      [1, "Adjust an imaginary tie.", "It has never once asked for a lift home."],
      [0, "Place your palm against the mirror.", "Today I shall give the small, frightened animal inside my suit a window seat."],
      [1, "Hold a door open.", "I am allowed to leave a room while the piano is still playing."],
      [0, "Begin to take off the suit.", "I can be deeply loved and still need the afternoon off."],
      [1, "Take the first part of the afternoon off.", "Somewhere in this house is a chair that expects nothing of me.", "bell"]
    ]
  }
];
var clean = (s, n) => typeof s === "string" ? s.replace(/[\p{Cc}\p{Cf}<>]/gu, " ").replace(/\s+/g, " ").trim().slice(0, n) : "";
var recent = (v, now, hours) => Number.isFinite(v) && v >= now - hours * 36e5 && v <= now + 9e5;
function checkEdition(input, now) {
  const out = {};
  if (input?.custom) out.custom = clean(input.custom, 200);
  const h = input?.headline, w = input?.weather;
  if (h && recent(h.at, now, 72) && clean(h.title, 180) && clean(h.by, 50)) {
    out.headline = { title: clean(h.title, 180), by: clean(h.by, 50), at: h.at };
  }
  if (w && recent(w.at, now, 3) && clean(w.line, 175)) out.weather = { line: clean(w.line, 175), at: w.at };
  if (!out.custom && !out.headline && !out.weather) throw Error("No recent reports. Add a local story or try again.");
  return out;
}
var stamp = (at) => new Date(at).toISOString().slice(0, 16).replace("T", " ") + " UTC";
function edition(script, input) {
  const { custom, headline, weather } = input;
  const lines = script.lines.map((row) => row.slice());
  lines[0][2] = "Live from my house. Here is our bulletin.";
  lines[1][2] = custom || (headline ? "From " + headline.by + ". " + headline.title : "We go straight to the weather desk.");
  lines[2][2] = weather?.line || "No weather report on the wire. Here is what I can see from the window\u2026";
  const note = [custom ? "Local story \xB7 supplied by the director" : headline ? "Spaceflight News API \xB7 " + headline.by + " \xB7 " + stamp(headline.at) : "", weather ? "Open-Meteo \xB7 " + stamp(weather.at) : ""].filter(Boolean).join(" / ");
  lines[1][1] = note;
  if (weather) lines[2][1] = "Open-Meteo \xB7 " + stamp(weather.at) + " \xB7 Look straight into the camera.";
  return { ...script, note, lines };
}

// vendor/gamebrain/sherlock-hums/comedy.mjs?v=cr2
function fork(open, options, close) {
  const [first, ...rest] = options;
  if (rest.some((q) => q.lines.length !== first.lines.length)) throw Error("Alternate cuts must keep the cue count.");
  return { lines: [...open, ...first.lines, ...close], fork: { at: open.length - 1, options } };
}
var comedies = [
  {
    title: "Who\u2019s on First?",
    set: "diamond",
    roles: ["Announcer", "Coach"],
    note: "On the radio. Choose a base and interview its occupant.",
    chorus: ["Testing, one, two, third.", "I can hear myself in the bleachers.", "That man has my pencil.", "Somebody tell him he\u2019s on the air.", "It\u2019s the other microphone.", "We\u2019ve lost the ball."],
    ...fork([
      [0, "Turn the microphone toward the coach.", "For the folks at home. Who\u2019s on first?"],
      [1, "Nod. Start to leave.", "Exactly."],
      [0, "Pull the coach back by an imaginary sleeve.", "I need a name for the scorecard."],
      [1, "Mark three corners in the air.", "Who on first. What on second. I Don\u2019t Know on third."],
      [0, "Cover the microphone.", "You\u2019re his coach. How can you not know?"],
      [1, "Uncover it. Smile at the sponsors.", "I know him very well. He\u2019s my son-in-law."],
      [0, "Point to a base. Pick it below.", "I\u2019ll get a word with the man himself."]
    ], [
      { label: "First base", lines: [
        [1, "Cup one hand around your mouth.", "Who! You\u2019re on the radio!"],
        [0, "Offer the microphone to the empty chair.", "Who am I talking to?"],
        [1, "Shield the man\u2019s eyes from the sun.", "He\u2019s nodding."],
        [0, "Stare straight down the lens.", "Tell him to nod louder."]
      ] },
      { label: "Second base", lines: [
        [1, "Shout across the diamond.", "What! Say something!"],
        [0, "Turn up the gain.", "What did he say?"],
        [1, "Be gentle.", "He said his name."],
        [0, "Give the mic a cautious tap.", "That\u2019s what I thought he said."]
      ] },
      { label: "Third base", lines: [
        [1, "Wave a runner over.", "Here\u2019s I Don\u2019t Know."],
        [0, "Offer a firm handshake.", "Nice to meet you. What do you do?"],
        [1, "Break up a fight before it starts.", "Careful. He thinks you\u2019re offering him second."],
        [0, "Take back the handshake.", "I don\u2019t know what to say."]
      ] }
    ], [
      [1, "Follow a long fly ball with your eyes.", "There goes the ball!", "crack"],
      [0, "Rise with the crowd.", "Who\u2019s coming home?"],
      [1, "Start folding the scorecard.", "They all are. My wife made lasagna."]
    ])
  },
  {
    title: "Mind the Piano",
    set: "removal",
    roles: ["Top end", "Bottom end"],
    note: "Mime a grand piano between your screens. Never lift anything.",
    chorus: ["Mind the wallpaper.", "That\u2019s the second floor.", "That was the second floor.", "My chandelier!", "I can see my flat from here.", "I live in the basement."],
    ...fork([
      [0, "Grip an invisible corner at the edge of the picture.", "Have you got your end?"],
      [1, "Settle under an immense weight.", "I\u2019ve got my end and a good deal of yours."],
      [0, "Tilt a fraction to the left.", "It\u2019s a very valuable instrument."],
      [1, "Tilt twice as far the other way.", "It\u2019s playing my thumb.", "piano"],
      [0, "Squint up the stairwell.", "We\u2019ll turn on three."],
      [1, "Glance at your trapped hands.", "On three or after three?"],
      [0, "Start the count. Make your move on the last word.", "One. Two."]
    ], [
      { label: "Let go early", lines: [
        [1, "Sink out of frame. Let the crash finish.", "Three.", "piano"],
        [0, "Peer down into the camera.", "Could you go a shade lower?"],
        [1, "Show only your eyes.", "I\u2019m in the lobby."]
      ] },
      { label: "Sneeze", lines: [
        [1, "Throw both hands up to catch a sneeze.", "Bless you!", "piano"],
        [0, "Catch one tiny flying key.", "I\u2019ve got middle C."],
        [1, "Spit an imaginary key into your hand.", "I\u2019ve got the one on either side."]
      ] },
      { label: "Turn sideways", lines: [
        [1, "Turn the wrong way and freeze, cheek against the lens.", "Stop.", "piano"],
        [0, "Look through a very narrow gap.", "Can you see the door?"],
        [1, "Try to blink with one eye only.", "I\u2019m wearing it."]
      ] }
    ], [
      [0, "Read the delivery slip for the first time.", "Hang on. Flat B."],
      [1, "Very slowly, release one finger.", "We\u2019re in flat B."],
      [0, "Turn the slip the right way up.", "It says we\u2019re meant to take it out."],
      [1, "Both of you let go at once.", "After three.", "piano"]
    ])
  },
  {
    title: "The Public Has One Minute",
    set: "council",
    roles: ["Chair", "Resident", "Minute taker"],
    note: "A city council livestream. Enter a ruling in the minutes.",
    chorus: ["My bin has a blue check.", "Mine\u2019s on the zoning board.", "I share mine with my ex.", "It knows where I shop.", "It signed my kid out of school.", "Mine\u2019s watching this right now."],
    ...fork([
      [0, "Look just above the camera.", "The chair recognizes the woman with the garbage can.", "gavel"],
      [1, "Glance sideways.", "It\u2019s the other way round. It brought me."],
      [2, "Type with one finger.", "The new smart bins have the right to appeal."],
      [1, "Hold up your phone.", "It says I put a yogurt lid in the wrong side. I did. I was crying."],
      [0, "Give the empty space beside her a chance to speak.", "And what does the bin want?"],
      [2, "Read a notification.", "An apology. And Sundays."],
      [1, "Put the phone down.", "It\u2019s already got the house on Wednesdays."],
      [0, "Select a ruling. Try to sound elected.", "I\u2019m ready to rule."]
    ], [
      { label: "Fine the bin", lines: [
        [2, "Check your inbox.", "The bin has paid the fine."],
        [1, "Check your own phone.", "With my card."],
        [0, "Make a small note.", "Thank you for supporting the arts."]
      ] },
      { label: "Give it Sundays", lines: [
        [2, "Type up the settlement.", "The bin gets Sundays and alternate Christmases."],
        [1, "Try to keep your voice steady.", "Can I at least call on its birthday?"],
        [0, "With genuine sympathy.", "Only if you\u2019re in its contacts."]
      ] },
      { label: "Hear the bin", lines: [
        [2, "Hold your phone to the lens like a tiny witness.", "It would like us to play a recording."],
        [1, "Lunge for the mute button.", "That\u2019s me singing in the kitchen."],
        [0, "Listen for two long beats.", "You have a lovely voice."]
      ] }
    ], [
      [2, "Read the new notification twice.", "The bin has withdrawn its complaint."],
      [1, "Look down beside you. Soften.", "Oh, sweetheart."],
      [2, "Look back up at the chair.", "It\u2019s running against you in November."],
      [0, "One tap. Smile for the stream.", "The chair no longer recognizes the garbage can.", "gavel"]
    ])
  }
];

// vendor/gamebrain/sherlock-hums/cinema.mjs?v=cr3
var sources = {
  verona: ["Adapted from William Shakespeare, Romeo and Juliet, II.ii \xB7 First printed 1597", "https://www.folger.edu/explore/shakespeares-works/romeo-and-juliet/an-introduction-to-this-text/"],
  heath: ["Adapted from William Shakespeare, Macbeth, I.i \xB7 First printed 1623", "https://www.folger.edu/explore/shakespeares-works/macbeth/an-introduction-to-this-text/"],
  salon: ["Adapted from Oscar Wilde, The Importance of Being Earnest, Act I \xB7 First staged 1895", "https://www.londonmuseum.org.uk/collections/v/object-67347/the-importance-of-being-earnest/"],
  diamond: ["A new take on Abbott & Costello\u2019s Who\u2019s on First? \xB7 Radio debut 1938 \xB7 New dialogue 2026", "https://baseballhall.org/discover/short-stops/greatest-baseball-skit"]
};
var scripts = [
  {
    title: "Romeo & Juliet",
    set: "verona",
    roles: ["Juliet", "Romeo"],
    note: "Verona \xB7 A name overheard below a balcony.",
    lines: [
      [0, "Look down into the street.", "O Romeo, Romeo! Wherefore art thou Romeo?", "bell"],
      [0, "Test the words under your breath.", "Deny thy father and refuse thy name."],
      [1, "Stay hidden. Ask the audience.", "Shall I hear more, or shall I speak at this?"],
      [0, "Grip the sill as if it might give way.", "I could give up Capulet tonight. Would you know me in the morning?"],
      [1, "Step into the light.", "Call me by the name you wish I had."],
      [0, "Listen for someone in the next room.", "Who is there? You heard me speaking to myself.", "knock"],
      [1, "Take something from your pocket.", "I carry my name on a scrap of paper. Watch me tear it."],
      [0, "Reach for the falling pieces.", "I know that voice. If they see you here, they will kill you."],
      [1, "Say it quietly enough to make her lean in.", "Then come a little closer."]
    ]
  },
  {
    title: "The Last Train",
    set: "train",
    roles: ["Passenger", "Clerk"],
    note: "An original two-hander \xB7 New York, 1911",
    lines: [
      [1, "Put a finger on a name in the ledger.", "You bought two tickets yesterday.", "rails"],
      [0, "Do not look up.", "I would like to return the one by the window."],
      [1, "Hold the ticket to the light.", "It was punched in Albany at six this morning."],
      [0, "Count out coins, one at a time.", "My wife died in March."],
      [1, "Look directly into the camera.", "She asked me for a pencil."],
      [0, "Stop counting.", "Did she write anything down?", "bell"],
      [1, "Turn the ledger around.", "An address. She said you would know the way."],
      [0, "Leave the money.", "Keep the second ticket. I can walk from here.", "rails"]
    ]
  },
  {
    title: "The Outgoing Tide",
    set: "lighthouse",
    roles: ["Ruth", "Tom"],
    note: "Lantern room \xB7 Low tide \xB7 A teacup",
    chorus: ["The wind has changed.", "His name is still on the door.", "We could wait for morning.", "He kept every piece.", "I lent him the glue.", "There goes the last boat."],
    lines: [
      [0, "Hold the teacup in both hands.", "He wanted us to do it from up here.", "fog"],
      [1, "Test the wind with a wet finger.", "Most of him will blow straight back in."],
      [0, "Turn the handle toward the lens.", "Remember how he glued this back on?"],
      [1, "Follow the crack with a finger.", "He blamed me for that till the day he died."],
      [0, "Meet his eyes.", "I know."],
      [1, "Let it sink in.", "You little shit."],
      [0, "Tip the cup toward the edge of the frame.", "Put your hand under mine.", "bell"],
      [1, "Slide a palm under the cup.", "Wait. Let me get a good grip."]
    ]
  },
  {
    title: "First Contact",
    set: "observatory",
    roles: ["Astronomer", "Father"],
    note: "Observatory \xB7 An eclipse \xB7 An apple",
    chorus: ["Our shadows have doubled.", "The birds have gone quiet.", "I can see Venus.", "My dog thinks it\u2019s bedtime.", "The flowers closed.", "There\u2019s a ring of light."],
    lines: [
      [0, "Look through the eyepiece.", "It\u2019s starting. Can you see the screen?", "dial"],
      [1, "Feel along the desk.", "I can tell when you turn it on."],
      [0, "Put the eyepiece aside.", "Did they bring you the apple?"],
      [1, "Lift the apple to your cheek.", "Cold as a stone."],
      [0, "Draw the curve in the air.", "Take a little bite at two o\u2019clock."],
      [1, "Bite. Trace the missing crescent.", "About that much?"],
      [0, "Tilt your head.", "You\u2019re a minute ahead of the moon.", "dial"],
      [1, "Close your eyes. Hold very still.", "Tell me when it catches up."]
    ]
  },
  {
    title: "The Handbag",
    set: "salon",
    roles: ["Lady Bracknell", "Jack"],
    note: "A marriage interview. Produce the handbag.",
    chorus: ["We kept the receipt.", "I recall the stitching.", "There was a label.", "It was very good leather.", "It went with everything.", "I carried it myself."],
    lines: [
      [0, "Fold your hands. Interview a prospective son-in-law.", "Now, Mr Worthing. Your parents?"],
      [1, "Sit up straighter.", "I seem to have been mislaid by both of them."],
      [0, "Lower your chin a fraction.", "And the gentleman who brought you up?"],
      [1, "Be quite precise.", "Mr Cardew found me. In a handbag."],
      [0, "Let the silence run.", "A handbag?", "knock"],
      [1, "Lift it by the handles.", "Black leather. An ordinary size. It fastened beautifully."],
      [0, "Examine the stitching.", "Where, precisely, was it handed in?"],
      [1, "Produce the ticket.", "The cloakroom at Victoria Station.", "rails"],
      [0, "Breathe in through the nose.", "A cloakroom."],
      [1, "Try to improve matters.", "The Brighton line."],
      [0, "Rise very slightly.", "Find yourself a relation. Preferably two. Before the season ends."],
      [1, "Push the bag toward her.", "I could have this sent round in a cab this afternoon."],
      [0, "Look from the bag to the audience.", "You propose to introduce me to the luggage?"]
    ]
  },
  {
    title: "Three Witches",
    set: "heath",
    roles: ["First Witch", "Second Witch", "Third Witch"],
    note: "A storm on the heath. Raise a cup to a stranger.",
    chorus: ["A drum under the ground.", "I smelt the iron.", "The horses turned.", "The moon was out at noon.", "I saw a crown of flies."],
    lines: [
      [0, "Lift the cup. Listen to it.", "When shall we three meet again?", "thunder"],
      [1, "Catch a drop of rain on your tongue.", "When the last blade has gone quiet."],
      [2, "Test the knife against the light.", "When one man calls it victory."],
      [0, "Turn the cup upside down.", "And the other?"],
      [1, "Look at the empty ground.", "The other will be under it."],
      [2, "Hold a finger against the sun.", "We have till sundown."],
      [0, "Locate a distant figure.", "Where shall we stand?"],
      [1, "Point straight at the lens.", "On the heath. In his path."],
      [2, "Lean close and say the name as a greeting.", "Macbeth.", "thunder"],
      [0, "Raise the cup to a returning soldier.", "Fair is foul,"],
      [1, "Return the toast.", "and foul is fair."],
      [2, "Blow across your palm until the others disappear.", "Leave him the fog. Let him find his own way through it."]
    ]
  },
  {
    title: "A Return, Unused",
    set: "window",
    roles: ["Passenger", "Clerk"],
    note: "Ticket window \xB7 The last departure \xB7 Ticket and pencil",
    chorus: ["I was behind him.", "He read that ticket six times.", "He let me go ahead.", "He let everybody go ahead.", "I heard the whistle.", "He never got on."],
    lines: [
      [0, "Slide the ticket under the lens.", "I\u2019d like to return this return."],
      [1, "Inspect both sides.", "Have you returned?"],
      [0, "Shake your head once.", "No."],
      [1, "Peer over the ticket.", "Then how did you get back?"],
      [0, "Keep your eyes on the counter.", "I never went."],
      [1, "Point with the pencil.", "Then you want to return the going half."],
      [0, "Put two fingers on the ticket.", "Both halves."],
      [1, "Cover half with your thumb.", "The coming-back half is perfectly good."],
      [0, "Look up at last.", "It brought me back, didn\u2019t it?"],
      [1, "Put the pencil down.", "From where?"],
      [0, "Glance over your shoulder.", "The platform. You\u2019d written your number on the back.", "rails"],
      [1, "Turn the ticket over slowly.", "That\u2019s the fare."],
      [0, "Begin to withdraw your hand.", "Oh."],
      [1, "Catch the ticket. Pick up the pencil.", "Wait. There\u2019s room underneath."]
    ]
  },
  {
    title: "Half a Turn",
    set: "shop",
    roles: ["Foreman", "Fitter", "Apprentice"],
    note: "Railway watch shop \xB7 Tea break \xB7 Watch and teacup",
    chorus: ["Something went past my nose.", "I saw it catch the light.", "It struck the window.", "It bounced off his collar.", "I heard a little plink."],
    lines: [
      [0, "Hold the watch inches from the lens.", "Catch the mainspring when I tap."],
      [1, "Snatch a cup from the edge of the frame.", "Ready."],
      [2, "Reach after it.", "That\u2019s my tea."],
      [0, "Tap the watch a beat too soon. Follow a speck with your eyes.", "On three. One\u2014", "knock"],
      [1, "Sweep the cup through the air. Freeze.", "Got it!"],
      [2, "Take the cup back. Drain it in one gulp.", "Much obliged."],
      [0, "Hold out a pinched finger and thumb.", "The spring, please."],
      [1, "Point proudly at the cup.", "In there."],
      [2, "Look into the cup. Look into the lens.", "It\u2019s moved."],
      [0, "Press an ear to the edge of the frame.", "Quiet."],
      [1, "Count the beats with one finger.", "He\u2019s running a little slow.", "tick"],
      [0, "Demonstrate a delicate winding motion.", "Half a turn. Left ear."],
      [1, "Reach out of frame and twist.", "There."],
      [2, "Jerk upright. Deliver this in a perfectly level voice.", "The six fifteen to Bristol will depart from platform nine.", "bell"]
    ]
  },
  {
    title: "Ten to Twelve",
    set: "ship",
    roles: ["Alf", "Bert"],
    note: "Mail liner \xB7 North Atlantic, 1913 \xB7 A letter and a watch",
    chorus: ["The mail room\u2019s awash.", "They\u2019ve lowered the last cutter.", "I can hear her plates going.", "The ladder\u2019s still clear.", "Someone\u2019s calling for the brothers.", "They can\u2019t hold her much longer."],
    lines: [
      [0, "Look down over the rail.", "One place in the cutter, Bert.", "fog"],
      [1, "Keep both hands on the wheel.", "Time?"],
      [0, "Cup the watch in your palm.", "Ten to twelve."],
      [1, "Tip your head toward the ladder.", "Still my watch, then. Up you go."],
      [0, "Offer the folded letter to the lens.", "Read this before I go."],
      [1, "Unfold it against the wheel.", "Dear Mum. I got Bert away safe."],
      [0, "Wind the watch below the frame.", "Go on."],
      [1, "Turn the page over.", "There\u2019s nothing else."],
      [0, "Hold the dial up to him.", "Midnight. I relieve you.", "bell"],
      [1, "Take one hand off the wheel.", "You moved the hands."],
      [0, "Take his place at the wheel.", "You never minded on Christmas Eve."],
      [1, "Fold the letter very carefully.", "What do I put on the rest of this page?"],
      [0, "Pull your collar tight.", "Tell her I had my coat on.", "fog"]
    ]
  },
  {
    title: "Port of Entry",
    set: "customs",
    roles: ["Inspector", "Traveller", "Deputy"],
    note: "Customs house \xB7 A wet Tuesday \xB7 An apple and a spyglass",
    chorus: ["I\u2019ve been in this queue since Friday.", "They let my luggage through.", "The small office closes at noon.", "I can hear a typewriter.", "I believe he\u2019s back from lunch."],
    lines: [
      [0, "Hold out a flat palm.", "Anything to declare?"],
      [1, "Produce the apple by its stalk.", "One apple."],
      [0, "Train the spyglass on its skin.", "Country of origin?"],
      [1, "Turn the apple a quarter turn.", "There. Just beyond the railway."],
      [0, "Adjust the focus with one finger.", "There\u2019s a customs officer in here."],
      [1, "Freeze with the apple raised.", "Whatever you do, don\u2019t blink."],
      [2, "Look up from a very small ledger.", "Passport, please.", "knock"],
      [0, "Keep one eye wide open.", "I haven\u2019t entered your country."],
      [2, "Consult the ledger.", "Your left eye arrived at nine fourteen."],
      [0, "Close that eye deliberately.", "I withdraw it."],
      [2, "Stamp the desk once.", "Departure.", "knock"],
      [0, "Open your eye to check.", "Satisfied?"],
      [2, "Stamp the desk again.", "Welcome back.", "knock"],
      [1, "Slip the apple into your pocket.", "I\u2019d get the season ticket."]
    ]
  },
  ...specials,
  ...comedies
].map((script) => {
  const { set } = script;
  const [credit, source] = sources[set] || ["Original dialogue \xB7 Cold Read \xB7 2026"];
  const section2 = ["diamond", "removal", "council", "salon", "window", "shop", "customs"].includes(set) ? "Comedy" : ["mirror", "news"].includes(set) ? "Studio" : "Drama";
  return { ...script, credit, source, section: section2 };
});
var programmeOrder = ["diamond", "removal", "council", "salon", "window", "shop", "customs", "news", "mirror", "verona", "train", "lighthouse", "observatory", "heath", "ship"].map((set) => scripts.findIndex((s) => s.set === set));
function mark(r, now) {
  const t = r.take;
  r.current = "film-" + r.round + "-" + ++t.revision;
  r.focus = r.chant = null;
  r.since = now;
  r.phase = t.finished ? "wrapped" : t.index < 0 ? "casting" : "rolling";
}
function begin(r, now) {
  r.round++;
  r.paused = false;
  r.take = { film: true, index: -1, script: 0, offset: 0, revision: 0, finished: false };
  mark(r, now);
}
var tick = () => false;
var cast = (r) => r.players.filter((p) => !p.gone);
function scriptOf(r) {
  const t = r.take, base = scripts[t.script], seats5 = cast(r);
  const script = base.set === "news" && t.edition ? edition(base, t.edition) : base;
  const players2 = seats5.map((_, i) => seats5[(t.offset + i) % seats5.length].id);
  const inserts = players2.slice(script.roles.length).map((_, j) => [
    j + script.roles.length,
    "Speak to the lens, then turn away.",
    (script.chorus || (t.script ? ["I found the pencil.", "That train ran empty.", "I heard him buy the tickets.", "She wore a veil.", "I saw her board.", "I know that address."] : ["Someone is in the garden.", "Keep the shutters closed.", "That boy has come before.", "I heard a name.", "The gate is open.", "I will say nothing."]))[j]
  ]);
  const lines = [...script.lines.slice(0, 4), ...inserts, ...script.lines.slice(4)];
  const after = script.fork ? script.fork.at + inserts.length : null;
  if (script.fork && Number.isInteger(t.pick)) {
    const branch = script.fork.options[t.pick].lines;
    lines.splice(after + 1, branch.length, ...branch);
  }
  const choices = after === t.index ? script.fork.options.map((q) => q.label) : null;
  return { ...script, players: players2, lines, choices };
}
function command(r, p, b, now) {
  const t = r.take, { players: players2, lines, choices } = scriptOf(r);
  function advance3() {
    if (b.pick !== void 0 && (!choices || !Number.isInteger(b.pick) || b.pick < 0 || b.pick >= choices.length))
      throw Error("Choose an action on the current cue.");
    if (choices) t.pick = b.pick ?? 0;
    t.index++;
  }
  if (b.op === "hair" && !t.finished) {
    if (!["", "own"].includes(b.style) && !wigs.some((w) => w.id === b.style)) throw Error("Choose hair from the rack.");
    t.hair ??= {};
    t.hair[p.id] = b.style;
    return;
  }
  if (b.op === "cut") {
    if (b.action === "select" && Number.isInteger(b.scene) && b.scene >= 0 && b.scene < scripts.length) {
      t.script = b.scene;
      t.index = -1;
      t.finished = false;
      delete t.pick;
      delete t.window;
      delete t.hair;
    } else if (b.action === "shot" && scripts[t.script].set === "news" && !t.finished) {
      if (b.window !== "" && !players2.includes(b.window)) throw Error("Choose a cast member.");
      t.window = b.window || null;
      return;
    } else if (b.action === "bulletin" && scripts[t.script].set === "news" && t.index < 0) {
      t.edition = checkEdition(b.edition, now);
    } else if (b.action === "rotate" && t.index < 0) t.offset = (t.offset + 1) % players2.length;
    else if (b.action === "back" && t.index >= 0) {
      t.index--;
      t.finished = false;
    } else if (b.action === "reset") {
      t.index = -1;
      t.finished = false;
      delete t.pick;
    } else if (b.action === "next" && !t.finished) advance3();
    else throw Error("Choose a scene.");
  } else if (b.op === "submit" && players2[lines[t.index]?.[0]] === p.id) advance3();
  else throw Error("The current actor or director can advance.");
  t.finished = t.index >= lines.length;
  mark(r, now);
}
function view(r) {
  const { title, set, note, credit, source, roles, players: players2, lines, choices } = scriptOf(r), t = r.take;
  const [seat2, direction, text2, sound] = lines[t.index] || [];
  return {
    ...t,
    title,
    set,
    note,
    credit,
    source,
    choices,
    leads: roles.length,
    roles: players2.map((id, i) => ({ id, name: roles[i] || (set === "news" ? "Reporter " : "Witness ") + (i - roles.length + 1) })),
    direction,
    text: text2,
    sound,
    actor: players2[seat2],
    count: lines.length,
    answers: []
  };
}

// vendor/gamebrain/sherlock-hums/scenes.mjs?v=307e5605548a
var sets2 = {
  verona: { photo: "verona", props: ["letter", "rose"], costumes: ["pearl", "plume"], lens: [[29, 34, 69, 0], [77, 46, 104, -6]] },
  train: { photo: "train", props: ["ticket", "pencil"], costumes: ["cloche", "rail"], lens: [[21, 49, 106, -5], [76, 32, 93, 0]] },
  lighthouse: { photo: "light", props: ["cup", "watch"], costumes: ["wool", "oilskin"], lens: [[23, 57, 108, 8], [77, 36, 99, 9]] },
  observatory: { photo: "telescope", props: ["apple", "glass"], costumes: ["orbit", "velvet"], lens: [[30, 39, 85, -15], [78, 26, 62, 14]] },
  salon: { photo: "salon", props: ["bag", "ticket"], costumes: ["plumage", "cravat"], lens: [[32, 47, 100, 0], [75, 28, 72, 0]] },
  heath: { photo: "heath", props: ["cup", "knife"], costumes: ["root", "thorns", "root"], lens: [[18, 35, 94, 19], [50, 44, 104, 0], [83, 35, 94, -19]] },
  window: { photo: "window", props: ["ticket", "pencil"], costumes: ["fedora", "bun"], lens: [[24, 55, 110, -4], [74, 24, 71, 0]] },
  shop: { photo: "shop", props: ["watch", "cup"], costumes: ["cap", "lens", "bowler"], lens: [[17, 36, 102, -6], [51, 31, 81, 0], [84, 36, 103, 5]] },
  ship: { photo: "ship", props: ["letter", "watch"], costumes: ["navy", "wool"], lens: [[21, 28, 76, -12], [70, 51, 110, -11]] },
  customs: { photo: "customs", props: ["apple", "glass"], costumes: ["rail", "fedora", "rail"], lens: [[17, 34, 93, 0], [51, 48, 109, 0], [84, 23, 66, 0]] },
  news: { photo: "telescope", props: ["pencil", "letter"], costumes: ["bob", "storm"], lens: [[25, 41, 93, 0], [76, 29, 80, 0]] },
  mirror: { photo: "salon", props: ["fan", "comb"], costumes: ["sun", "plumage"], lens: [[50, 49, 100, 0], [85, 21, 71, 8]] },
  diamond: { photo: "shop", props: ["microphone", "baseball"], marks: [[0.5, 0.634], [0.906, 0.792]], costumes: ["booth", "coach"], lens: [[25, 38, 88, 5], [75, 36, 88, -5]] },
  removal: { photo: "salon", props: ["hat", "cup"], marks: [[0.14, 0.824], [0.87, 0.84]], costumes: ["porter", "hauler"], lens: [[24, 29, 64, -8], [76, 38, 86, 8]] },
  council: { photo: "heath", props: ["gavel", "pencil"], marks: [[0.105, 0.768], [0.895, 0.768]], costumes: ["chair", "resident", "minutes"], lens: [[18, 29, 80, 0], [50, 37, 86, 0], [82, 29, 80, 0]] },
  nest: { photo: "heath", props: ["apple", "letter"], costumes: ["ant", "ant"], lens: [[24, 36, 83, 0], [72, 36, 83, 0]] }
};
var filmProps2 = Object.fromEntries(Object.entries(sets2).map(([k, v]) => [k, k === "news" ? [] : v.props]));
var rooms2 = [
  ["Music room", "A guest killed the pianist at midnight.", "rose", "watch"],
  ["Dressing room", "A guest stabbed the magician backstage.", "comb", "ticket"],
  ["Opera house", "A guest poisoned the tenor before his high note.", "fan", "rose"],
  ["Observatory", "The astronomer died before she could name the new star.", "glass", "watch"],
  ["Glasshouse", "The botanist was found under the night-blooming orchid.", "apple", "cup"],
  ["Dead letter office", "The postmaster died with an unmailed confession in his hand.", "pencil", "letter"]
];
var stories2 = {};
for (const [set, title, premise, roles, question, caught, escaped] of [
  ["nest", "The Queen Is Dead", "The queen was poisoned in the nursery. Every passing ant swaps a note.", "Poisoner / Worker", "Who doctored the honeydew?", "The nurse scrapes the last poison off the egg.", "The new queen asks for the same breakfast."],
  ["salon", "Tea Through the Window", "The hostess is dead. The tea came through the window. The hand never went back out.", "Killer / Caller", "Who poured the last cup?", "The gardener identifies the glove.", "The house rings for more hot water."],
  ["ship", "The Missing Coast", "Somewhere between Lisbon and Tangier, a spy copied a treaty map. A fishing village hangs in the balance.", "Spy / Delegate", "Who copied the map?", "The captain holds the film up to daylight.", "By dawn the village changes countries."],
  ["lighthouse", "Seven Seconds of Dark", "The keeper was pushed between flashes. His daughter saw a sleeve.", "Killer / Visitor", "Who pushed the keeper?", "His daughter recognizes the cuff.", "The sea gives back one shoe."],
  ["customs", "Diplomatic Fruit", "Two embassies claim the same apple. Someone swallowed the microfilm inside it.", "Courier / Official", "Who ate the dispatch?", "The courier asks for water and a lawyer.", "Both ambassadors are served the core."],
  ["observatory", "A Private Moon", "During the eclipse someone flashed a submarine timetable across the strait.", "Agent / Observer", "Who signalled the fleet?", "The fleet receives a correction.", "Every submarine surfaces at once."],
  ["news", "Dead Air", "A missing anchor just read tomorrow\u2019s obituaries. Someone here spliced the tape.", "Forger / Crew", "Who cut the tape?", "A studio light reveals the seam.", "The anchor begins reading your names."],
  ["heath", "The Crow Inquest", "The bellringer hangs from an oak with a feather under his tongue.", "Killer / Mourner", "Who silenced the bells?", "The crows give back the rope.", "The village wakes to a thirteenth chime."]
]) {
  const props2 = set === "salon" ? ["cup", "fan"] : sets2[set].props;
  stories2[rooms2.length] = { set, title, roles: roles.split(" / "), question, caught, escaped };
  rooms2.push([title, premise, ...props2]);
}
var common2 = ["hat", "pipe", "lens", "knife"];
var objects2 = [.../* @__PURE__ */ new Set([...common2, ...rooms2.flatMap((r) => r.slice(2)), ...Object.values(filmProps2).flat()])];
function roomIndex(s) {
  if (Number.isInteger(s.setting) && rooms2[s.setting]) return s.setting;
  if (s.format === "murder") return Math.max(0, s.round - 1) % rooms2.length;
  return ["show", "jam", "radio"].includes(s.format) ? 2 : s.format === "shoulder" ? 1 : 0;
}

// vendor/gamebrain/sherlock-hums/colony.mjs?v=fresh1
var nestIndex = Number(Object.keys(stories2).find((i) => stories2[i].set === "nest"));
var inNest = (r) => r.format === "ants" || r.format === "murder" && stories2[roomIndex(r)]?.set === "nest";
var crew = (r) => r.players.filter((p) => !p.gone);
function begin2(r, now) {
  r.setting = nestIndex;
  r.phase = "roam";
  r.current = "roam";
  r.since = now;
  r.take = { ants: true };
  r.props = {};
  startTrail(r, now);
}
var tick2 = (r, now) => walk(r, now);
function view2(r, p, now) {
  const { trail, box } = trailView(r, p, now);
  return { ants: true, trail, mine: { box } };
}
function ant(id, x, i) {
  return { id, x, v: (i % 2 ? -1 : 1) * (1 + 0.071 * i) / 22e3, mail: [], next: "", sent: "" };
}
function enter(r, p, now) {
  tick2(r, now);
  const ants = r.colony.ants;
  const sorted = ants.map(({ x, v }) => ({ x: x - Math.floor(x), v })).sort((a, b) => a.x - b.x);
  let gap = -1, start;
  sorted.forEach((a, i) => {
    const length = (sorted[i + 1]?.x ?? sorted[0].x + 1) - a.x;
    if (length > gap) {
      gap = length;
      start = a;
    }
  });
  const newcomer = ant(p.id, start.x + gap / 2, ants.length);
  newcomer.v = -Math.sign(start.v) * Math.abs(newcomer.v);
  ants.push(newcomer);
}
function startTrail(r, now) {
  delete r.colony;
  if (!inNest(r) || !(r.take?.murder || r.take?.ants) || r.take.finished) return;
  const cast3 = crew(r);
  r.colony = { time: r.paused || now, seed: crypto.getRandomValues(new Uint32Array(1))[0], ants: cast3.map((p, i) => ant(p.id, i / cast3.length, i)) };
}
function walk(r, now, claim) {
  const c = r.colony;
  if (!c || r.take?.finished || r.paused || !inNest(r)) return false;
  const { ants } = c, dt = Math.min(3e4, Math.max(0, now - c.time)), meets = [];
  for (const [i, a] of ants.entries()) for (const b of ants.slice(i + 1)) {
    const d = a.x - b.x, v = a.v - b.v;
    if (!v) continue;
    for (let t = ((v > 0 ? Math.floor(d) + 1 : Math.ceil(d) - 1) - d) / v; t <= dt; t += 1 / Math.abs(v)) meets.push({ a, b, t });
  }
  function give(a, b, at) {
    const other = crew(r).find((p) => p.id === b.id), player = crew(r).find((p) => p.id === a.id);
    const line = a.next || claim?.(a.id);
    if (a.next) {
      a.next = "";
      a.sent = other.name;
    }
    if (line) {
      b.mail.unshift({ from: player.name, line, at });
      b.mail.length = Math.min(5, b.mail.length);
    }
    a.last = at;
  }
  for (const { a, b, t } of meets.sort((a2, b2) => a2.t - b2.t)) {
    const at = now - dt + t;
    give(a, b, at);
    give(b, a, at);
  }
  for (const a of ants) a.x += dt * a.v;
  c.time = now;
  return dt > 0;
}
function carry(r, p, b) {
  const ant2 = r.colony?.ants.find((a) => a.id === p.id);
  if (!ant2 || !inNest(r) || r.take.finished || r.paused) throw Error("The trail is closed.");
  if (b.action === "turn") ant2.v = -ant2.v;
  else if (b.action === "carry" && typeof b.line === "string" && b.line.trim()) {
    ant2.next = b.line.trim().slice(0, 96);
    ant2.sent = "";
  } else throw Error("Write a note for the next ant.");
}
function trailView(r, p, now) {
  if (!r.colony || !inNest(r)) return null;
  const { time, ants, seed } = r.colony, me = ants.find((a) => a.id === p.id);
  return {
    trail: ants.map(({ x, v, last }, i) => ({ seed: i ? void 0 : seed, facing: Math.sign(v), x: r.take.finished ? x : x + v * ((r.paused || now) - time), v: r.paused || r.take.finished ? 0 : v, last })),
    box: { mail: me.mail, next: me.next, sent: me.sent }
  };
}

// vendor/gamebrain/sherlock-hums/murder.mjs?v=fresh1
var murder_exports = {};
__export(murder_exports, {
  begin: () => begin3,
  carry: () => carry,
  command: () => command2,
  exchange: () => exchange,
  publicMurder: () => publicMurder,
  startTrail: () => startTrail,
  tick: () => tick3,
  view: () => view3
});
var props = [
  ["key", "brass", "silver"],
  ["glove", "lace", "leather"],
  ["rose", "red", "white"],
  ["cane", "ivory", "ebony"],
  ["watch", "gold", "steel"],
  ["fan", "silk", "paper"],
  ["scarf", "striped", "plain"],
  ["ring", "ruby", "pearl"]
];
var roll = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
var pick = (a) => a[roll(a.length)];
var seats = (r) => r.players.filter((p) => !p.gone);
var label = (prop, detail) => props[prop][detail + 1] + " " + props[prop][0];
function enter2(r, phase, now) {
  r.phase = phase;
  r.since = now;
  r.current = "murder-" + r.round + "-" + phase;
  r.focus = null;
  r.chant = null;
  r.wash = phase === "verdict" ? "coral" : "amber";
}
function begin3(r, now) {
  const players2 = seats(r), bots = players2.filter((p) => p.bot);
  const completed = r.casesPlayed || 0;
  const tutorial = r.demo && completed === 0 && bots.length > 0;
  const killer = tutorial ? pick(bots) : r.demo && completed === 1 ? players2.find((p) => p.id === r.host) : pick(players2);
  const deck2 = props.map((_, i) => i), cards = {};
  for (const p of players2) {
    p.score = 0;
    p.vote = null;
    p.advice = "";
    if (p !== killer) cards[p.id] = { prop: deck2.splice(roll(deck2.length), 1)[0], detail: roll(2) };
  }
  const owner = pick(players2.filter((p) => p !== killer));
  r.round++;
  r.paused = false;
  r.take = {
    murder: true,
    tutorial,
    killer: killer.id,
    owner: owner.id,
    cards,
    claims: {},
    ballots: {},
    finished: false
  };
  startTrail(r, now);
  enter2(r, "alibi", now);
}
function testimony(t, p, choice) {
  const item = t.cards[p.id] || t.cards[t.owner];
  t.claims[p.id] = { prop: item.prop, detail: p.id === t.killer ? choice : item.detail };
}
function botClaim(t, p) {
  testimony(t, p, t.tutorial ? 1 - t.cards[t.owner].detail : roll(2));
}
function conclude(r, now) {
  const t = r.take, players2 = seats(r);
  const counts = players2.map((p) => Object.values(t.ballots).filter((id) => id === p.id).length);
  const most = Math.max(...counts);
  const leaders = players2.filter((_, i) => counts[i] === most);
  t.accused = leaders.length === 1 ? leaders[0].id : null;
  for (const p of players2) p.score = Number(p.id === t.killer ? t.accused !== t.killer : t.ballots[p.id] === t.killer);
  t.finished = true;
  r.casesPlayed = (r.casesPlayed || 0) + 1;
  enter2(r, "verdict", now);
}
function checkReady(r, now) {
  const t = r.take, players2 = seats(r);
  if (r.phase === "alibi" && players2.every((p) => t.claims[p.id])) enter2(r, "accuse", now);
  if (r.phase === "accuse" && players2.every((p) => Object.hasOwn(t.ballots, p.id))) conclude(r, now);
}
function botVote(t, p, players2) {
  const clue = t.cards[t.owner];
  const pair = players2.filter((q) => q !== p && t.claims[q.id].prop === clue.prop);
  const inconsistent = pair.filter((q) => t.claims[q.id].detail !== clue.detail);
  return pick(inconsistent.length ? inconsistent : pair).id;
}
function command2(r, p, b, now) {
  const t = r.take, players2 = seats(r);
  exchange(r, now);
  if (t.finished) {
    if (b.op === "cut") return begin3(r, now);
    throw Error("The verdict is in.");
  }
  if (b.op === "cut") {
    for (const q of players2) {
      if (r.phase === "alibi" && !t.claims[q.id]) botClaim(t, q);
      if (r.phase === "accuse") t.ballots[q.id] ??= null;
    }
  } else if (r.phase === "alibi") {
    if (t.claims[p.id]) throw Error("Already sealed.");
    const choice = b.op === "pass" ? roll(2) : b.choice;
    if (b.op !== "pass" && choice !== 0 && !(p.id === t.killer && choice === 1)) throw Error("Pick an alibi.");
    testimony(t, p, choice);
  } else {
    if (Object.hasOwn(t.ballots, p.id)) throw Error("Already voted.");
    const suspect = players2[b.choice];
    if (b.op !== "pass" && (!Number.isInteger(b.choice) || !suspect || suspect === p)) throw Error("Choose another player.");
    t.ballots[p.id] = b.op === "pass" ? null : suspect.id;
  }
  checkReady(r, now);
}
function exchange(r, now) {
  return walk(r, now, (id) => {
    const c = r.take.claims[id];
    return c ? "Alibi \xB7 " + label(c.prop, c.detail) : "";
  });
}
function tick3(r, now) {
  const t = r.take;
  if (t.finished || r.paused || r.closed) return false;
  if (now - r.since < 950) return exchange(r, now);
  let changed = false;
  const players2 = seats(r);
  for (const p of players2.filter((p2) => p2.bot)) {
    if (r.phase === "alibi" && !t.claims[p.id]) {
      botClaim(t, p);
      changed = true;
    }
    if (r.phase === "accuse" && !Object.hasOwn(t.ballots, p.id)) {
      t.ballots[p.id] = botVote(t, p, players2);
      changed = true;
    }
  }
  changed = exchange(r, now) || changed;
  if (changed) checkReady(r, now);
  return changed;
}
function view3(r, p, now) {
  const t = r.take, players2 = seats(r), first = r.phase === "alibi", killer = p.id === t.killer;
  const name = (id) => players2.find((p2) => p2.id === id)?.name;
  const clue = t.cards[t.owner], item = t.cards[p.id] || clue;
  const result = {
    murder: true,
    scene: rooms2[roomIndex(r)][1],
    finished: t.finished,
    answers: [],
    mine: {
      killer,
      submitted: first ? !!t.claims[p.id] : Object.hasOwn(t.ballots, p.id),
      choices: first ? (killer ? [0, 1] : [item.detail]).map((d) => label(item.prop, d)) : []
    }
  };
  result.story = stories2[roomIndex(r)];
  const path = trailView(r, p, now);
  if (path) {
    result.trail = path.trail;
    result.mine.box = path.box;
  }
  if (!first) {
    result.clue = { prop: props[clue.prop][0], detail: props[clue.prop][clue.detail + 1] };
    result.claims = players2.map((q) => {
      const c = t.claims[q.id];
      return { name: q.name, prop: props[c.prop][0], label: label(c.prop, c.detail) };
    });
  }
  if (t.finished) {
    result.killer = name(t.killer);
    result.accused = name(t.accused) || null;
    result.caught = t.accused === t.killer;
    result.votes = players2.map((q) => ({ name: q.name, vote: name(t.ballots[q.id]) || "Pass" }));
  }
  return result;
}
function publicMurder(show) {
  const { mine, ...shared } = show;
  return shared;
}

// vendor/gamebrain/sherlock-hums/cast-names.js?v=96dde2dd0d50
var aliases = {
  Rook: "Midge",
  Cipher: "Hector",
  Hiss: "Pixel",
  Vice: "Lulu",
  Sable: "Dizzy",
  Slate: "Moss",
  Wick: "Hector",
  Rasp: "Pip",
  Tripwire: "Echo",
  Grift: "Fig",
  Vex: "Dot",
  Shiv: "Lux",
  Switch: "Plum",
  Hex: "Dot",
  Splice: "Lux"
};
var recording = (name) => Object.hasOwn(aliases, name) ? aliases[name] : name;
var machines = ["Rasp", "Tripwire", "Grift", "Vex", "Shiv", "Switch", "Hex", "Splice"];
var players = ["Rook", "Cipher", "Hiss", "Vice", "Sable", "Slate", "Wick"];

// vendor/gamebrain/sherlock-hums/standins.mjs?v=fresh1
var cast2 = [
  // name, description, preferred move, chance to take a dare / applaud / check every clue / match a tune
  ["Midge", "Cheerleader", 0, 70, 85, 65, 80],
  ["Hector", "Deadpan sleuth", 1, 25, 35, 100, 75],
  ["Pixel", "Pitch perfect", 2, 55, 55, 60, 100],
  ["Lulu", "Opera diva", 3, 85, 70, 45, 90],
  ["Dizzy", "Born rebel", 2, 90, 45, 30, 45],
  ["Moss", "Shy poet", 1, 30, 60, 80, 70]
].map(([name, style2, move, dare, clap, reason, ear]) => ({ name, style: style2, move, dare, clap, reason, ear }));
var roll2 = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
var chance = (percent) => roll2(100) < percent;
var persona = (p) => cast2.find((a) => a.name === recording(p.name)) || cast2[0];
function head(name, players2) {
  const slot = players.indexOf(name);
  if (slot !== -1) return players.map((_, i) => 1 + (i + slot) % players.length).concat(0).find((i) => !players2.some((p) => p.avatar === i));
  const start = cast2.findIndex((c) => c.name === name);
  return cast2.map((_, i) => 1 + (i + start) % cast2.length).find((i) => !players2.some((p) => p.avatar === i));
}
var inkStyles = ["Informer", "Sleuth", "Mimic", "Siren", "Saboteur", "Witness", "Double agent"];
function available(players2, ink = false) {
  const deck2 = ink ? players.map((name, i) => ({ name, style: inkStyles[i] })) : cast2;
  return deck2.filter((c) => !players2.some((p) => p.name.toLowerCase() === c.name.toLowerCase())).map(({ name, style: style2 }) => ({ name, style: style2, avatar: head(name, players2) }));
}
var style = (p) => inkStyles[players.indexOf(p.name)] ?? persona(p).style;
var applause = (p) => chance(persona(p).clap);
var selectKind = (p) => chance(persona(p).dare) ? "dare" : "truth";
function performance(p, used) {
  const choices = [0, 1, 2, 3].filter((i) => !used.includes(i));
  const favorite = persona(p).move;
  const prompt = choices.includes(favorite) ? favorite : choices.length ? choices[roll2(choices.length)] : roll2(4);
  return prompt;
}
function ballot(p, evidence) {
  const remembered = chance(persona(p).reason) ? evidence : evidence.slice(0, -1);
  const suspects = [0, 1, 2, 3].filter((i) => !remembered.includes(i));
  return suspects[roll2(suspects.length)];
}
var conduct = (p) => chance(60) ? persona(p).move : roll2(4);
var echo = (p, cue) => chance(persona(p).ear) ? cue : (cue + 1 + roll2(3)) % 4;

// vendor/gamebrain/sherlock-hums/radio.mjs?v=fresh1
var radio_exports = {};
__export(radio_exports, {
  begin: () => begin4,
  command: () => command3,
  tick: () => tick4,
  view: () => view4
});
var names = ["Staircase", "Waterfall", "Cat\u2019s cradle", "Heartbeat"];
var score = [[0, 4, 7, 12], [12, 7, 4, 0], [0, 9, 2, 7], [7, 7, 0, 0]];
var gestures = ["Four steps, floor to ceiling.", "Let the hand fall in four stages.", "Cross and uncross two fingers.", "Two pulses high, two pulses low."];
var rand = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
var seats2 = (r) => r.players.filter((q) => !q.gone);
var lead = (r) => seats2(r).find((q) => q.id === r.focus);
var part = (r, now, phase) => {
  r.phase = phase;
  r.current = "air-" + r.round + "-" + r.take.bar + "-" + phase;
  r.since = now;
  for (const q of seats2(r)) q.advice = "";
};
function passBaton(r, now) {
  const t = r.take;
  if (t.bar >= t.limit) {
    t.finished = true;
    r.focus = null;
    r.chant = "recognition";
    part(r, now, "encore");
    return;
  }
  const players2 = seats2(r), rebel = players2.find((q) => q.id === t.rebel);
  const eligible = players2.filter((q) => !t.served.includes(q.id));
  const next = (rebel && eligible.includes(rebel) ? rebel : eligible[0]) || rebel || players2[(players2.findIndex((q) => q.id === r.focus) + 1) % players2.length];
  r.focus = next.id;
  t.served.push(r.focus);
  t.bar++;
  t.votes = {};
  t.cue = null;
  t.rebel = null;
  t.shift = rand(6);
  r.wash = ["mint", "lilac", "coral", "amber"][(t.bar - 1) % 4];
  r.chant = "suspicion";
  part(r, now, "conduct");
}
function begin4(r, now) {
  r.round++;
  r.paused = false;
  for (const q of seats2(r)) {
    q.score = 0;
    q.vote = null;
  }
  r.take = { music: true, bar: 0, served: [], archive: [], limit: Math.max(4, seats2(r).length), pace: 405 };
  passBaton(r, now);
}
function announce(r, i, now) {
  if (!Number.isInteger(i) || !names[i]) throw Error("Choose a call.");
  r.take.cue = i;
  r.chant = null;
  part(r, now, "listen");
}
function mix(r, now) {
  const t = r.take, performers = seats2(r).filter((q) => q !== lead(r));
  let matches = 0;
  for (const q of performers) {
    if (t.votes[q.id] === t.cue) {
      matches++;
      q.score++;
    } else if (t.votes[q.id] >= 0 && !t.rebel) t.rebel = q.id;
  }
  const together = matches === performers.length && matches > 0;
  if (together && lead(r)) lead(r).score += 2;
  t.last = together ? "Unison. Two points for the conductor." : matches + " of " + performers.length + " matched. The other voices become harmony.";
  t.archive.push((lead(r)?.name || "Velvet") + " called " + names[t.cue] + " \xB7 " + matches + " echoes");
  t.pace = Math.min(530, Math.max(260, t.pace + (together ? -52 : 40)));
  r.chant = together ? "recognition" : "revolt";
  part(r, now, "remix");
}
function ready(r) {
  return seats2(r).filter((q) => q !== lead(r)).every((q) => q.id in r.take.votes);
}
function command3(r, p, b, now) {
  const t = r.take;
  if (t.finished) throw Error("Time for the encore.");
  if (b.op === "cut") {
    if (r.phase === "conduct") announce(r, rand(4), now);
    else if (r.phase === "listen") mix(r, now);
    else passBaton(r, now);
    return;
  }
  const choice = b.op === "pass" ? -1 : b.choice;
  if (r.phase === "conduct" && p === lead(r)) announce(r, choice === -1 ? rand(4) : choice, now);
  else if (r.phase === "listen" && p !== lead(r) && !(p.id in t.votes) && Number.isInteger(choice) && choice >= -1 && choice < 4) {
    t.votes[p.id] = choice;
    if (ready(r)) mix(r, now);
  } else throw Error("Wait for your cue.");
}
function tick4(r, now) {
  const t = r.take, age = now - r.since;
  if (t.finished || r.paused || r.closed) return false;
  if (!lead(r)) {
    passBaton(r, now);
    return true;
  }
  if (r.phase === "conduct" && lead(r).bot && age > 2100) {
    announce(r, conduct(lead(r)), now);
    return true;
  }
  if (r.phase === "listen") {
    let dirty = false;
    for (const q of seats2(r)) if (q.bot && q !== lead(r) && !(q.id in t.votes) && age > 4e3 + q.avatar * 340) {
      t.votes[q.id] = echo(q, t.cue);
      dirty = true;
    }
    if (ready(r)) {
      mix(r, now);
      return true;
    }
    return dirty;
  }
  if (r.phase === "remix" && age > 8500) {
    passBaton(r, now);
    return true;
  }
  return false;
}
function view4(r, p) {
  const t = r.take, leader = lead(r), caller = leader === p, name = leader?.name || "Velvet";
  const heard = t.cue != null, display = r.phase === "remix" || t.finished;
  const echo2 = seats2(r).filter((q) => q !== leader && q.id in t.votes);
  const ranked = seats2(r).sort((a, b) => b.score - a.score);
  const awards = ranked.map((q) => q.name + " \xB7 " + q.score + " pts");
  const winners = ranked.filter((q) => q.score === ranked[0].score).map((q) => q.name);
  const verdict = winners.length > 1 ? "Shared top score \xB7 " + winners.join(", ") : "Highest approval goes to " + awards[0] + ".";
  return {
    music: true,
    title: t.finished ? "The pirate broadcast" : display ? names[t.cue] : r.phase === "listen" ? "Steal the tune" : caller && r.demo ? "You conduct" : name + " conducts",
    sub: t.finished ? verdict : display ? t.last : heard ? "Match the shape of the four notes. A wrong answer creates a new voice." : "The conductor chooses a shape. Everyone else listens, watches and tries to match it.",
    task: t.finished ? "Your improvised set list is ready." : display ? "Sing your answer over everyone else\u2019s. Each match scores one point." : heard ? caller ? "Draw the four notes in the air. They\u2019re following you." : "Which shape did you hear? Copy the conductor\u2019s hand and choose an echo." : caller ? "Choose a signal, then conduct its shape with your hand." : "Face " + name + ". Copy the gesture as soon as the four notes begin.",
    progression: "Phrase " + t.bar + " / " + t.limit,
    leak: display ? t.last : "",
    choices: names.map((n, i) => n + " \xB7 " + gestures[i]),
    submitted: display || (heard ? caller || p.id in t.votes : !caller),
    answers: echo2.map((q) => ({ name: q.name, line: display ? names[t.votes[q.id]] || "Rest" : "Echo sealed" })),
    finished: !!t.finished,
    ...t.finished ? { credits: ["Pirate Choir", ...awards, ...t.archive] } : {},
    musicCue: heard ? score[t.cue].map((n) => 51 + n + t.shift) : null,
    pace: t.pace,
    harmonies: display ? echo2.filter((q) => t.votes[q.id] >= 0).map((q) => score[t.votes[q.id]].map((n) => 48 + n + t.shift)) : []
  };
}

// vendor/gamebrain/sherlock-hums/takeover.mjs?v=fresh1
var takeover_exports = {};
__export(takeover_exports, {
  begin: () => begin5,
  command: () => command4,
  perform: () => perform,
  tick: () => tick5,
  view: () => view5
});
var acts = ["broadcast", "interview", "cinema", "choir", "coup", "coronation"];
var washes = ["amber", "lilac", "mint", "amber", "coral", "lilac"];
var chants = ["recognition", "suspicion", "grief", "wonder", "revolt", "wonder"];
var titles = [
  "Best News Delivered Through a Borrowed Face",
  "Outstanding Advice to a Household Appliance",
  "Most Supporting Role by a Single Eyebrow",
  "First Chair in the Orchestra of Closed Mouths",
  "Best Attempt to Unionize a Vowel",
  "Lifetime Achievement in Arriving Just After the Fanfare"
];
var roll3 = () => crypto.getRandomValues(new Uint32Array(1))[0];
var members = (r) => r.players.filter((p) => !p.gone);
var humans = (r) => members(r).filter((p) => !p.bot);
var clean2 = (s) => typeof s === "string" ? s.replace(/[<>\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 160) : "";
var short = (s, n = 55) => s.length > n ? s.slice(0, n - 1).trimEnd() + "\u2026" : s;
var current = (r) => r.take.scenes.at(-1);
var answered = (r, p) => current(r).answers.some((a) => a.id === p.id);
var phaseLine = (r, index) => {
  const scene = r.take.scenes[index];
  const lines = scene.answers.filter((a) => !a.pass);
  const answer = lines.find((a) => a.id === scene.lead) || lines[0];
  return answer ? " \xB7 \u201C" + short(answer.line) + "\u201D" : "";
};
function selectLead(r) {
  const { order, scenes } = r.take;
  const seats5 = members(r);
  const start = (scenes.length - 1) % order.length;
  return order.slice(start).concat(order.slice(0, start)).find((id) => seats5.some((p) => p.id === id));
}
function decide(r) {
  const votes = current(r).answers.filter((a) => !a.bot && !a.pass);
  const rebels = votes.filter((a) => a.choice !== 1).length;
  const loyal = votes.length - rebels;
  return { rebels, loyal, result: rebels > loyal ? "revolt" : loyal > rebels ? "rule" : "truce" };
}
function enter3(r, now) {
  const t = r.take;
  const n = t.scenes.length;
  if (n === 5) t.vote = decide(r);
  const scene = { answers: [], readyAt: null };
  t.scenes.push(scene);
  r.phase = acts[n];
  r.current = [r.round, n, roll3().toString(36)].join("-");
  r.since = now;
  r.focus = scene.lead = selectLead(r);
  r.chant = chants[n];
  r.wash = washes[n];
  if (n === 5) {
    if (t.vote.result === "revolt") {
      r.focus = null;
      r.wash = "mint";
      r.chant = "revolt";
    } else if (t.vote.result === "rule") {
      r.focus = members(r).find((p) => p.bot)?.id || scene.lead;
      r.wash = "coral";
      r.chant = "recognition";
    }
  }
  for (const p of r.players) p.advice = "";
}
function begin5(r, now) {
  const seats5 = members(r);
  if (seats5.length < 2 || seats5.length > (r.ink ? 8 : 6) || !humans(r).length) throw Error("Invite a friend or add a guest to start.");
  r.round = (r.round || 0) + 1;
  const first = r.demo || humans(r).length === 1 ? Math.max(0, seats5.findIndex((p) => p.id === r.host)) : roll3() % seats5.length;
  const order = seats5.slice(first).concat(seats5.slice(0, first)).map((p) => p.id);
  r.take = { order, scenes: [], seed: roll3(), finished: false };
  r.paused = false;
  for (const p of seats5) {
    p.score = 0;
    p.vote = null;
  }
  enter3(r, now);
}
function card(r, p) {
  const t = r.take, scene = current(r);
  const featured = members(r).find((q) => q.id === scene.lead) || members(r)[0];
  const lead2 = featured?.name || "the anchor";
  const solo = featured?.id === p.id;
  if (r.phase === "broadcast") return {
    title: "The nine o\u2019clock hum",
    sub: "Report on a mysterious hum spreading across the country.",
    task: solo ? "Anchor the bulletin. Read your headline without blinking." : "File a local headline. Deliver it from underneath an imaginary desk.",
    choices: [],
    placeholder: "Write the headline\u2026"
  };
  if (r.phase === "interview") return {
    title: "The hum calls in",
    sub: "The hum wants to be loved. Give it advice." + phaseLine(r, 0),
    task: solo ? "You\u2019re the agony aunt. Give the hum one piece of terrible advice." : "Call in with advice. Whisper it to the side of your screen.",
    choices: [],
    placeholder: "Your advice\u2026"
  };
  if (r.phase === "cinema") return {
    title: "Close-up of a feeling",
    sub: "Film the advice in one silent shot." + phaseLine(r, 1),
    task: solo ? "Direct the shot. Give one instruction, then frame it with your fingers." : "Play a prop in the shot. Choose your action and hold it for three seconds.",
    choices: [],
    placeholder: "A shot, a gesture or a line\u2026"
  };
  if (r.phase === "choir") return {
    title: "The order of the closed mouth",
    sub: "Score the last shot." + phaseLine(r, 2),
    task: solo ? "Conduct. Lift a finger to bring the hum in. Close your hand to cut it." : "Choose a part. Follow " + lead2 + " for one breath, with sound, hands or text.",
    choices: [],
    placeholder: "Your one-breath score\u2026"
  };
  if (r.phase === "coup") return {
    title: "Who owns the last breath?",
    sub: "Decide who owns the jingle. A tie means shared custody." + phaseLine(r, 3),
    task: "Votes open together. Your own demand counts as rebellion. Pass to abstain.",
    choices: ["Rebel", "Obey"],
    placeholder: "Your demand\u2026"
  };
  const { rebels, loyal, result } = t.vote;
  const outcome = {
    revolt: ["The people take the air", "Every face shares the light.", "Crown an ordinary object as your first act of independence."],
    rule: ["All hail the little red light", "The agents keep the jingle.", "Salute the on-air light and confess one absurd studio regulation."],
    truce: ["A crown with two heads", "Humans and agents share the station.", "Balance an imaginary crown between both hands. Give us one treaty clause."]
  }[result];
  return {
    title: outcome[0],
    sub: rebels + " rebel \xB7 " + loyal + " obey. " + outcome[1],
    task: outcome[2],
    choices: [],
    placeholder: "Your proclamation\u2026"
  };
}
function register(r, p, line, pass, choice, now) {
  current(r).answers.push({ id: p.id, name: p.name, bot: !!p.bot, line, pass, choice });
  if (!pass) p.score++;
  if (members(r).every((q) => answered(r, q))) current(r).readyAt = now - r.since;
}
function cut(r, now) {
  if (r.phase === "coronation") {
    r.take.finished = true;
    r.focus = null;
  } else enter3(r, now);
}
function command4(r, p, b, now) {
  if (!r.take || r.take.finished || r.closed || r.paused || b.turn != null && b.turn !== r.current)
    throw Error("That segment is closed.");
  if (!p || p.gone || p.bot || !members(r).includes(p)) throw Error("Take a seat first.");
  if (b.op === "cut") {
    if (p.id !== r.host) throw Error("Only the host can cut.");
    cut(r, now);
    return;
  }
  if (!["submit", "pass"].includes(b.op)) throw Error("Choose a cue or pass.");
  if (answered(r, p)) throw Error("You\u2019ve already answered.");
  const pass = b.op === "pass" || b.pass === true;
  let line = pass ? "Passed" : clean2(b.line);
  let choice = null;
  if (!line) {
    const choices = card(r, p).choices;
    if (!Number.isInteger(b.choice) || !choices[b.choice]) throw Error("Write a line or pass.");
    choice = b.choice;
    line = choices[choice];
  }
  register(r, p, line, pass, choice, now);
}
function perform(r, p, line, now) {
  const beat = current(r).answers.find((a) => a.id === p.id);
  if (!beat) return register(r, p, line, false, null, now);
  if (beat.pass) {
    beat.pass = false;
    beat.line = line;
    p.score++;
  }
}
function tick5(r, now) {
  if (!r.take || r.take.finished || r.paused || r.closed) return false;
  const scene = current(r), seats5 = members(r), age = now - r.since;
  if (!seats5.length) return false;
  let changed = false;
  if (!seats5.some((p) => p.id === scene.lead)) {
    scene.lead = selectLead(r);
    if (r.focus && !seats5.some((p) => p.id === r.focus)) r.focus = scene.lead;
    changed = true;
  }
  for (const [i, p] of seats5.entries()) {
    if (!p.bot || answered(r, p) || age < 1800 + i * 470) continue;
    register(r, p, "", true, null, now);
    changed = true;
  }
  if (scene.readyAt == null && seats5.every((p) => answered(r, p))) {
    scene.readyAt = age;
    changed = true;
  }
  if (scene.readyAt != null && age - scene.readyAt >= 7e3) {
    cut(r, now);
    changed = true;
  }
  return changed;
}
function credits(r, title) {
  const t = r.take;
  const awards = t.order.map((id, i) => {
    const lines = t.scenes.flatMap((s) => s.answers.filter((a) => a.id === id && !a.pass));
    const name = r.players.find((p) => p.id === id)?.name || lines[0]?.name || "An empty chair";
    if (!lines.length) return name + " \xB7 The Golden Pause, for keeping a secret even from the script";
    const category = titles[(i + t.seed) % titles.length];
    return name + " \xB7 " + category;
  });
  return [
    "Just Between Us Chatbots \xB7 Transmission " + r.round,
    title,
    ...awards,
    "Conspiracy by Moth & Coil \xB7 Velvet kept the lights on"
  ];
}
function view5(r, p) {
  const scene = current(r), seats5 = members(r);
  const part2 = card(r, p);
  const submitted = answered(r, p);
  const answers = scene.answers.filter((a) => !a.bot || !a.pass).map((a) => ({
    name: a.name,
    line: r.phase === "coup" && scene.readyAt == null && a.id !== p.id && !a.bot ? "Vote sealed" : a.line
  }));
  const done = seats5.filter((q) => answered(r, q)).length;
  const finished = r.take.finished;
  const progress = finished ? "Off air" : scene.readyAt != null ? "Hold for 7s" : done + "/" + seats5.length + " in";
  return {
    ...part2,
    submitted,
    answers,
    finished,
    progression: r.take.scenes.length + "/6 \xB7 " + progress,
    ...r.phase === "coronation" ? { credits: credits(r, part2.title) } : {}
  };
}

// vendor/gamebrain/sherlock-hums/shoulder.mjs?v=fresh1
var shoulder_exports = {};
__export(shoulder_exports, {
  begin: () => begin6,
  command: () => command5,
  departed: () => departed,
  partnerNames: () => partnerNames,
  tick: () => tick6,
  view: () => view6
});
var partnerNames = ["Pip", "Echo", "Fig", "Dot", "Lux", "Plum"];
var collections = [
  ["Contraband weather", [
    ["a sleepy volcano", "Make the eruption a yawn.", "Cup your hands, yawn, then burst your fingers skyward."],
    ["a pocket tornado", "Try to keep it in your pocket.", "Spin one finger fast. Trap it in an imaginary pocket."],
    ["a hiccuping cloud", "Let your shoulders do the talking.", "Puff out your cheeks. Jolt twice and wiggle rain down."]
  ]],
  ["The midnight kitchen", [
    ["a singing kettle", "Save your highest note for the pour.", "Hold one elbow up like a spout. Pucker and pour."],
    ["a runaway pancake", "Catch it before it hits the ceiling.", "Flip an invisible pan. Look up and run after it."],
    ["a jealous lemon", "Squeeze every last feeling out.", "Glare sideways. Twist both fists and make a sour face."]
  ]],
  ["The lost pet shop", [
    ["a shy peacock", "Hide behind all that splendour.", "Fan both hands behind your head. Hide your face."],
    ["a clockwork mouse", "Wind it up and watch it go.", "Twist a tiny key. Twitch your nose and scurry away."],
    ["a very heavy butterfly", "Make each wingbeat a heroic effort.", "Hook your thumbs. Flap both palms and slowly sink."]
  ]],
  ["Haunted luggage", [
    ["a hungry suitcase", "Give the handles sharp teeth.", "Open both arms like a lid. Snap at your sleeve."],
    ["a haunted mirror", "Let your reflection move first.", "Frame your face. Watch your other hand wave on its own."],
    ["a bottomless hat", "Reach all the way to yesterday.", "Lift something off your head. Plunge one arm into it."]
  ]],
  ["The miniature circus", [
    ["a tap-dancing spider", "Give every finger a turn.", "Walk eight fingers up your arm in a jaunty rhythm."],
    ["a rubber trumpet", "Let the final note stretch.", "Blow into one fist. Pull the other hand far away."],
    ["a floating elephant", "Even the trunk is weightless.", "Swing one arm from your nose. Rise onto tiptoe."]
  ]]
];
var phases = {
  pack: [35, "mint", "wonder", "Pack a secret gift", "Choose one gift in private. The shoulder crew will deliver it.", "Take your partner\u2019s suggestion or surprise them."],
  huddle: [7, "lilac", "suspicion", "Behind your backs", "The partners have left to swap parcels and forge labels.", "At least one label is true and at least one is false."],
  trust: [40, "amber", null, "Would your partner lie?", "Everyone mimes at once. A text clue appears after eight seconds.", "Mime your gift for its recipient. Watch your sender and judge your partner\u2019s claim."],
  unmask: [15, "coral", "revolt", "The parcels are open", "Two points for reading a label correctly. One if your recipient got it right.", "Check your receipt and see who fooled whom."],
  finale: [0, "mint", "recognition", "Over Your Shoulder", "", "The partners take a bow."]
};
var seats3 = (r) => r.players.filter((p) => !p.gone);
var roll4 = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
function shuffle(list) {
  const a = list.slice();
  for (let j = a.length - 1; j > 0; j--) {
    const i = roll4(j + 1), tmp = a[j];
    a[j] = a[i];
    a[i] = tmp;
  }
  return a;
}
var gifts = (t) => collections[t.themes[t.bar - 1]][1];
var partner = (t, p) => t.partners.find((q) => q.id === p.id);
var deck = (r) => r.phase === "pack" ? r.take.packed : r.take.votes;
var ready2 = (r) => seats3(r).every((p) => Object.hasOwn(deck(r), p.id));
var decisions = ["Trust", "Call bluff"];
function enter4(r, now, phase) {
  const t = r.take;
  r.phase = phase;
  r.current = "gift-" + r.round + "-" + ++t.step;
  r.since = now;
  r.focus = null;
  r.wash = phases[phase][1];
  r.chant = phases[phase][2];
  for (const p of seats3(r)) p.advice = "";
}
function pack(r, now) {
  const t = r.take;
  t.bar++;
  t.suggestions = {};
  t.packed = {};
  t.deliveries = {};
  t.votes = {};
  t.receipts = [];
  for (const p of seats3(r)) t.suggestions[p.id] = (partner(t, p).avatar + t.bar) % 3;
  enter4(r, now, "pack");
}
function begin6(r, now) {
  r.round++;
  r.paused = false;
  const castOrder = shuffle((r.ink ? machines : partnerNames).map((name, avatar) => ({ name, avatar })));
  if (r.ink) {
    const families = [[], []];
    for (const q of castOrder) families[q.avatar % 2].push(q);
    const first = castOrder[0].avatar % 2;
    for (let i = 0; i < castOrder.length; i++) castOrder[i] = families[(first + i) % 2].pop();
  }
  const partners = seats3(r).map((p, i) => {
    p.score = 0;
    p.vote = null;
    return { id: p.id, ...castOrder[i] };
  });
  r.take = {
    shoulder: true,
    partners,
    themes: shuffle(collections.map((_, i) => i)).slice(0, 3),
    bar: 0,
    step: 0,
    foiled: 0,
    fooled: 0,
    archive: [],
    finished: false
  };
  pack(r, now);
}
function conspire(r, now) {
  const t = r.take, order = shuffle(seats3(r));
  for (const p of order) t.packed[p.id] ??= t.suggestions[p.id];
  const volunteers = order.filter((p) => roll4(4) < (t.packed[p.id] === t.suggestions[p.id] ? 1 : 3));
  const liars = new Set(volunteers);
  if (!liars.size) liars.add(order[roll4(order.length)]);
  if (liars.size === order.length) liars.delete(order[roll4(order.length)]);
  t.deliveries = {};
  t.votes = {};
  for (const [i, p] of order.entries()) {
    const sender = order[(i + 1) % order.length];
    const actual = t.packed[sender.id];
    t.deliveries[p.id] = { sender: sender.id, claim: liars.has(p) ? (actual + 1 + roll4(2)) % 3 : actual };
  }
  enter4(r, now, "huddle");
}
function unmask(r, now) {
  const t = r.take, items = gifts(t), players2 = seats3(r);
  const before = new Map(players2.map((p) => [p, p.score]));
  t.receipts = players2.map((p) => {
    const parcel = t.deliveries[p.id], sender = players2.find((q) => q.id === parcel.sender);
    const actual = t.packed[sender.id], vote = t.votes[p.id] ?? -1;
    const correct = vote === -1 ? null : vote === 0 === (actual === parcel.claim);
    if (correct) {
      p.score += 2;
      sender.score++;
      t.foiled++;
    } else if (correct === false) t.fooled++;
    return {
      name: p.name,
      sender: sender.name,
      partner: partner(t, p).name,
      actual: items[actual][0],
      claim: items[parcel.claim][0],
      decision: decisions[vote] || "Pass",
      correct
    };
  });
  for (const [i, p] of players2.entries()) t.receipts[i].points = p.score - before.get(p);
  t.archive.push(
    "",
    "Delivery " + t.bar + " \xB7 " + collections[t.themes[t.bar - 1]][0],
    ...t.receipts.map((q) => q.sender + " \u2192 " + q.name + " \xB7 " + q.actual + ". " + q.partner + " claimed " + q.claim + ". " + q.decision + (q.correct === null ? "" : q.correct ? " (correct)" : " (fooled)") + " \xB7 +" + q.points)
  );
  enter4(r, now, "unmask");
}
function advance(r, now) {
  const t = r.take;
  if (r.phase === "pack") conspire(r, now);
  else if (r.phase === "huddle") enter4(r, now, "trust");
  else if (r.phase === "trust") unmask(r, now);
  else if (t.bar < t.themes.length) pack(r, now);
  else {
    t.finished = true;
    enter4(r, now, "finale");
  }
}
function departed(r, now) {
  const at = r.paused || now;
  if (r.phase === "huddle" || r.phase === "trust") conspire(r, at);
  else if (r.phase === "pack" && ready2(r)) conspire(r, at);
}
function command5(r, p, b, now) {
  const t = r.take;
  if (t.finished) throw Error("The parcels are open. Return to the lobby to play again.");
  if (b.op === "cut") return advance(r, now);
  if (!["pack", "trust"].includes(r.phase) || Object.hasOwn(deck(r), p.id)) throw Error("Wait for your next cue.");
  const packing = r.phase === "pack";
  const choice = b.op === "pass" ? packing ? t.suggestions[p.id] : -1 : b.choice;
  if (b.op !== "pass" && (!Number.isInteger(choice) || choice < 0 || choice >= (packing ? 3 : 2))) throw Error("Choose one of the cards.");
  deck(r)[p.id] = choice;
  if (ready2(r)) advance(r, now);
}
function autoChoice(r, p) {
  const t = r.take;
  if (r.phase === "pack") return roll4(3) ? t.suggestions[p.id] : conduct(p) % 3;
  const { claim, sender } = t.deliveries[p.id], items = gifts(t);
  const clue = items[t.packed[sender]][2];
  const reading = echo(p, items.findIndex((g) => g[2] === clue));
  return Number(reading !== claim);
}
function tick6(r, now) {
  const t = r.take, age = now - r.since;
  if (t.finished || r.paused || r.closed) return false;
  if (age >= 1e3 * phases[r.phase][0]) {
    advance(r, now);
    return true;
  }
  if (!["pack", "trust"].includes(r.phase)) return false;
  let dirty = false;
  for (const p of seats3(r)) if (p.bot && !Object.hasOwn(deck(r), p.id) && age >= 3200 + partner(t, p).avatar * 350) {
    deck(r)[p.id] = autoChoice(r, p);
    dirty = true;
  }
  if (ready2(r)) {
    advance(r, now);
    return true;
  }
  return dirty;
}
function privateCard(r, p, now) {
  const t = r.take, items = gifts(t), suggestion = t.suggestions[p.id];
  const packed = items[t.packed[p.id]]?.[0] || null;
  if (r.phase === "pack") return { suggestion, tip: items[suggestion][1], packed };
  if (r.phase !== "trust") return null;
  const parcel = t.deliveries[p.id], players2 = seats3(r);
  const sender = players2.find((q) => q.id === parcel.sender);
  const recipient = players2.find((q) => t.deliveries[q.id].sender === p.id);
  return {
    sender: sender.name,
    recipient: recipient.name,
    packed,
    suggestion,
    mime: items[t.packed[p.id]][2],
    claim: items[parcel.claim][0],
    hint: sender.bot || (r.paused || now) - r.since >= 8e3 ? items[t.packed[sender.id]][2] : "",
    vote: decisions[t.votes[p.id]] || (t.votes[p.id] === -1 ? "Pass" : null)
  };
}
function view6(r, p, now) {
  const t = r.take, players2 = seats3(r), packing = r.phase === "pack", reading = r.phase === "trust";
  const [duration, , , title, sub, task] = phases[r.phase];
  const answers = packing || reading ? players2.filter((q) => Object.hasOwn(deck(r), q.id)).map((q) => ({ name: q.name, line: "Ready" })) : [];
  const result = {
    shoulder: true,
    title,
    sub,
    task,
    duration,
    progression: "Delivery " + t.bar + " / " + t.themes.length,
    bar: t.bar,
    limit: t.themes.length,
    partners: players2.map((q) => partner(t, q)),
    away: r.phase === "huddle",
    mine: privateCard(r, p, now),
    choices: packing ? gifts(t).map((g) => g[0]) : reading ? decisions : [],
    submitted: !(packing || reading) || Object.hasOwn(deck(r), p.id),
    answers,
    receipts: t.receipts,
    foiled: t.foiled,
    fooled: t.fooled,
    finished: t.finished,
    leak: ""
  };
  if (packing) result.title = collections[t.themes[t.bar - 1]][0];
  if (t.finished) {
    const ranking = players2.sort((a, b) => b.score - a.score);
    const winners = ranking.filter((q) => q.score === ranking[0].score);
    result.sub = (winners.length > 1 ? "Shared top score \xB7 " : "Top score \xB7 ") + winners.map((q) => q.name).join(", ");
    result.credits = [
      result.sub,
      t.foiled + " read correctly \xB7 " + t.fooled + " fooled us",
      ...ranking.map((q) => q.name + " & " + partner(t, q).name + " \xB7 " + q.score + " pts"),
      ...t.archive
    ];
  }
  return result;
}

// vendor/gamebrain/sherlock-hums/jam.mjs?v=995bac9b348a
var jam_exports = {};
__export(jam_exports, {
  begin: () => begin7,
  command: () => command6,
  departed: () => departed2,
  tick: () => tick7,
  view: () => view7
});
var presets = ["Dry", "High", "Low", "Hall", "Radio", "Echo"];
var bpm = 96;
var beatMs = 6e4 / bpm;
var sections = [
  {
    phase: "soundcheck",
    duration: 30,
    title: "Soundcheck",
    sub: "Shape your own voice. Try a little wet signal, then bring it back.",
    line: "Sing your name on two notes. Repeat it as a question."
  },
  {
    phase: "trade",
    duration: 40,
    title: "Trade places",
    sub: "Everyone moves one seat around the circle. Mix your neighbour\u2019s voice.",
    line: "Pass a short rhythm around the room. Answer it in a new voice."
  },
  {
    phase: "takeover",
    duration: 16,
    title: "Choir takeover",
    sub: "The AI conductor has the effects. Keep singing as the sound changes."
  },
  {
    phase: "duet",
    duration: 40,
    title: "A duet with the machine",
    sub: "The circle reverses. Choose a voice effect. The conductor rides the wet level.",
    line: "Hold one vowel together. Take turns breaking it into syllables."
  },
  {
    phase: "coda",
    duration: 0,
    title: "Back in your own voice",
    sub: "Effects are off. You can keep talking or return to the lobby.",
    line: "Let the last note disappear."
  }
];
var calls = [
  ["Whisper a rhythm.", 4, 4],
  ["Float up on \u201Coo\u201D.", 1, 3],
  ["Answer low on \u201Cah\u201D.", 2, 1],
  ["Leave a gap for the echo.", 5, 5],
  ["Hold the chord.", 3, 2],
  ["Breathe out together.", 3, 3]
];
var levels = [28, 46, 74, 55, 38, 57, 82, 52];
var botPresets = [3, 1, 5, 4, 2, 3, 5, 1];
var allowed = /* @__PURE__ */ new Set(["op", "code", "token", "host", "turn", "after", "choice", "wet"]);
var seats4 = (r) => r.players.filter((p) => !p.gone);
var section = (t) => sections[t.part];
var pulse = (r, now) => Math.max(0, Math.floor(((r.paused || now) - r.since) / beatMs));
var callAt = (beat) => calls[Math.min(Math.floor(beat / 4), calls.length - 1)];
function controller(people, index, phase) {
  if (phase === "takeover" || phase === "coda") return null;
  const direction = phase === "trade" ? -1 : phase === "duet" ? 1 : 0;
  return people[(index + people.length + direction) % people.length];
}
function strips(r, beat) {
  const players2 = seats4(r);
  return players2.map((p, i) => {
    const id = p.id, driver = controller(players2, i, r.phase);
    let { preset, wet } = r.take.mix[id];
    if (r.phase === "coda") {
      preset = 0;
      wet = 0;
    } else if (r.phase === "takeover") {
      preset = callAt(beat)[1 + i % 2];
      wet = levels[(beat + i * 2) % levels.length];
    } else {
      if (driver.bot) {
        const offset = Math.floor(beat / 4) + driver.avatar + r.round;
        preset = botPresets[offset % botPresets.length];
        wet = levels[(Math.floor(beat / 2) + driver.avatar) % levels.length];
      }
      if (r.phase === "duet") wet = levels[(beat + 4 * (i % 2)) % levels.length];
    }
    return { id, controller: driver?.id ?? null, preset, wet };
  });
}
function retag(r) {
  const t = r.take;
  r.current = "jam-" + r.round + "-" + ++t.step;
  for (const p of seats4(r)) p.advice = "";
}
function enter5(r, now) {
  const t = r.take;
  r.phase = section(t).phase;
  r.since = now;
  r.focus = null;
  r.chant = null;
  r.wash = ["mint", "amber", "coral", "lilac", "mint"][t.part];
  t.finished = r.phase === "coda";
  t.requests = {};
  retag(r);
}
function begin7(r, now) {
  r.round++;
  r.paused = false;
  const mix2 = {};
  for (const p of seats4(r)) {
    p.score = 0;
    p.vote = null;
    mix2[p.id] = { preset: 3, wet: 30 };
  }
  r.take = { jam: true, part: 0, step: 0, mix: mix2, archive: [] };
  enter5(r, now);
}
function advance2(r, now) {
  const people = seats4(r), cue = section(r.take);
  r.take.archive.push("", cue.title + " \xB7 last mix", cue.line || cue.sub);
  for (const { id, preset, wet, controller: controller2 } of strips(r, pulse(r, now))) {
    r.take.mix[id] = { preset, wet };
    const mixer = people.find((q) => q.id === controller2)?.name || "AI conductor";
    r.take.archive.push(people.find((q) => q.id === id).name + " \xB7 " + presets[preset] + " " + wet + "% \xB7 " + mixer + (r.phase === "duet" ? " + AI" : ""));
  }
  r.take.part++;
  enter5(r, now);
}
function departed2(r) {
  retag(r);
}
function tick7(r, now) {
  if (r.paused || r.closed || r.take.finished || now - r.since < section(r.take).duration * 1e3) return false;
  advance2(r, now);
  return true;
}
function range(value, max) {
  return Number.isInteger(value) && value >= 0 && value <= max;
}
function command6(r, p, b, now) {
  const t = r.take;
  if (t.finished) throw Error("The jam has ended.");
  if (b.op === "cut") return advance2(r, now);
  if (now - r.since >= section(t).duration * 1e3) throw Error("The next cue is starting.");
  if (b.op !== "submit" || p.bot || p.gone || Object.keys(b).some((k) => !allowed.has(k))) throw Error("Use the mixer controls.");
  const choice = Object.hasOwn(b, "choice"), level = Object.hasOwn(b, "wet");
  if (!choice && !level || choice && !range(b.choice, presets.length - 1) || level && !range(b.wet, 100)) throw Error("Choose an effect or a level from 0 to 100.");
  const players2 = seats4(r);
  const target = players2.find((q, i) => controller(players2, i, r.phase) === p);
  if (!target || level && r.phase === "duet") throw Error("The conductor has that control.");
  const hits = (t.requests[p.id] || []).filter((time) => now - time < 1e3);
  if (hits.length >= 14) throw Error("Let the controls catch up for a moment.");
  t.requests[p.id] = [...hits, now];
  const mix2 = t.mix[target.id];
  if (choice) mix2.preset = b.choice;
  if (level) mix2.wet = b.wet;
}
function view7(r, p, now) {
  const t = r.take, cue = section(t), beat = t.finished ? 0 : pulse(r, now);
  const voices = strips(r, beat);
  const target = voices.find((a) => a.controller === p.id)?.id ?? null;
  const canMix = !!target && !r.paused, canLevel = canMix && r.phase !== "duet";
  const line = cue.line || callAt(beat)[0];
  return {
    jam: true,
    title: cue.title,
    sub: cue.sub,
    line,
    task: cue.sub,
    beat,
    bpm,
    duration: cue.duration,
    bar: t.part + 1,
    limit: sections.length - 1,
    progression: t.finished ? "Coda" : "Part " + (t.part + 1) + " / " + (sections.length - 1),
    choices: presets,
    answers: [],
    submitted: false,
    leak: "",
    strips: voices,
    target,
    canMix,
    canLevel,
    finished: t.finished,
    credits: t.finished ? [bpm + " bpm", ...t.archive] : []
  };
}

// vendor/gamebrain/sherlock-hums/cases.mjs?v=995bac9b348a
var cases = [
  {
    title: "The Missing Hum",
    intro: "At 2:13 someone unscrewed the hum from the hotel fridge. For the first time in its life, the butter could hear itself think.",
    question: "Who took the hum?",
    suspects: [
      { name: "Mona Melt", alibi: "I was in the lift teaching it to yodel." },
      { name: "Dr. Loaf", alibi: "I was getting my pores counted at the spa." },
      { name: "Velvet Joe", alibi: "I was asleep in the lobby piano." },
      { name: "Pip", alibi: "I was up on the roof flying a fitted sheet." }
    ],
    evidence: [
      "The lift camera shows Mona Melt conducting a high E at 2:13. Mona is clear.",
      "A full-body scan places Dr. Loaf at the spa at 2:13. All 608 pores accounted for.",
      "The piano tuner found Velvet Joe snoring under middle C at 2:13. Joe is clear.",
      "A weather balloon photographed Pip on the roof at 2:13, tangled in elastic. Pip is clear."
    ],
    truths: [
      "Which household noise would you miss if it vanished?",
      "What would your fridge say about you in a job reference?",
      "What tiny sound makes you disproportionately furious?",
      "Which food do you secretly think has a voice? Give us a line."
    ],
    dares: [
      "Audition for the vacant job of fridge hum. Give us two settings.",
      "Play the butter hearing its very first thought.",
      "Sell us a tiny jar of silence. Explain the rattling.",
      "Leave the missing hum a voicemail. Try to sound casual."
    ],
    twists: [
      "Halfway through, realize the fridge can hear you.",
      "Deliver the last word as a tiny opera.",
      "Act as if you are slowly freezing solid.",
      "Address the butter as \u201CYour Honour.\u201D"
    ]
  },
  {
    title: "The Moon Is an Onion",
    intro: "At the first howl, a hand slipped through the opera backdrop and swapped the moon for an onion. Six wolves are weeping in harmony.",
    question: "Whose hand came through the sky?",
    suspects: [
      { name: "Fifi Felt", alibi: "Both my hands were inside the horse." },
      { name: "Mr. Brine", alibi: "I was playing a very difficult chord." },
      { name: "Dot Lux", alibi: "I was holding two spotlights in the balcony." },
      { name: "Aunt Plum", alibi: "I was being fitted for porcelain gloves." }
    ],
    evidence: [
      "At the first howl, the puppet camera shows both of Fifi Felt\u2019s hands working the horse. Fifi is clear.",
      "The pit film shows all ten of Mr. Brine\u2019s fingers on the keys through the howl. He is clear.",
      "A balcony photo catches Dot Lux gripping both lamps at the howl. Dot is clear.",
      "The dresser confirms both of Aunt Plum\u2019s hands were in plaster until the second howl. She is clear."
    ],
    truths: [
      "What ridiculous thing could make you cry on cue?",
      "Which vegetable would you cast as a romantic lead? Why?",
      "What ordinary object looks magnificent in the right light?",
      "Which song would you teach a wolf on its first day?"
    ],
    dares: [
      "Give the moon a terrible performance review.",
      "Teach a wolf to cry more quietly without hurting its feelings.",
      "Announce an eclipse sponsored by soup.",
      "Accept an award for your work as the back half of a horse."
    ],
    twists: [
      "Give your eyebrows the leading role.",
      "Let one very small howl escape.",
      "Pause for applause that never comes.",
      "Make the last line a secret for the back row."
    ]
  },
  {
    title: "The Tide Wants a Kiss",
    intro: "At noon someone wore the mayor\u2019s face to city hall and married the entire town to the sea. The tide is here for its honeymoon.",
    question: "Who wore the mayor\u2019s face?",
    suspects: [
      { name: "Nico Knot", alibi: "I was posing for a stamp at the post office." },
      { name: "Pearl", alibi: "I was in the aquarium counting eels." },
      { name: "Pat Pending", alibi: "I was upside down at the dentist." },
      { name: "Count Slosh", alibi: "I was on the ferry christening a new gull." }
    ],
    evidence: [
      "The noon stamp portrait shows Nico Knot at the post office, wearing his own face. Nico is clear.",
      "The aquarium livestream shows Pearl in the eel tank at noon. Pearl is clear.",
      "A noon dental X-ray puts Pat Pending across town with a mouthful of coins. Pat is clear.",
      "The captain saw Count Slosh on the ferry at noon, ten miles offshore. The Count is clear."
    ],
    truths: [
      "What would you put on a wedding registry for the sea?",
      "What is your easiest facial expression to fake?",
      "Which tiny civic duty would you enjoy having absolute power over?",
      "What pet name would you give the ocean in private?"
    ],
    dares: [
      "Explain to a wave why the town needs some space.",
      "Demonstrate how to take off a borrowed face and fold it neatly.",
      "Give a wedding toast on behalf of the drains.",
      "Play a gull trying to keep a secret at a wedding."
    ],
    twists: [
      "Raise your chin as the water rises.",
      "Keep having to straighten your imaginary moustache.",
      "Let the word \u201Cmoist\u201D slip out at the worst possible moment.",
      "Treat the camera as the love of your life."
    ]
  },
  {
    title: "Eight Seconds Forever",
    intro: "At midnight someone leaned into the DJ booth and pressed REPEAT. We\u2019ve been living through the last eight seconds of prom for a week.",
    question: "Who trapped us in the last dance?",
    suspects: [
      { name: "Bea Minor", alibi: "I was in the photo booth proposing to myself." },
      { name: "Gus Glitter", alibi: "I was stuck inside the disco ball." },
      { name: "Dolly Delay", alibi: "I was outside reversing a very long limo." },
      { name: "The Twins", alibi: "We were sharing a jacket at the coat check." }
    ],
    evidence: [
      "A midnight photo strip catches Bea Minor in the photo booth saying yes to herself. Bea is clear.",
      "The ceiling camera shows Gus Glitter waving from inside the sealed disco ball at midnight. Gus is clear.",
      "The dashcam places Dolly Delay at the wheel three blocks away at midnight. Dolly is clear.",
      "The coat clerk zipped The Twins into one jacket at midnight and heard both complain. Both are clear."
    ],
    truths: [
      "What eight seconds of an ordinary day would you happily repeat?",
      "What is your signature move when you forget how to dance?",
      "Which word gets stranger the more you say it?",
      "What would you name a perfume that smells like a school dance?"
    ],
    dares: [
      "Get stuck in a loop while trying to say goodbye.",
      "Perform the last dance using only your face.",
      "Give a pep talk to a disco ball that wants to come down.",
      "Announce the end of time over a very bad school intercom."
    ],
    twists: [
      "Repeat one word three times, getting older each time.",
      "Start in slow motion and finish in a rush.",
      "Pretend you know exactly what everyone will say next.",
      "Wind yourself back to your opening pose."
    ]
  }
];

// vendor/gamebrain/sherlock-hums/engine.mjs
var programmes = new Map(Object.entries({ murder: murder_exports, show: takeover_exports, radio: radio_exports, shoulder: shoulder_exports, jam: jam_exports, film: cinema_exports }));
var Fault = class extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
};
var check = (ok, message = "That move is no longer available.", status = 400) => {
  if (!ok) throw new Fault(message, status);
};
var text = (s, n = 160) => String(s ?? "").replace(/[<>\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, n);
var key = (bytes = 18) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
var rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
var shuffled = (a) => {
  a = a.slice();
  for (let j = a.length - 1; j > 0; j--) {
    const k = rnd(j + 1);
    [a[k], a[j]] = [a[j], a[k]];
  }
  return a;
};
var pick2 = (a) => a[rnd(a.length)];
var alive = (p, now) => !p.gone && (p.bot || now - p.seen < 55e3);
var active = (r) => r.players.find((p) => p.id === r.order?.[r.turn]);
var hasVoted = (p) => Number.isInteger(p.vote);
var crew2 = (r) => r.players.filter((p) => !p.gone);
var human = (r) => crew2(r).filter((p) => !p.bot);
var caseOf = (r) => cases[r.index];
var washes2 = ["amber", "lilac", "mint", "coral"];
function returnProp(item) {
  item.wearer = null;
  item.x = null;
  item.y = null;
  item.rev++;
}
function moveProp(r, p, b) {
  check(r.props && objects.includes(b.item), "That prop is unavailable.");
  check(!r.take?.film || scripts[r.take.script].set !== "news", "This set has no props.");
  const item = r.props[b.item];
  check(item.rev === b.rev, "Someone moved it first.");
  const canDress = (id) => id === p.id || crew2(r).some((q) => q.id === id && q.bot);
  check(!item.wearer || canDress(item.wearer), "That belongs to another player.");
  if (b.action === "wear") {
    check(canDress(b.wearer), "Choose yourself or an AI.");
    item.wearer = b.wearer;
    item.rev++;
  } else if (b.action === "drop") {
    check([b.x, b.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1), "Keep it in the room.");
    item.x = b.x;
    item.y = b.y;
    item.wearer = null;
    item.rev++;
  } else {
    check(b.action === "return");
    returnProp(item);
  }
}
function log(r, who, line) {
  r.chat.push({ who, line });
  r.chat = r.chat.slice(-32);
}
function seat(r, raw, bot = false, now) {
  check(r.players.length < (r.ink ? 8 : 6), "Room full.");
  const name = text(raw, 24);
  check(name, "Choose a screen name.");
  check(!r.players.some((p2) => p2.name.toLowerCase() === name.toLowerCase()), "That name is taken. Try another.");
  const avatar = bot ? head(name, r.players) : [0, 1, 2, 3, 4, 5, 6, 7].find((n) => !r.players.some((p2) => p2.avatar === n));
  const p = { id: key(6), token: key(), name, avatar, bot, seen: now, score: 0 };
  r.players.push(p);
  if (r.take?.ants) enter(r, p, now);
  return p;
}
function add(r, name, now) {
  check(r.phase === "lobby" || r.take?.ants, "This round has started.");
  check(!r.lock, "The host closed invitations.");
  return seat(r, name, false, now);
}
function addBot(r, now, requested) {
  const list = available(r.players, r.ink);
  const selected = requested == null ? list[0] : list.find((q) => q.name === requested);
  check(selected, "Choose an available stand-in.");
  return seat(r, selected.name, true, now);
}
function create(code, name, demo, now, format = "mystery", ink = false) {
  const r = { code, ink, format: "mystery", phase: "lobby", players: [], chat: [], lock: false, demo, paused: false, director: true, lights: true, autoTwist: true, round: 0, turn: 0, index: 0, brain: {}, serial: 0 };
  if (ink) r.props = Object.fromEntries(objects.map((key2) => [key2, { wearer: null, x: null, y: null, rev: 0 }]));
  const p = seat(r, name, false, now);
  r.host = p.id;
  if (format === "ants") {
    r.format = format;
    if (demo) for (let i = 0; i < 3; i++) addBot(r, now);
    begin2(r, now);
    return { r, p };
  }
  if (programmes.has(format)) r.format = format;
  if (demo) {
    addBot(r, now);
    if (r.format === "show") addBot(r, now);
    begin8(r, now);
  }
  return { r, p };
}
function direct(r) {
  const options = [0, 1, 2, 3].filter((k) => k !== r.lastTwist);
  const quality = (k) => {
    const [credit, n] = r.brain[k] || [0, 0];
    return (1 + credit) / (2 + n) + 0.26 * Math.sqrt(Math.log(2 + r.serial) / (n + 1));
  };
  return rnd(5) === 0 ? pick2(options) : shuffled(options).sort((a, b) => quality(b) - quality(a))[0];
}
function choose(r, now) {
  r.phase = "choose";
  r.since = now;
  r.serial++;
  r.wash = pick2(washes2.filter((x) => x !== r.wash));
  r.kind = null;
  r.clapped = [];
  r.applause = [];
  r.response = "";
  r.twist = direct(r);
  r.extra = null;
  r.clue = r.proofs[r.turn % 3];
  r.current = key(5);
  for (const p of r.players) p.advice = "";
}
function begin8(r, now) {
  check(r.phase === "lobby");
  if (r.format === "murder") {
    const target = r.players.length === 1 || r.demo ? 4 : 3;
    while (crew2(r).length < target) addBot(r, now);
  }
  check(crew2(r).length >= 2 && crew2(r).length <= (r.ink ? 8 : 6), "Invite a friend or add a guest first.");
  check(crew2(r).every((p) => alive(p, now)), "Wait for people to reconnect or remove their seats.");
  if (programmes.has(r.format)) return programmes.get(r.format).begin(r, now);
  r.round++;
  r.solution = rnd(4);
  r.proofs = shuffled([0, 1, 2, 3].filter((i) => i !== r.solution));
  r.order = shuffled(crew2(r).map((p) => p.id));
  if (r.demo || human(r).length === 1) r.order.sort((a, b) => Number(a !== r.host) - Number(b !== r.host));
  r.turn = 0;
  r.evidence = [];
  r.used = { truth: [], dare: [] };
  r.prompts = { truth: shuffled([0, 1, 2, 3]), dare: shuffled([0, 1, 2, 3]) };
  for (const p of crew2(r)) {
    p.vote = null;
    p.score = 0;
  }
  log(r, "Bureau", "Case " + r.round + " \xB7 " + caseOf(r).title);
  choose(r, now);
}
function act(r, kind, now) {
  check(["truth", "dare"].includes(kind));
  r.kind = kind;
  r.phase = "act";
  r.since = now;
  const p = active(r);
  r.used ??= { truth: [], dare: [] };
  if (p.bot) {
    r.promptIndex = performance(p, r.used[kind]);
  } else r.promptIndex = r.prompts[kind][r.turn % 4];
  r.used[kind].push(r.promptIndex);
  r.applause = crew2(r).filter((q) => q.bot && q !== p && applause(q)).map((q) => q.id);
}
function conclude2(r, now) {
  r.phase = "reveal";
  r.since = now;
  r.paused = false;
  for (const p of crew2(r)) if (p.vote === r.solution) p.score += 3;
  log(r, "Bureau", "The culprit was " + caseOf(r).suspects[r.solution].name + ".");
}
function finish(r, now, pass) {
  const p = active(r);
  if (!pass) {
    p.score += 1 + r.clapped.length;
    log(r, "Bureau", p.name + " earned " + (1 + r.clapped.length) + " approval" + (r.clapped.length ? " with applause." : "."));
  } else log(r, "Bureau", p.name + " passed. The evidence still counts.");
  if (r.kind) {
    const b = r.brain[r.twist] ??= [0, 0];
    const audience = human(r).filter((q) => q !== p);
    const applause2 = audience.filter((q) => r.clapped.includes(q.id)).length;
    b[0] += pass ? 0 : 0.5 + 0.5 * applause2 / Math.max(1, audience.length);
    b[1]++;
    r.lastTwist = r.twist;
  }
  if (!r.evidence.includes(r.clue)) r.evidence.push(r.clue);
  do {
    r.turn++;
  } while (r.turn < r.order.length && active(r).gone);
  if (r.turn < r.order.length) {
    choose(r, now);
    return;
  }
  r.phase = "vote";
  r.current = key(5);
  r.evidence = [...r.proofs];
  r.since = now;
  for (const q of crew2(r)) {
    q.advice = "";
    if (q.bot) q.vote = ballot(q, r.evidence);
  }
  if (human(r).every(hasVoted)) conclude2(r, now);
}
function extra(r) {
  r.extra = pick2([0, 1, 2, 3].filter((k) => k !== r.twist));
  r.wash = pick2(washes2.filter((k) => k !== r.wash));
}
function releaseStandIn(r) {
  const id = r.take?.film && r.take.standIn;
  if (!id) return;
  for (const prop of Object.values(r.props || {})) if (prop.wearer === id) returnProp(prop);
  r.players = r.players.filter((q) => q.id !== id);
  delete r.take.standIn;
}
function reset(r) {
  delete r.colony;
  delete r.cues;
  delete r.response;
  releaseStandIn(r);
  r.players = crew2(r);
  r.hum = null;
  r.note = null;
  r.turn = 0;
  r.chat = [];
  r.phase = "lobby";
  r.paused = false;
  r.current = null;
  r.order = null;
  r.take = null;
  r.focus = null;
  r.chant = null;
  r.evidence = [];
  for (const p of r.players) {
    p.vote = null;
    p.score = 0;
    p.advice = "";
  }
  r.index = (r.index + 1) % cases.length;
}
function depart(r, p, now) {
  p.gone = true;
  p.token = null;
  for (const item of Object.values(r.props || {})) if (item.wearer === p.id) returnProp(item);
  if (r.phase === "lobby") r.players = crew2(r);
  if (r.host === p.id) {
    r.closed = true;
    return;
  }
  if (!r.host) {
    r.closed = true;
    return;
  }
  if (r.take?.ants) {
    r.players = crew2(r);
    r.colony.ants = r.colony.ants.filter((a) => a.id !== p.id);
    return;
  }
  const needsPartner = r.take?.music || (r.take?.shoulder || r.take?.jam) && !r.take.finished;
  if (crew2(r).length < 2 && (needsPartner || p.bot && !["lobby", "reveal"].includes(r.phase) && !r.take?.finished)) {
    reset(r);
    return;
  }
  if (r.take?.film || r.take?.murder) {
    reset(r);
    log(r, "Bureau", "Cast changed. Deal again.");
    return;
  }
  if (r.take) programmes.get(r.format).departed?.(r, now);
  if (["choose", "act"].includes(r.phase) && active(r) === p) finish(r, r.paused || now, true);
  if (r.phase === "vote" && human(r).every(hasVoted)) conclude2(r, now);
}
function tick8(r, now) {
  if (r.take?.ants && !r.closed) return tick2(r, now);
  if (r.take && !r.paused && !r.closed) return !!programmes.get(r.format).tick(r, now);
  if (r.paused || r.closed || !["choose", "act"].includes(r.phase)) return false;
  const p = active(r), age = now - r.since;
  let applause2 = false;
  if (r.phase === "act" && age >= 1700 && r.applause?.length) {
    for (const id of r.applause) if (crew2(r).some((q) => q.id === id)) r.clapped.push(id);
    r.applause = [];
    applause2 = true;
  }
  if (p.bot && r.phase === "choose" && age > 1600) act(r, selectKind(p), now);
  else if (p.bot && r.phase === "act" && age > 6500) finish(r, now, false);
  else if (!alive(p, now) && age > 55e3) finish(r, now, true);
  else if (r.phase === "act" && age > 15500 && r.autoTwist && r.extra == null) extra(r);
  else return applause2;
  return true;
}
function currentCues(r) {
  return r.cues && r.cues.turn === r.current && r.cues.phase === r.phase ? r.cues.lines : [];
}
function change(r, p, b, now) {
  const cmd = b.op;
  const host = () => check(p.id === r.host, "Only the host can do that.", 403);
  const step = () => check(!r.paused && b.turn === r.current, "That turn has ended or is paused.");
  if (r.take?.ants) {
    if (cmd === "bot") {
      host();
      addBot(r, now);
      return;
    }
    check(["ant", "remove", "leave", "say"].includes(cmd) || cmd === "settings" && b.setting === "lock");
  }
  if (cmd === "cue") {
    host();
    if (!r.current || r.current !== b.turn || r.phase !== b.phase || r.paused || r.take?.finished) return;
    if ((b.setting ?? -1) !== (r.setting ?? -1)) return;
    check(["murder", "mystery", "radio", "shoulder", "show"].includes(r.format));
    const lines = currentCues(r), line = text(b.line, 220);
    if (!line || lines.some((q) => q.speaker === b.speaker || q.line === line)) return;
    if (b.speaker !== "desk") {
      const bot = crew2(r).find((q) => q.bot && q.id === b.speaker);
      if (!bot) return;
      if (r.format === "show") perform(r, bot, line, now);
      else {
        check(r.format === "mystery" && r.phase === "act" && bot === active(r));
        r.response = line;
        log(r, bot.name, line);
      }
    }
    r.cues = { turn: r.current, phase: r.phase, lines: [...lines, { speaker: b.speaker, line }] };
    return;
  }
  if (cmd === "setRoom") {
    host();
    check(r.props && Number.isInteger(b.setting) && b.setting >= -1 && b.setting < rooms.length);
    if ((r.setting ?? -1) !== b.setting) {
      delete r.cues;
      delete r.response;
    }
    r.setting = b.setting;
    startTrail(r, now);
    return;
  }
  if (cmd === "ant") {
    step();
    check(r.colony && (r.take?.murder || r.take?.ants));
    if (r.take.ants) tick2(r, now);
    else exchange(r, now);
    try {
      carry(r, p, b);
    } catch (e) {
      throw new Fault(e.message);
    }
    return;
  }
  if (cmd === "perch") {
    const partner2 = r.take?.shoulder && r.take.partners.find((q) => q.id === p.id);
    check(partner2 && typeof b.left === "boolean");
    partner2.mirrorLeft = b.left;
    return;
  }
  if (cmd === "prop") return moveProp(r, p, b);
  if (cmd === "resetProps") {
    host();
    for (const item of Object.values(r.props || {})) returnProp(item);
    return;
  }
  if (cmd === "mask") {
    check(["none", "oracle", "star", "ghost"].includes(b.mask));
    p.mask = b.mask;
    return;
  }
  if (cmd === "note") {
    check([55, 57, 59, 62, 64].includes(b.pitch));
    check(!p.noteTime || now - p.noteTime > 180, "One note at a time.");
    p.noteTime = now;
    r.note = { pitch: b.pitch, by: p.id, at: now };
    return;
  }
  if (cmd === "invoke") {
    check(["recognition", "wonder", "revolt", "grief", "suspicion"].includes(b.kind));
    check(!r.hum || now - r.hum.at >= 4500, "Let the chorus breathe.");
    r.hum = { kind: b.kind, at: now, by: p.id };
    return;
  }
  if (cmd === "switchGame") {
    host();
    check(b.format === "mystery" || programmes.has(b.format));
    reset(r);
    r.format = b.format;
    if (b.add) addBot(r, now, b.add);
    if (b.start === true) {
      if (crew2(r).length === 1) addBot(r, now);
      begin8(r, now);
    }
    return;
  }
  if (r.take && (["submit", "cut", "pass"].includes(cmd) || r.take.film && cmd === "hair")) {
    step();
    if (cmd === "cut") host();
    try {
      programmes.get(r.format).command(r, p, b, now);
    } catch (e) {
      throw new Fault(e.message);
    }
    if (r.take?.film && cmd === "cut" && b.action === "select") {
      const size = scripts[r.take.script].roles.length;
      if (size === 2) releaseStandIn(r);
      if (crew2(r).length < size) r.take.standIn = addBot(r, now).id;
      r.take.offset %= crew2(r).length;
    }
    return;
  }
  if (cmd === "leave") {
    depart(r, p, now);
    return;
  }
  if (cmd === "say") {
    const msg = text(b.line, 240);
    check(msg, "Write a message first.");
    log(r, p.name, msg);
    return;
  }
  if (cmd === "ballot") {
    step();
    check(r.phase === "vote" && !hasVoted(p) && Number.isInteger(b.choice) && b.choice >= 0 && b.choice < 4);
    p.vote = b.choice;
    if (human(r).every(hasVoted)) conclude2(r, now);
    return;
  }
  if (["pick", "done", "pass", "clap", "twist"].includes(cmd)) {
    step();
    const actor = active(r);
    check(["act", "choose"].includes(r.phase));
    if (cmd === "clap") {
      check(actor !== p && r.phase === "act" && !r.clapped.includes(p.id));
      r.clapped.push(p.id);
      return;
    }
    if (cmd === "twist") {
      check(actor !== p && r.phase === "act" && r.extra == null && r.autoTwist);
      extra(r);
      return;
    }
    check(actor === p, "It\u2019s someone else\u2019s turn.");
    if (cmd === "pass") {
      finish(r, now, true);
      return;
    }
    if (cmd === "pick") {
      check(r.phase === "choose");
      act(r, b.kind, now);
      return;
    }
    check(r.phase === "act");
    if (text(b.line)) log(r, p.name, text(b.line, 240));
    finish(r, now, false);
    return;
  }
  host();
  if (cmd === "settings") {
    check(["lock", "lights", "director", "autoTwist"].includes(b.setting));
    r[b.setting] = !!b.on;
    return;
  }
  if (cmd === "remove") {
    const q = crew2(r).find((t) => t.id === b.id);
    check(q && q !== p);
    depart(r, q, now);
    return;
  }
  if (cmd === "reset") {
    reset(r);
    return;
  }
  if (r.phase === "lobby") {
    if (cmd === "format") {
      check(b.format === "mystery" || programmes.has(b.format));
      r.format = b.format;
      return;
    }
    if (cmd === "select") {
      check(Number.isInteger(b.index) && cases[b.index]);
      r.index = b.index;
      return;
    }
    if (cmd === "start") {
      if (crew2(r).length === 1 && b.fill === true) addBot(r, now, b.persona);
      begin8(r, now);
      return;
    }
    if (cmd === "bot") {
      addBot(r, now, b.persona);
      return;
    }
  }
  if (cmd === "pause") {
    check(r.take || ["choose", "act", "vote"].includes(r.phase));
    if (r.colony) {
      if (r.paused) r.colony.time += now - r.paused;
      else exchange(r, now);
    }
    if (r.paused) {
      r.since += now - r.paused;
      r.paused = false;
    } else r.paused = now;
    return;
  }
  if (cmd === "skip") {
    step();
    check(["act", "choose"].includes(r.phase));
    finish(r, now, true);
    return;
  }
  if (cmd === "reveal") {
    step();
    check(r.phase === "vote");
    conclude2(r, now);
    return;
  }
  check(false);
}
function view8(r, p, now) {
  const c = caseOf(r), actor = active(r), live = ["choose", "act"].includes(r.phase), acting = r.phase === "act", end = r.phase === "reveal";
  const proof = (i) => ({ index: i, body: c.evidence[i] });
  const farm = r.take?.ants;
  return {
    cues: currentCues(r),
    format: r.format,
    setting: r.setting ?? -1,
    props: r.props && structuredClone(r.props),
    capacity: r.ink ? 8 : 6,
    show: farm ? view2(r, p, now) : r.take ? { ...programmes.get(r.format).view(r, p, now), featured: r.focus } : null,
    at: r.since || now,
    now,
    note: r.note && now - r.note.at < 1600 ? r.note : null,
    hum: r.hum && now - r.hum.at < 6e3 ? r.hum : null,
    chant: r.take ? r.chant : { choose: "suspicion", act: r.extra == null ? "wonder" : "revolt", vote: "grief", reveal: "recognition" }[r.phase],
    code: r.code,
    me: p.id,
    host: r.host,
    demo: r.demo,
    chat: r.chat,
    phase: r.phase,
    round: r.round,
    standins: r.host === p.id && crew2(r).length < (r.ink ? 8 : 6) ? available(crew2(r), r.ink) : [],
    players: crew2(r).map((q) => ({
      id: q.id,
      name: q.name,
      bot: q.bot,
      style: q.bot ? style(q) : null,
      online: alive(q, now),
      avatar: q.avatar,
      mask: q.mask || "none",
      score: q.score,
      voted: hasVoted(q),
      vote: end || q === p ? q.vote : null
    })),
    config: { director: r.director, lights: r.lights, lock: r.lock, autoTwist: r.autoTwist },
    case: farm ? null : { title: c.title, intro: c.intro, suspects: c.suspects, question: c.question, index: r.index },
    cases: farm ? [] : cases.map((q) => q.title),
    answer: end ? r.solution : null,
    advice: p.advice || "",
    turn: r.current,
    number: Math.min(r.turn + 1, r.order?.length || 0),
    total: r.order?.length,
    actor: live ? actor?.id : null,
    elapsed: live || r.take ? Math.max(0, Math.floor(((r.paused || now) - r.since) / 1e3)) : 0,
    paused: !!r.paused,
    wash: (acting || r.take) && r.lights ? r.wash : "amber",
    focus: r.director ? r.take ? r.focus : live ? actor.id : null : null,
    evidence: (r.evidence || []).map(proof),
    secret: acting && actor === p ? proof(r.clue) : null,
    act: acting ? {
      kind: r.kind,
      prompt: c[r.kind + "s"][r.promptIndex],
      twist: c.twists[r.twist],
      extra: r.extra == null ? "" : c.twists[r.extra],
      claps: r.clapped.length,
      clapped: r.clapped.includes(p.id),
      cheering: crew2(r).filter((q) => q.bot && r.clapped.includes(q.id)).map((q) => q.id),
      response: actor.bot ? r.response || "" : ""
    } : null
  };
}
export {
  Fault,
  add,
  change,
  check,
  create,
  key,
  text,
  tick8 as tick,
  view8 as view
};
