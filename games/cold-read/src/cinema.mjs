// vendor/gamebrain/playtest/green-wear-photos.js
function photo(id, label, file, size, crop, bounds, edge, mirror = 0) {
  const [x, y, width, height] = bounds;
  return {
    id,
    label,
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
var wig = (id, label, x, y, width, height) => ({
  id,
  label,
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

// vendor/gamebrain/sherlock-hums/cinema.mjs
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
  const section = ["diamond", "removal", "council", "salon", "window", "shop", "customs"].includes(set) ? "Comedy" : ["mirror", "news"].includes(set) ? "Studio" : "Drama";
  return { ...script, credit, source, section };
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
  const t = r.take, base = scripts[t.script], seats = cast(r);
  const script = base.set === "news" && t.edition ? edition(base, t.edition) : base;
  const players = seats.map((_, i) => seats[(t.offset + i) % seats.length].id);
  const inserts = players.slice(script.roles.length).map((_, j) => [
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
  return { ...script, players, lines, choices };
}
function command(r, p, b, now) {
  const t = r.take, { players, lines, choices } = scriptOf(r);
  function advance() {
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
      if (b.window !== "" && !players.includes(b.window)) throw Error("Choose a cast member.");
      t.window = b.window || null;
      return;
    } else if (b.action === "bulletin" && scripts[t.script].set === "news" && t.index < 0) {
      t.edition = checkEdition(b.edition, now);
    } else if (b.action === "rotate" && t.index < 0) t.offset = (t.offset + 1) % players.length;
    else if (b.action === "back" && t.index >= 0) {
      t.index--;
      t.finished = false;
    } else if (b.action === "reset") {
      t.index = -1;
      t.finished = false;
      delete t.pick;
    } else if (b.action === "next" && !t.finished) advance();
    else throw Error("Choose a scene.");
  } else if (b.op === "submit" && players[lines[t.index]?.[0]] === p.id) advance();
  else throw Error("The current actor or director can advance.");
  t.finished = t.index >= lines.length;
  mark(r, now);
}
function view(r) {
  const { title, set, note, credit, source, roles, players, lines, choices } = scriptOf(r), t = r.take;
  const [seat, direction, text, sound] = lines[t.index] || [];
  return {
    ...t,
    title,
    set,
    note,
    credit,
    source,
    choices,
    leads: roles.length,
    roles: players.map((id, i) => ({ id, name: roles[i] || (set === "news" ? "Reporter " : "Witness ") + (i - roles.length + 1) })),
    direction,
    text,
    sound,
    actor: players[seat],
    count: lines.length,
    answers: []
  };
}
export {
  begin,
  command,
  programmeOrder,
  scripts,
  tick,
  view
};
