import type { BandLevel } from '../lib/types'

export type MuscleGroup = 'Chest' | 'Back' | 'Shoulders' | 'Biceps' | 'Triceps' | 'Legs' | 'Core'

export const MUSCLE_GROUPS: { id: MuscleGroup; title: string; subtitle: string }[] = [
  { id: 'Chest', title: 'Chest', subtitle: 'Pectorals · front shoulders · triceps' },
  { id: 'Back', title: 'Back', subtitle: 'Lats · rhomboids · rear shoulders' },
  { id: 'Shoulders', title: 'Shoulders', subtitle: 'Front, side and rear deltoids · rotator cuff' },
  { id: 'Biceps', title: 'Biceps', subtitle: 'Front of the upper arm · forearms' },
  { id: 'Triceps', title: 'Triceps', subtitle: 'Back of the upper arm' },
  { id: 'Legs', title: 'Lower body', subtitle: 'Quads · glutes · hamstrings · calves' },
  { id: 'Core', title: 'Core', subtitle: 'Abs · obliques · anti-rotation strength' },
]

export interface Exercise {
  id: number
  name: string
  group: MuscleGroup
  setup: string
  focus: string
  instructions: string
  tip: string
  /** Where the exercise is used in the program, as printed on the card. */
  usage: string
  /** Recommended band, as printed on the card. */
  bandLabel: string
  /** Default band level used to pre-fill the logger. */
  band: BandLevel
  needsAnchor: boolean
  isNew: boolean
}

