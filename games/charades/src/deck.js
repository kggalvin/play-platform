// Add any number of short, performable prompts, one per line.
export const prompts = `
Thread a needle on a moving train
Peel a very stubborn banana
Fold a fitted sheet
Catch a runaway hat
Bake a birthday cake
Get a ring off your finger
Build a snowman
Assemble a tent in a storm
Untangle a necklace
Carry a sleeping baby upstairs
Change a light bulb
Walk a dog that walks you
Hide a yawn in a meeting
Unwrap a noisy snack in a cinema
Serve soup on a rocking boat
Hail a taxi in the rain
Win a staring contest
Take a group photo
Brush a crocodile’s teeth
Swat a mosquito at bedtime
Teach a penguin to fly
Walk like a flamingo
Feed a giraffe from a car
Give a cat a bath
Train a squirrel to dance
Catch a frog in a kitchen
Ride a galloping horse
Escape a swarm of bees
Be a crab learning ballet
Trim a lion’s mane
Chase a ball as a puppy
Be a butterfly leaving a cocoon
Copy a parrot
Turn into a chicken
Be a shark circling a snack
Be an octopus playing drums
Conduct a tiny orchestra
Audition for a silent movie
Sing opera in the shower
Play a violin with a broken string
Teach a dance class
Tune a piano
Juggle hot potatoes
Escape a glass box
Paint a self-portrait
Perform a disappearing trick
Take a very long bow
DJ at a wedding
Play an invisible harp
Tell a ghost story by flashlight
Make a clay pot
Direct a movie stunt
Sketch a moving target
Carve a pumpkin
Get stuck in slow motion
Make a sandwich in space
Open a door on the ocean floor
Float away with a balloon
Turn into a washing machine
Catch a falling star
Trip over an invisible step
Shrink inside your clothes
Blow up a giant bubble
Fight a shadow that moves first
Bounce on the moon
Hold up a collapsing ceiling
Ride a very slow roller coaster
Deliver a message to a giant
Ride a bike underwater
Repair a robot’s elbow
Climb a tower of jelly
Wake up as a thunderstorm
`.trim().split('\n')

export function customDeck(text) {
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  if (lines.length > 80 || lines.some(s => s.length > 100)) throw Error('Use up to 80 prompts of 100 characters each.')
  return [...new Set(lines)]
}