export const EXERCISES: Exercise[] = [
  {
    id: 1,
    name: 'Standing Band Chest Press',
    group: 'Chest',
    setup: 'Band around upper back, under armpits; staggered stance',
    focus: 'Mid-chest, front shoulders, triceps',
    instructions:
      'Loop the band across your upper back and hold one end in each hand at chest height, palms down. Step one foot forward and brace your core. Press both hands straight forward until your arms are extended, squeeze your chest for a second, then return over 2–3 seconds.',
    tip: 'Keep your shoulders down, away from your ears, and your wrists straight.',
    usage: 'Workout A · 3 × 12–15',
    bandLabel: 'Medium',
    band: 2,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 2,
    name: 'Banded Chest Flyes',
    group: 'Chest',
    setup: 'Band around upper back, soft elbows',
    focus: 'Chest (bringing the arms across the body), front shoulders',
    instructions:
      'With the band behind your upper back, open your arms to the sides at shoulder height, elbows slightly bent and palms facing forward. Sweep your hands together in a wide hugging arc until they meet in front of your breastbone. Pause, then open back out with control.',
    tip: 'Keep the elbow angle fixed. If it changes, the fly turns into a press.',
    usage: 'Swap-in for #1',
    bandLabel: 'Light–Medium',
    band: 1,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 3,
    name: 'Banded Push-Ups',
    group: 'Chest',
    setup: 'Band across shoulder blades, ends pinned under palms',
    focus: 'Chest, triceps, core',
    instructions:
      'Drape the band across your shoulder blades, wrap each end once around your hands and pin it under your palms in a plank. Lower your chest toward the floor with elbows about 45° from your body, keeping one straight line from head to heels, then push back up against the band.',
    tip: 'Too hard? Do them from your knees or with your hands on a bench, then progress.',
    usage: 'Workout B · 3 × 8–15',
    bandLabel: 'Medium',
    band: 2,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 4,
    name: 'Seated Band Row',
    group: 'Back',
    setup: 'Seated on the floor, band around the soles of your feet',
    focus: 'Mid-back, lats, rear shoulders',
    instructions:
      'Sit tall with legs extended and loop the middle of the band around the soles of your feet. Hold the ends with palms facing each other. Pull your elbows straight back past your ribs, squeeze your shoulder blades together, then extend forward slowly.',
    tip: 'Sit on a folded towel if your lower back rounds. Don’t lean back to finish the rep.',
    usage: 'Workout A · 3 × 12–15',
    bandLabel: 'Medium',
    band: 2,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 5,
    name: 'Banded Rear Delt Pull-Aparts',
    group: 'Back',
    setup: 'Standing, band held at shoulder width',
    focus: 'Rear shoulders, rhomboids, posture',
    instructions:
      'Hold the band straight out in front of your chest at shoulder height, palms down, hands shoulder-width apart. Keeping your arms straight and shoulders down, pull the band apart until your arms form a wide T and the band touches your chest. Return with control.',
    tip: 'Move your hands closer together on the band to make it harder.',
    usage: 'Warm-up · 1 × 15 | swap-in for #9',
    bandLabel: 'Light',
    band: 0,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 6,
    name: 'Bent-Over Single-Arm Band Row',
    group: 'Back',
    setup: 'Band under front foot, staggered stance, hips hinged',
    focus: 'Lats, mid-back (one side at a time)',
    instructions:
      'Step on the band with your left foot forward, hinge at the hips with a flat back and rest your left forearm on your left thigh. Hold the band in your right hand and drive your elbow up toward the ceiling, close to your side. Lower slowly, then switch stance and arm.',
    tip: 'Keep hips and shoulders square. Don’t twist your torso to lift the band.',
    usage: 'Workout B · 3 × 10–12 / side',
    bandLabel: 'Medium',
    band: 2,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 7,
    name: 'Standing Shoulder Press',
    group: 'Shoulders',
    setup: 'Standing on the band, hands at shoulder height',
    focus: 'Front and side shoulders, triceps',
    instructions:
      'Stand on the middle of the band, feet hip-width apart, and hold the ends at shoulder height with palms facing forward. Brace your core and press your hands overhead until your arms are straight, then lower back to shoulder height with control.',
    tip: 'Squeeze your glutes and keep your ribs down so your lower back doesn’t arch.',
    usage: 'Workout A · 3 × 10–12',
    bandLabel: 'Light–Medium',
    band: 1,
    needsAnchor: false,
    isNew: true,
  },
  {
    id: 8,
    name: 'Lateral Raise',
    group: 'Shoulders',
    setup: 'Standing on the band, arms at your sides',
    focus: 'Side shoulders',
    instructions:
      'Stand on the band and hold the ends at your sides, palms facing in. With a slight bend in the elbows, raise your arms out to the sides until your hands reach shoulder height. Pause, then lower slowly.',
    tip: 'Use a light band. Lead with your elbows and don’t shrug.',
    usage: 'Workout B · 3 × 12–15 (superset with #9)',
    bandLabel: 'Light',
    band: 0,
    needsAnchor: false,
    isNew: true,
  },
  {
    id: 9,
    name: 'Face Pull',
    group: 'Shoulders',
    setup: 'Band anchored at head height in a door',
    focus: 'Rear shoulders, upper back, rotator cuff',
    instructions:
      'Anchor the band at about head height and hold one end in each hand, palms down. Step back until the band is taut. Pull toward your face, splitting your hands so they finish beside your ears with elbows high and wide. Return slowly.',
    tip: 'No anchor? Do an extra set of Pull-Aparts (#5) instead.',
    usage: 'Workout B · 3 × 15 (superset with #8)',
    bandLabel: 'Light',
    band: 0,
    needsAnchor: true,
    isNew: true,
  },
  {
    id: 10,
    name: 'Standing Biceps Curl',
    group: 'Biceps',
    setup: 'Standing on the middle of the band',
    focus: 'Biceps',
    instructions:
      'Stand with feet hip-width apart on the middle of the band, holding the ends with palms facing forward. Pin your elbows to your ribs. Curl your hands toward your shoulders without swinging your torso, squeeze at the top, and lower over 3 seconds.',
    tip: 'Stand with your feet wider on the band for more tension.',
    usage: 'Workout A · 2–3 × 12–15 (superset with #13)',
    bandLabel: 'Light–Medium',
    band: 1,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 11,
    name: 'Hammer Curls',
    group: 'Biceps',
    setup: 'Standing on the band, neutral grip',
    focus: 'Brachialis and forearms (the muscles beside and under the biceps)',
    instructions:
      'Stand on the band and grip the ends with your palms facing your thighs, thumbs forward. Keeping your upper arms still at your sides, curl your thumbs toward your shoulders. Lower smoothly, keeping tension on the band.',
    tip: 'Keep your wrists straight. Don’t let them bend back at the top.',
    usage: 'Workout B · 2–3 × 12–15 (superset with #14)',
    bandLabel: 'Light–Medium',
    band: 1,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 12,
    name: 'Concentration Curls',
    group: 'Biceps',
    setup: 'Seated, band anchored under one foot',
    focus: 'Biceps (strict isolation)',
    instructions:
      'Sit on the edge of a chair with knees wide. Put the band under your right foot and hold it in your right hand, bracing the back of your upper arm against your inner right thigh. Curl toward your shoulder without moving your elbow, lower slowly, then switch sides.',
    tip: 'Choke up on the band if there is too little tension at the bottom.',
    usage: 'Swap-in for #10',
    bandLabel: 'Light',
    band: 0,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 13,
    name: 'Overhead Triceps Extension',
    group: 'Triceps',
    setup: 'Band under back foot, hands behind head',
    focus: 'Triceps (long head)',
    instructions:
      'Stand in a staggered stance with the band under your back foot. Hold the other end with both hands behind your head, elbows pointing up. Straighten your arms overhead while keeping your upper arms vertical, then lower slowly behind your head.',
    tip: 'Keep your ribs down and your elbows narrow. Don’t let them flare out.',
    usage: 'Workout A · 2–3 × 12–15 (superset with #10)',
    bandLabel: 'Light',
    band: 0,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 14,
    name: 'Bent-Over Triceps Kickbacks',
    group: 'Triceps',
    setup: 'Standing on the band, torso hinged forward',
    focus: 'Triceps',
    instructions:
      'Stand on the middle of the band and hinge forward with a flat back. Lift your elbows so your upper arms are tight along your torso, forearms hanging down. Keeping your elbows fixed, press your hands back until your arms are straight, then bend slowly back to 90°.',
    tip: 'Only the forearm moves. If your shoulder swings, use a lighter band.',
    usage: 'Workout B · 2–3 × 12–15 (superset with #11)',
    bandLabel: 'Light',
    band: 0,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 15,
    name: 'Cross-Body Triceps Pressdown',
    group: 'Triceps',
    setup: 'One hand pins the band at the opposite collarbone',
    focus: 'Triceps (lateral head)',
    instructions:
      'Pin one end of the band against your left collarbone with your left hand. Grip lower down with your right hand, elbow tucked to your side. Push your right hand straight down until your arm is straight, then return slowly. Finish all reps, then switch sides.',
    tip: 'Grip further down the band for less resistance, higher up for more.',
    usage: 'Swap-in for #13',
    bandLabel: 'Light',
    band: 0,
    needsAnchor: false,
    isNew: false,
  },
  {
    id: 16,
    name: 'Band Squat',
    group: 'Legs',
    setup: 'Standing on the band, hands at shoulders',
    focus: 'Quads, glutes',
    instructions:
      'Stand on the band with feet shoulder-width apart and hold the ends at the front of your shoulders. Sit your hips back and down until your thighs are about parallel to the floor, chest up and knees in line with your toes. Drive through your whole foot to stand.',
    tip: 'Place your feet wider on the band, or double it, for more tension.',
    usage: 'Workout A · 3 × 12–15',
    bandLabel: 'Heavy',
    band: 4,
    needsAnchor: false,
    isNew: true,
  },
  {
    id: 17,
    name: 'Split Squat',
    group: 'Legs',
    setup: 'Band under front foot, long staggered stance',
    focus: 'Quads, glutes (one leg at a time)',
    instructions:
      'Take a long stance with the band under your front foot and the ends held at your shoulders. Lower straight down until your back knee nearly touches the floor and your front shin is roughly vertical. Push through your front heel to rise. Finish all reps, then switch legs.',
    tip: 'Hold a wall or a chair with one hand if balance is limiting you.',
    usage: 'Workout B · 3 × 10–12 / leg',
    bandLabel: 'Medium–Heavy',
    band: 3,
    needsAnchor: false,
    isNew: true,
  },
  {
    id: 18,
    name: 'Romanian Deadlift',
    group: 'Legs',
    setup: 'Standing on the band, hands in front of thighs',
    focus: 'Hamstrings, glutes, lower back',
    instructions:
      'Stand on the band with feet hip-width apart, holding the ends in front of your thighs. With soft knees, push your hips back and lower your hands toward mid-shin while keeping your back flat. Squeeze your glutes to stand tall.',
    tip: 'The movement comes from the hips. Stop when your hamstrings are fully stretched or your back starts to round.',
    usage: 'Workout A · 3 × 12–15',
    bandLabel: 'Heavy',
    band: 4,
    needsAnchor: false,
    isNew: true,
  },
  {
    id: 19,
    name: 'Banded Glute Bridge',
    group: 'Legs',
    setup: 'On your back, band across hips, ends pinned by your hands',
    focus: 'Glutes, hamstrings',
    instructions:
      'Lie on your back with knees bent and feet flat. Lay the band across your hip bones and press the ends into the floor with your hands. Drive through your heels to lift your hips until shoulders, hips and knees form a straight line. Hold 1–2 seconds, then lower slowly.',
    tip: 'Add a mini loop above your knees and push them apart for extra glute work.',
    usage: 'Workout B · 3 × 15–20',
    bandLabel: 'Medium–Heavy',
    band: 3,
    needsAnchor: false,
    isNew: true,
  },
  {
    id: 20,
    name: 'Lateral Band Walk',
    group: 'Legs',
    setup: 'Mini loop (or a long band tied short) around the shins',
    focus: 'Side glutes (glute medius), hip stability',
    instructions:
      'Place the loop just above your ankles and stand with feet hip-width apart in a quarter squat. Step sideways with one foot, then follow with the other without letting the band go slack. Take 10–12 steps one way, then come back.',
    tip: 'Keep your toes pointing forward and your upper body still.',
    usage: 'Warm-up · 10 steps each way',
    bandLabel: 'Light–Medium',
    band: 1,
    needsAnchor: false,
    isNew: true,
  },
  {
    id: 21,
    name: 'Standing Calf Raise',
    group: 'Legs',
    setup: 'Balls of the feet on the band, hands at shoulders',
    focus: 'Calves',
    instructions:
      'Stand with the band under the balls of your feet and hold the ends at your shoulders. Rise onto your toes as high as you can, pause for one second, then lower your heels slowly.',
    tip: 'Stand with your toes on a step and heels hanging for a bigger range of motion.',
    usage: 'Workout B · 2 × 15–20',
    bandLabel: 'Heavy',
    band: 4,
    needsAnchor: false,
    isNew: true,
  },
  {
    id: 22,
    name: 'Pallof Press',
    group: 'Core',
    setup: 'Band anchored at chest height, to your side',
    focus: 'Deep core, obliques (resisting rotation)',
    instructions:
      'Stand side-on to the anchor, feet shoulder-width apart, holding the band at your breastbone with both hands. Step away until the band is taut. Press your hands straight out and hold for 2 seconds without letting your torso turn toward the anchor. Bring them back in; switch sides.',
    tip: 'No door anchor? Loop the band around a sturdy post or a heavy table leg.',
    usage: 'Workout A · 3 × 10 / side',
    bandLabel: 'Medium',
    band: 2,
    needsAnchor: true,
    isNew: true,
  },
  {
    id: 23,
    name: 'Reverse Wood Chop',
    group: 'Core',
    setup: 'Band under one foot, wide stance',
    focus: 'Obliques, abs, shoulders',
    instructions:
      'Stand with feet wide and the band under your left foot. Hold the other end with both hands outside your left knee in a half squat. In one smooth motion, stand and rotate, pulling the band diagonally up across your body to above your right shoulder. Return under control; switch sides.',
    tip: 'Pivot on your back foot and turn through hips and upper back, not just the lower back.',
    usage: 'Workout B · 3 × 10 / side',
    bandLabel: 'Light–Medium',
    band: 1,
    needsAnchor: false,
    isNew: true,
  },
  {
    id: 24,
    name: 'Banded Dead Bug',
    group: 'Core',
    setup: 'On your back, band anchored low behind your head',
    focus: 'Deep abs, core stability',
    instructions:
      'Anchor the band low behind your head and lie on your back holding one end in each hand, arms straight above your shoulders. Lift your knees to 90°. Press your lower back into the floor and slowly extend one leg until it hovers above the floor. Return and alternate.',
    tip: 'If your lower back lifts off the floor, shorten the range. No anchor? Do it without the band.',
    usage: 'Workout A · 2 × 8 / side',
    bandLabel: 'Light',
    band: 0,
    needsAnchor: true,
    isNew: true,
  },
]

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]))

export function getExercise(id: number): Exercise {
  const ex = BY_ID.get(id)
  if (!ex) throw new Error(`Unknown exercise #${id}`)
  return ex
}

const FLAT_PAIR_CORE_IDS = new Set([1, 2, 4, 6, 8, 9, 10, 11, 12, 13, 14, 15])

export function exerciseImages(id: number): string[] {
  const num = String(id).padStart(2, '0')
  if (FLAT_PAIR_CORE_IDS.has(id)) {
    return [
      `${import.meta.env.BASE_URL}exercises/${num}-start.webp`,
      `${import.meta.env.BASE_URL}exercises/${num}-peak.webp`,
    ]
  }
  return [`${import.meta.env.BASE_URL}exercises/${num}.webp`]
}

export function exerciseImage(id: number): string {
  return exerciseImages(id)[0]
}
