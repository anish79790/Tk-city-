import { formatStoryText, NAMES } from '../config/names';
import type { CutsceneId } from './cutsceneTypes';

export type LoreNotePaperStyle = 'handwritten' | 'printed' | 'drawing' | 'cassette';

export interface LoreNoteDef {
  id: string;
  index: number; // 1..6 (House 1) or 1..5 (House 2/3/4/5)
  houseId: 'house1' | 'house2_garden' | 'house3_store' | 'house4_mansion' | 'house5_smart' | 'house6_school' | 'hidden';
  roomLabel: string;
  title: string;
  dateLabel: string;
  paperStyle: LoreNotePaperStyle;
  /** World coordinates inside House 1 interior (flush on furniture/floor surfaces) */
  position: { x: number; y: number; z: number };
  rotationY: number;
  /** Real written lore paragraphs (supports {player}, {survivor}, {mascot}, {town} tokens) */
  bodyParagraphs: string[];
  /** Optional footer / P.S. note */
  footnote?: string;
}

export interface StoryChapterDef {
  id: string;
  number: number;
  title: string;
  cardEyebrow: string;
  summary: string;
  objectiveHint: string;
  cutsceneId?: CutsceneId;
  isStub?: boolean;
}

export interface CreatureJournalEntry {
  id: string;
  archetypeId?: string;
  name: string;
  subtitle: string;
  habitat: string;
  /** Exactly 3 concise lore lines for the Creature Journal page */
  loreLines: [string, string, string];
  behaviorNotes: string;
  /** Clear weakness hint for surviving this archetype */
  weaknessHint: string;
  survivalTip: string;
}

/**
 * 6 Collectible Lore Notes hidden inside House 1 (Nobita's House).
 * Every coordinate sits cleanly on a real table/desk/shelf surface inside NobitaInteriorScene.
 */
export const HOUSE1_LORE_NOTES: readonly LoreNoteDef[] = [
  {
    id: 'note_h1_diary',
    index: 1,
    houseId: 'house1',
    roomLabel: "2F Child's Room (Desk)",
    title: "Child's Diary Page",
    dateLabel: 'August 29 — Sunny (Hottest Day)',
    paperStyle: 'handwritten',
    // Flush on top of Nobita's study desk surface (2F Y_2F = 3.35, desk top ~ 3.35 + 0.74 = 4.09)
    position: { x: 2.38, y: 4.10, z: 2.74 },
    rotationY: 0.24,
    bodyParagraphs: [
      'The hill was humming again after dinner. Dad said it was just the transformer by the tracks, but the sparrows stopped singing at six.',
      'My {mascot} helper doll stayed awake in the closet after I switched it off. Its painted smile looks wider when the hall light goes out.',
      '{survivor} told me not to answer if something calls from downstairs in Mom’s voice. I pulled the blanket over my ears and counted to a hundred.',
    ],
    footnote: 'Page torn neatly from a blue summer-homework notebook.',
  },
  {
    id: 'note_h1_school_notice',
    index: 2,
    houseId: 'house1',
    roomLabel: '1F Front Parlor (Coffee Table)',
    title: '{town} Elementary Notice',
    dateLabel: 'Municipal Circular #14-B',
    paperStyle: 'printed',
    // Flush on Parlor coffee table top (1F Y_1F = 0.25, coffee table top ~ 0.25 + 0.44 = 0.69)
    position: { x: 2.18, y: 0.70, z: 1.88 },
    rotationY: -0.32,
    bodyParagraphs: [
      'TO ALL PARENTS AND GUARDIANS OF {town} WARD:',
      'Due to an unresolved relay surge originating near the Urayama hilltop facility, all classes and club activities are suspended until further notice.',
      'Residents are strongly advised to close shutters before the 18:00 chime and refrain from approaching malfunctioning municipal helper units.',
    ],
    footnote: 'Stamped in faded red ink: "DO NOT POST OUTSIDE — KEEP INDOORS"',
  },
  {
    id: 'note_h1_grocery',
    index: 3,
    houseId: 'house1',
    roomLabel: '1F Kitchen & Dining (Dining Table)',
    title: "Mother's Grocery List",
    dateLabel: 'Pinned near the kettle',
    paperStyle: 'handwritten',
    // Flush on Kitchen dining table top (1F Y_1F = 0.25, dining table top ~ 0.25 + 0.74 = 0.99)
    position: { x: 4.65, y: 1.00, z: 9.28 },
    rotationY: 0.45,
    bodyParagraphs: [
      '— 1 carton milk, white miso, daikon radish, two sweet red-bean buns',
      '— AA batteries (check Goda Store before five)',
      '— Lock the garden latch twice.',
      '— Do not look at the living room mirror when the clock strikes six.',
      '— If it stands up on the tatami, do not run. Hold your breath. Smile back so it thinks you are asleep.',
    ],
    footnote: 'The handwriting grows shaky and pressed deep into the paper after the third line.',
  },
  {
    id: 'note_h1_drawing',
    index: 4,
    houseId: 'house1',
    roomLabel: '1F Tatami Living Room (Chabudai)',
    title: 'Drawing of {mascot}',
    dateLabel: 'Crayon on heavy sketch paper',
    paperStyle: 'drawing',
    // Flush on Tatami Living low chabudai table (1F Y_1F = 0.25, chabudai top ~ 0.25 + 0.34 = 0.59)
    position: { x: 2.72, y: 0.60, z: 5.58 },
    rotationY: -0.18,
    bodyParagraphs: [
      'A cheerful blue-teal drawing of {mascot} waving beside a sunny house and a small red bell.',
      'Across the bottom half of its face, someone has furiously scratched out the wide painted smile in black and crimson crayon until the paper nearly tore through.',
    ],
    footnote: 'Scrawled on the back in tiny pencil letters: "IT NEVER STOPS SMILING."',
  },
  {
    id: 'note_h1_timetable',
    index: 5,
    houseId: 'house1',
    roomLabel: '1F Central Hallway (Phone Stand)',
    title: '{town} Line Timetable',
    dateLabel: 'Pocket Rail Card — Outbound',
    paperStyle: 'printed',
    // Flush on Hallway phone stand shelf (1F Y_1F = 0.25, stand top ~ 0.25 + 0.78 = 1.03)
    position: { x: 5.26, y: 1.04, z: 2.96 },
    rotationY: 0.14,
    bodyParagraphs: [
      'TSUKIMIDAI STATION · LOCAL VALLEY LINE',
      '07:15  —  CANCELLED',
      '12:40  —  CANCELLED',
      '18:12  —  FINAL INBOUND ONLY  [circled three times in blue pen]',
      'Outbound departure requires full six-relay signal lock from the Urayama summit console.',
    ],
    footnote: 'Someone wrote "{player} — 6:12 PM!" in the top margin.',
  },
  {
    id: 'note_h1_cassette',
    index: 6,
    houseId: 'house1',
    roomLabel: '2F Landing (Bookshelf Edge)',
    title: 'Cassette Label — "SIDE A"',
    dateLabel: '90-Minute Chrome Tape (No Shell)',
    paperStyle: 'cassette',
    // Flush on 2F hallway/landing floor cabinet or step shelf (Y_2F = 3.35)
    position: { x: 5.38, y: 3.365, z: 5.72 },
    rotationY: -0.52,
    bodyParagraphs: [
      'SIDE A: "{survivor}\'s Summer Mix + Hill Test #3"',
      'DO NOT PLAY NEAR THE SHRINE RELAY.',
      'Handwritten inside the folded J-card: "I only turned the dial up because I wished August wouldn’t end. I didn’t know {mascot}\'s helpers would hear it too."',
    ],
    footnote: 'The magnetic tape ribbon has been wound back carefully with a pencil.',
  },
];

/**
 * 5 Collectible Lore Notes hidden inside House 2 (The Garden House).
 * Every coordinate sits cleanly on a furniture surface inside GardenHouseInteriorScene.
 */
export const HOUSE2_LORE_NOTES: readonly LoreNoteDef[] = [
  {
    id: 'note_h2_diary',
    index: 1,
    houseId: 'house2_garden',
    roomLabel: "2F Girl's Bedroom (Vanity)",
    title: 'Ribbon-Tied Diary Page',
    dateLabel: 'August 30 — Golden Evening',
    paperStyle: 'handwritten',
    position: { x: 7.56, y: 4.12, z: 2.52 },
    rotationY: -1.42,
    bodyParagraphs: [
      'Father locked the upstairs study before we left for the station. He told me never to write the wall safe combination down, so I hid it in a riddle only I remember.',
      'my birthday: 0 - 7 - 1',
      'I watered the marigolds one last time before dusk. Even after the sun sank behind Urayama, every flower in the yard kept turning its petals back toward the parlor window.',
    ],
    footnote: 'A pressed yellow petal is tucked inside the fold.',
  },
  {
    id: 'note_h2_recital',
    index: 2,
    houseId: 'house2_garden',
    roomLabel: '1F Living / Music Room (Piano Stand)',
    title: 'Spring Piano Recital Program',
    dateLabel: '{town} Community Hall',
    paperStyle: 'printed',
    position: { x: 9.85, y: 1.04, z: 3.25 },
    rotationY: -0.22,
    bodyParagraphs: [
      '{town} YOUTH PIANO RECITAL — EVENING PROGRAM',
      'Piece IV: Nocturne in G — "The Quiet Garden" (Performed on Upright Piano & Violin).',
      'Written across the margin in hurried pencil: "SILENT KEYS — do not touch the ivory keys! Whatever sleeps beside the piano pedals wakes at the faintest chord."',
    ],
    footnote: 'Smudged with chalk dust near the bottom crease.',
  },
  {
    id: 'note_h2_class_photo',
    index: 3,
    houseId: 'house2_garden',
    roomLabel: '1F Japanese Tatami Room (Kotatsu)',
    title: 'Scratched Class Group Photo',
    dateLabel: '{town} Elementary — Class 5-B',
    paperStyle: 'drawing',
    position: { x: 1.9, y: 0.62, z: 2.85 },
    rotationY: 0.34,
    bodyParagraphs: [
      'A glossy schoolyard group photograph of smiling fifth-graders standing beneath the cherry blossoms.',
      'Every student wears a tiny enamel {mascot} helper pin on their collar — except on this print, every single {mascot} badge has been gouged away with a sharp compass point.',
    ],
    footnote: 'On the reverse: "We should have left the badges at school."',
  },
  {
    id: 'note_h2_mother_note',
    index: 4,
    houseId: 'house2_garden',
    roomLabel: '1F Kitchen (Dining Table)',
    title: "Mother's Kitchen Memo",
    dateLabel: 'Left beside the tea-tin',
    paperStyle: 'handwritten',
    position: { x: 8.45, y: 1.01, z: 6.85 },
    rotationY: -0.4,
    bodyParagraphs: [
      'Please keep the garden key tucked inside the tin on the counter until morning.',
      'Do not go into the music room after sunset. The smiling helper that hums at night sits right beneath the piano bench, matching its hum to the refrigerator.',
      'If the breaker trips, the whole house goes dead silent — except for its humming. Hold the washroom breaker lever firmly for three seconds to bring the lights back.',
    ],
    footnote: 'The ink is ringed by a faded teacup stain.',
  },
  {
    id: 'note_h2_locked_warning',
    index: 5,
    houseId: 'house2_garden',
    roomLabel: "2F Parents' Bedroom (Dresser)",
    title: 'Locked-Door Warning Note',
    dateLabel: 'Pinned above the latch',
    paperStyle: 'printed',
    position: { x: 10.18, y: 4.21, z: 6.15 },
    rotationY: -1.42,
    bodyParagraphs: [
      'KEEP BOTH THE STUDY DOOR AND REAR GARDEN DOOR BOLTED.',
      'I hid the brass Study Key inside the top lid of the upright piano where nobody looks — lift the wooden lid carefully without brushing the keys below.',
      'If it corners you downstairs, unlock the annex back door with the garden key or slip out the engawa glass door into the side path.',
    ],
    footnote: 'Double-underlined in red ink.',
  },
];

/**
 * 5 Collectible Lore Notes hidden inside House 3 (The Corner Store).
 * Every coordinate sits cleanly on a furniture surface inside CornerStoreInteriorScene.
 */
export const HOUSE3_LORE_NOTES: readonly LoreNoteDef[] = [
  {
    id: 'note_h3_ledger',
    index: 1,
    houseId: 'house3_store',
    roomLabel: '1F Shop Floor (Counter)',
    title: 'Handwritten Sales Ledger',
    dateLabel: 'August 31 — Final Inventory',
    paperStyle: 'handwritten',
    position: { x: 4.72, y: 1.16, z: 1.88 },
    rotationY: 0.16,
    bodyParagraphs: [
      'Aug 28: 4 crates mandarin oranges, 12 ramune, 6 red-bean buns — register balanced.',
      'Aug 30: Nobody came in after noon, yet every price tag on aisle two had a little smiling face drawn on it when I swept up.',
      'Aug 31: Locked the steel rolling shutter at 17:00 and slipped the Store Key inside the cash drawer. If the bell rings again, do not come out from behind the counter.',
    ],
    footnote: 'The final column totals are overwritten ten times with the word "OPEN".',
  },
  {
    id: 'note_h3_talent_flyer',
    index: 2,
    houseId: 'house3_store',
    roomLabel: '1F Kitchen & Dining (Dining Table)',
    title: 'Neighborhood Talent Show Flyer',
    dateLabel: '{town} Shopping Street',
    paperStyle: 'printed',
    position: { x: 8.45, y: 1.0, z: 8.2 },
    rotationY: -0.28,
    bodyParagraphs: [
      'ANNUAL {town} SUMMER RECITAL & KARAOKE NIGHT!',
      'HEADLINER: ONE-MAN CONCERT — ALL RESIDENTS REQUIRED TO ATTEND & APPLAUD!',
      'Penciled underneath in frantic handwriting: "It won’t stop singing if the room goes silent. Turn on the battery radio or the living room TV so it sings at the speaker instead of hunting you."',
    ],
    footnote: 'Printed on bright yellow handbill stock, corners softened by tape.',
  },
  {
    id: 'note_h3_mic_drawing',
    index: 3,
    houseId: 'house3_store',
    roomLabel: "2F Gian's Room (Desk)",
    title: 'Drawing of a Microphone',
    dateLabel: 'Marker on school sketchbook',
    paperStyle: 'drawing',
    position: { x: 4.35, y: 4.11, z: 9.78 },
    rotationY: 0.12,
    bodyParagraphs: [
      'A bold red-and-yellow marker sketch of an oversized stage microphone radiating jagged sound waves across a tiny room.',
      'Every window in the drawing is cracked, and a tall round-headed singer stands beside the karaoke amplifier with a wide painted smile.',
    ],
    footnote: 'Written along the bottom margin: "DON’T LET HIM GET CLOSE. MY EARS RING AND I CAN’T RUN."',
  },
  {
    id: 'note_h3_shopping_list',
    index: 4,
    houseId: 'house3_store',
    roomLabel: '1F East Stock Bay (Shelf Crate)',
    title: 'Backroom Restock & Shopping List',
    dateLabel: 'Taped near the high shelves',
    paperStyle: 'handwritten',
    position: { x: 10.74, y: 0.86, z: 0.52 },
    rotationY: 0.44,
    bodyParagraphs: [
      '— Stack two delivery crates under the high stock shelf to reach the spare relay coil.',
      '— Keep the freezer chest propped gently; letting the heavy lid drop wakes the whole block.',
      '— Spare Room Key tucked under the family altar in the tatami room. Attic pull-down hatch squeaks loud enough to hear from the street.',
    ],
    footnote: 'Smudged with frost and cardboard dust.',
  },
  {
    id: 'note_h3_walls_warning',
    index: 5,
    houseId: 'house3_store',
    roomLabel: '1F Family Tatami Living (Kotatsu)',
    title: 'Note About the Singing in the Walls',
    dateLabel: 'Torn calendar backing',
    paperStyle: 'handwritten',
    position: { x: 4.1, y: 0.62, z: 5.1 },
    rotationY: -0.35,
    bodyParagraphs: [
      'STOP SINGING IN THE WALLS.',
      'Even when it curls up asleep by the karaoke machine, I can hear it humming through the timber beams upstairs and inside the attic rafters.',
      'Whatever you hid beneath the loose attic floorboards under the cardboard box—take it and run before the shutter jams.',
    ],
    footnote: 'The letters grow jagged and deep enough to tear the paper.',
  },
];

/**
 * 5 Collectible Lore Notes hidden inside House 4 (The Hilltop Mansion).
 * Coordinates rest flush on real furniture surfaces in MansionInteriorScene (note_h4_insurance lives inside exterior Mailbox).
 */
export const HOUSE4_LORE_NOTES: readonly LoreNoteDef[] = [
  {
    id: 'note_h4_ledger',
    index: 1,
    houseId: 'house4_mansion',
    roomLabel: '1F Study & Storage (Mahogany Desk)',
    title: 'Collection Ledger',
    dateLabel: 'Leather-Bound Display Catalog',
    paperStyle: 'printed',
    position: { x: 17.15, y: 1.03, z: 6.15 },
    rotationY: 0.28,
    bodyParagraphs: [
      'PRIVATE CURATION LEDGER — LOT #014 TO #088 (DO NOT TOUCH)',
      'Upstairs Display Case Tumbler Order (Read clockwise in the Heir\'s Room): Crown — Star — Key — Mirror.',
      'A neat red-ink note clips the margin: "The fourth shelf piece arrived wrapped in velvet. Even when the house lights go out, it keeps checking its reflection in the glass."',
    ],
    footnote: 'Stamped in gold foil: "EXHIBITION CONDITION ONLY"',
  },
  {
    id: 'note_h4_insurance',
    index: 2,
    houseId: 'house4_mansion',
    roomLabel: 'Front Gate Mailbox',
    title: 'Insurance & Security Letter',
    dateLabel: 'Sealed Municipal Notice',
    paperStyle: 'printed',
    position: { x: 1.45, y: 1.05, z: 1.15 },
    rotationY: 0.12,
    bodyParagraphs: [
      'TSUKIMIDAI ASSURANCE & VAULT SERVICES — POLICY #8804-H4',
      'Dear Homeowner: Per estate request, the two-key basement vault requires BOTH Master Vault Keys (Dining China Cabinet & Heir\'s Trophy) turned simultaneously.',
      'Side Gate Master Key enclosed. Please keep the perimeter intercom manned after dusk; our laser and CCTV array automatically summons the gallery guardian for 20 seconds upon any breach.',
    ],
    footnote: 'Envelope already slit open — left waiting inside the brass mailbox.',
  },
  {
    id: 'note_h4_birthday_card',
    index: 3,
    houseId: 'house4_mansion',
    roomLabel: "2F Suneo's Bedroom (Model Shelf)",
    title: 'Birthday Card Crayon Drawing',
    dateLabel: 'Folded Card · Crayon & Glitter',
    paperStyle: 'drawing',
    position: { x: 1.85, y: 4.28, z: 0.72 },
    rotationY: 0.18,
    bodyParagraphs: [
      'A folded birthday card drawn in cheerful green and gold crayon: {mascot} stands in a glass exhibition case beside three cakes and an RC airplane.',
      'Across the open inside flap, heavy black marker repeats in tidy rows: "NEVER OPEN THE CASE. STAY BRAND NEW."',
    ],
    footnote: 'Signed carefully in tiny blue ink at the bottom corner.',
  },
  {
    id: 'note_h4_security_log',
    index: 4,
    houseId: 'house4_mansion',
    roomLabel: '1F Secret Security Room (Monitor Desk)',
    title: 'Security Patrol Log',
    dateLabel: 'Night-Shift Monitoring Sheet',
    paperStyle: 'handwritten',
    position: { x: 17.95, y: 1.04, z: 8.1 },
    rotationY: -0.32,
    bodyParagraphs: [
      '00:14 — Garage junction fuse tripped; exterior cameras blind for 30 s.',
      '02:40 — Trophy Gallery shutters tested (20 s lockdown cycle verified).',
      '04:05 — Warning: When all eight cameras go silent, the hum in the stairwell walls matches the statue case upstairs. Turn your flashlight off down the corridors — it spots beams twice as far.',
    ],
    footnote: 'Keycard swipe overrides cameras (60 s) or lasers (45 s) with a 25 s panel cooldown.',
  },
  {
    id: 'note_h4_invitation',
    index: 5,
    houseId: 'house4_mansion',
    roomLabel: '1F Dining Area (Banquet Table)',
    title: 'Torn Talent Show Invitation',
    dateLabel: 'Golden Foil Embossed Card',
    paperStyle: 'handwritten',
    position: { x: 11.6, y: 1.05, z: 7.8 },
    rotationY: -0.45,
    bodyParagraphs: [
      'YOU ARE CORDIALLY INVITED TO THE {town} AUTUMN STAGE SHOWCASE — HOSTED AT {town} MIDDLE HALL.',
      'Right half of the card is torn cleanly down the crest. Handwritten across the back: "Wait inside the kitchen dumbwaiter if you must send heavy hardware upstairs quietly—though the cables groan loudly."',
    ],
    footnote: 'Ripped right down the gold seal; smelling faintly of wax polish.',
  },
];

/**
 * Hidden Journal Page unlocked after Midpoint Cutscene C5 (Stage 3/6 at Hub).
 */
export const HIDDEN_WISH_NOTE: LoreNoteDef = {
  id: 'note_hidden_the_wish',
  index: 99,
  houseId: 'hidden',
  roomLabel: 'Urayama Hill Shrine (Cassette Recording)',
  title: 'The Wish',
  dateLabel: 'Hidden Recording — Three Weeks Ago',
  paperStyle: 'cassette',
  position: { x: 0, y: 0, z: 0 },
  rotationY: 0,
  bodyParagraphs: [
    'Transcribed from the hidden cassette inside the Signal Repair Machine — {survivor}\'s voice, younger and trembling:',
    '"If you\'re hearing this, I got it wrong. The night the machine overloaded, I wished the town would never change."',
    '"It heard me. That\'s why they smile. They\'re keeping everything exactly as it was."',
    '"The return machine will end it... and with the town, whatever remembers me."',
  ],
  footnote: 'Flag recorded: midpoint_seen. {survivor} stood silently behind you when the tape stopped.',
};

/**
 * 5 Collectible Lore Notes hidden inside House 5 (The Smart House).
 * Coordinates rest flush on real furniture surfaces in SmartHouseInteriorScene.
 */
export const HOUSE5_LORE_NOTES: readonly LoreNoteDef[] = [
  {
    id: 'note_h5_timetable',
    index: 1,
    houseId: 'house5_smart',
    roomLabel: "2F Dekisugi's Room (Spotless Desk)",
    title: 'Spotless Daily Timetable',
    dateLabel: 'Laminated Schedule · Zero Deviations',
    paperStyle: 'printed',
    position: { x: 11.45, y: 4.10, z: 0.72 },
    rotationY: -0.18,
    bodyParagraphs: [
      '06:00 Wake · 06:30 Drills · 08:00 {town} Elementary · 16:00 Home Lab · 18:00 Library · 20:00 Lights Out.',
      'Every single minute is ruled in razor-straight blue ink with a tiny green checkmark beside every completed hour.',
      'Across the bottom margin, the same sentence is copied neatly twelve times: "Repeat the route. Eliminate every error. Never leave a door unlatched."',
    ],
    footnote: 'The Desk Drawer Key rests right beside the gold medals on the east shelf.',
  },
  {
    id: 'note_h5_exam_science',
    index: 2,
    houseId: 'house5_smart',
    roomLabel: "2F Dekisugi's Room (Medal Shelf)",
    title: 'Perfect Exam Paper — Science 100',
    dateLabel: 'Term 2 Final · Score: 100 / 100',
    paperStyle: 'printed',
    position: { x: 12.15, y: 4.42, z: 2.35 },
    rotationY: -1.45,
    bodyParagraphs: [
      'SUBJECT: NATURAL SCIENCE — SCORE: 100 (FIRST IN GRADE)',
      'Not a single erasure mark appears anywhere on the page. Every formula is lettered with drafting-compass precision.',
      'Written at the bottom in small, trembling graphite: "{mascot} said I can be even better. If I stay still until the chime, my posture won\'t slip by a single millimeter."',
    ],
    footnote: 'Study Safe reminder: sum the three graded exam papers (Study Math + Bedroom Science + Library History).',
  },
  {
    id: 'note_h5_parents_letter',
    index: 3,
    houseId: 'house5_smart',
    roomLabel: "2F Parents' Room (Bedside Table)",
    title: "Parents' Unsent Letter",
    dateLabel: 'Folded Stationery · August 31',
    paperStyle: 'handwritten',
    position: { x: 11.75, y: 3.96, z: 8.85 },
    rotationY: 0.34,
    bodyParagraphs: [
      'Dear Sister — We are taking the early express back tomorrow morning, but I cannot stop thinking about the new unit the ward delivered.',
      'At first we were grateful for the helper who corrects his posture and keeps the smart locks armed at night. Yesterday I heard a metronome ticking in the study at 3:00 AM, and every door in the hallway clicked shut behind it.',
      'If the motion sensors keep flooding the corridor with white light, switch them off from the hall tablet or unscrew the ceiling sensor housing.',
    ],
    footnote: 'Never sealed or stamped.',
  },
  {
    id: 'note_h5_pin_sticky',
    index: 4,
    houseId: 'house5_smart',
    roomLabel: "2F Dekisugi's Room (Locked Desk Drawer)",
    title: 'Smart-Panel PIN Sticky Note',
    dateLabel: 'Yellow Adhesive Square',
    paperStyle: 'handwritten',
    position: { x: 10.65, y: 4.02, z: 0.92 },
    rotationY: 0.22,
    bodyParagraphs: [
      'SMART HOME WALL PANEL (1F CENTRAL HALL) — MASTER PIN: 4827',
      '1) Unlocks the Smart Kitchen Cabinet.',
      '2) Controls Room Lights, Motion Sensors, Smart Door Locks, Blinds, and Room Speaker Decoys.',
      '3) Turn off the Entrance Smart Speaker chime before opening the garden side door!',
    ],
    footnote: 'Tucked flat inside the locked desk drawer.',
  },
  {
    id: 'note_h5_clock_log',
    index: 5,
    houseId: 'house5_smart',
    roomLabel: '1F Study (Executive Desk)',
    title: 'Grandfather Clock & Routine Log',
    dateLabel: 'Calibrated Patrol Sheet · 4:00 Cycle',
    paperStyle: 'printed',
    position: { x: 11.55, y: 1.00, z: 1.15 },
    rotationY: -0.35,
    bodyParagraphs: [
      'AUTOMATIC FOUR-MINUTE HOUSE INSPECTION LOOP (CHIMES ON ROOM CHANGE):',
      '0:00 Study -> 0:45 Central Hall & Kitchen -> 1:30 Living & Clock -> 2:15 2F Library & Balcony -> 3:00 Dekisugi Room -> 3:35 Basement Fuse Check -> 4:00 Study.',
      'WARNING: Breaking its routine with speaker music or a locked smart door stalls it for 6 seconds and pushes it into active Searching. It logs the last 3 hiding spots you used and marks empty ones with a green check tag.',
    ],
    footnote: 'A faint pencil arrow points up toward the largest gold trophy on the shelf.',
  },
];

/**
 * 6 Collectible Lore Notes hidden inside House 6 (The Hillside School).
 * Coordinates rest cleanly on real desk/floor surfaces across 1F, 2F, 3F, and the Clock Tower.
 */
export const HOUSE6_LORE_NOTES: readonly LoreNoteDef[] = [
  {
    id: 'note_h6_wish_day_diary',
    index: 1,
    houseId: 'house6_school',
    roomLabel: '1F Class 1-A (Teacher Desk)',
    title: 'Class Diary — "Wish Day"',
    dateLabel: 'August 31 · Homeroom Ledger',
    paperStyle: 'handwritten',
    position: { x: 2.45, y: 1.04, z: 14.1 },
    rotationY: 0.24,
    bodyParagraphs: [
      'Duty Monitor Entry: Today was "Wish Day" before the autumn term began. Every class wrote one wish on a blue paper strip and hung it under the clock tower eaves.',
      'Seat #14 was empty all afternoon, yet someone still placed a folded strip inside shoe locker #14 before the six o\'clock chime.',
      'Right after the bell rang twice by itself, the sparrows froze mid-air and all the classroom clocks stopped at 6:12.',
    ],
    footnote: 'Margins decorated with tiny blue bells drawn in ballpoint ink.',
  },
  {
    id: 'note_h6_talent_bulletin',
    index: 2,
    houseId: 'house6_school',
    roomLabel: '3F Music / Art Room (Grand Piano Bench)',
    title: 'Talent Show Evening Bulletin',
    dateLabel: 'Night of the Overload · Gym Stage',
    paperStyle: 'printed',
    position: { x: 49.4, y: 7.74, z: 5.35 },
    rotationY: -0.18,
    bodyParagraphs: [
      '{town} HILLSIDE SCHOOL — AUTUMN EVENING TALENT SHOW (GYMNASIUM STAGE)',
      '18:00 — Opening Chime & School Song (Choir + Upright Keyboard: C - E - G - A)',
      '18:12 — Municipal Mascot Helper Demonstration (All families invited to remain seated!)',
      'Penciled frantically across the back: "The PA speakers would not turn off even after we pulled the plug. Only the basement generator feeds them now."',
    ],
    footnote: 'Corners scorched brown as if pressed against a hot stage lamp.',
  },
  {
    id: 'note_h6_class_photo',
    index: 3,
    houseId: 'house6_school',
    roomLabel: '2F Library (Reading Table)',
    title: 'Torn Class Photo',
    dateLabel: 'Class 5-B · Spring Term',
    paperStyle: 'printed',
    position: { x: 48.5, y: 4.54, z: 14.2 },
    rotationY: 0.36,
    bodyParagraphs: [
      'A schoolyard portrait torn jaggedly down the right edge. Thirty students stand in neat rows beneath the clock tower.',
      'In the second row, {survivor}\'s face is circled twice in thick red ink—and unlike every other child in the print, {survivor} is looking up toward Urayama Hill instead of smiling at the camera.',
      'Library shelf reminder penciled on the back: "Moon Atlas -> Bell Ledger -> Wish Fables."',
    ],
    footnote: 'A faint thumbprint of blue chalk dusts the corner.',
  },
  {
    id: 'note_h6_mascot_memo',
    index: 4,
    houseId: 'house6_school',
    roomLabel: '1F Staff Room (PA Desk)',
    title: "Teacher's Memo — Mascot Assembly",
    dateLabel: 'Internal Staff Circular #09',
    paperStyle: 'handwritten',
    position: { x: 51.2, y: 1.04, z: 13.8 },
    rotationY: -0.28,
    bodyParagraphs: [
      'URGENT — TO ALL FACULTY:',
      'Whenever the automated 120-second bell rings—or someone pulls the clock tower bell rope—both roaming mascot helpers drop everything and march straight to the Gymnasium stage for twenty seconds of silent assembly.',
      'Do NOT be inside the gym during assembly. Use those twenty seconds to cross the corridors, or broadcast a song or recorded name call over the Staff Room PA once the basement generator is fueled and fused.',
    ],
    footnote: 'Three red dates are circled on the staff wall calendar right beside this desk.',
  },
  {
    id: 'note_h6_town_drawing',
    index: 5,
    houseId: 'house6_school',
    roomLabel: '3F Music / Art Room (Easel Area)',
    title: "Child's Drawing — Whole Town Smiling",
    dateLabel: 'Wax Crayon on Poster Sheet',
    paperStyle: 'drawing',
    position: { x: 54.8, y: 7.27, z: 4.6 },
    rotationY: 0.14,
    bodyParagraphs: [
      'A wide crayon mural of {town} seen from the hillside school roof: every roof, every window, every tree, and every tiny figure on the street has been given the exact same curved black smile.',
      'Above Urayama Hill, a glowing blue sphere hangs over the summit tree while a single tiny figure in red refuses to smile.',
    ],
    footnote: 'Written along the bottom border in neat block letters: "EVERYBODY STAYED."',
  },
  {
    id: 'note_h6_principal_seal',
    index: 6,
    houseId: 'house6_school',
    roomLabel: 'Clock Tower Gear Room',
    title: "Principal's Seal Order",
    dateLabel: 'Stamped Final Directive',
    paperStyle: 'printed',
    position: { x: 28.5, y: 14.27, z: 13.5 },
    rotationY: -0.42,
    bodyParagraphs: [
      'BY ORDER OF THE PRINCIPAL — SEAL OF THE HILLSIDE SCHOOL:',
      'The Principal\'s Office on 1F is permanently bolted behind the eight-ring mascot seal. Do not attempt to force the lock from the hallway.',
      'Only when all eight school relay parts have been returned to the Urayama summit console will every ring ignite—and whatever waits at the summit tree will finally answer.',
    ],
    footnote: 'The wax seal at the bottom carries eight small concentric notches.',
  },
];

export const ALL_LORE_NOTES: readonly LoreNoteDef[] = [
  ...HOUSE1_LORE_NOTES,
  ...HOUSE2_LORE_NOTES,
  ...HOUSE3_LORE_NOTES,
  ...HOUSE4_LORE_NOTES,
  ...HOUSE5_LORE_NOTES,
  ...HOUSE6_LORE_NOTES,
  HIDDEN_WISH_NOTE,
];

export const STORY_CHAPTERS: readonly StoryChapterDef[] = [
  {
    id: 'ch1_last_train',
    number: 1,
    title: 'Chapter 1: The Last Train',
    cardEyebrow: 'Chapter 1',
    summary:
      '{player} steps off the final 6:12 PM local train into an unnaturally empty {town}. {survivor}\'s letter warns to reach Urayama Shrine before dark.',
    objectiveHint: 'Climb the hill trail to Urayama Shrine.',
    cutsceneId: 'C1',
  },
  {
    id: 'ch2_quiet_town',
    number: 2,
    title: 'Chapter 2: The Quiet Town',
    cardEyebrow: 'Chapter 2',
    summary:
      '{survivor} explains how {mascot}\'s overloaded wonder machine left smiling helper mascots sleeping inside the houses by day and roaming the streets at night.',
    objectiveHint: 'Head down to House 1 before dusk falls.',
    cutsceneId: 'C2',
  },
  {
    id: 'ch3_house1',
    number: 3,
    title: 'Chapter 3: The First Door',
    cardEyebrow: 'Chapter 3',
    summary:
      'Inside House 1, every clock still ticks and every toy still waits. Move quietly, find the repair parts, and do not wake what sleeps on the tatami.',
    objectiveHint: 'Find the repair parts in House 1 and deliver them to the shrine.',
    cutsceneId: 'C3',
  },
  {
    id: 'ch4_the_smile',
    number: 4,
    title: 'Chapter 4: The Smile',
    cardEyebrow: 'Chapter 4',
    summary:
      'Face to face with a sleeping helper mascot. Even in darkness, its painted grin catches the torch beam—and it listens for every creak and footstep.',
    objectiveHint: 'Survive the neighborhood houses and return all parts to Urayama Shrine before night.',
    cutsceneId: 'C4',
  },
  {
    id: 'ch5_midpoint',
    number: 5,
    title: 'Chapter 5: The Wish',
    cardEyebrow: 'Chapter 5',
    summary:
      'With half the relay cores restored, a hidden cassette starts by itself inside the machine—revealing the wish {survivor} made the night {town} froze.',
    objectiveHint: 'Decide what to do. Continue to the next house.',
    cutsceneId: 'C5',
  },
  {
    id: 'ch6_finale',
    number: 6,
    title: 'Chapter 6: Last Departure',
    cardEyebrow: 'Chapter 6',
    summary:
      'All six relay sets converge at Urayama Shrine as the final outbound train whistle echoes across {town}.',
    objectiveHint: 'Climb to the summit tree and face {mascot}.',
    cutsceneId: 'C6a',
    isStub: false,
  },
];

export const CREATURE_JOURNAL_ENTRIES: readonly CreatureJournalEntry[] = [
  {
    id: 'house_sleeper',
    archetypeId: 'generic',
    name: NAMES.furnitureMonsters.washing_machine,
    subtitle: `Behavior: Heavy Charge · Laundry & Washrooms`,
    habitat: `Disguised as an ordinary top-loading washing machine in the laundry area.`,
    loreLines: [
      'Indistinguishable from a quiet household washer while dormant—silent even if you brush right past it.',
      'Loud footsteps, jumps, or dropped items trigger a 0.5-second metallic rattle before muscular arms erupt from its steel sides.',
      'Its spinning drum yawns open with a roaring maw as it stomps and charges straight down hallways.',
    ],
    behaviorNotes:
      'Starts 100% dormant. Wakes on noise above threshold (running, jumping, slammed doors) or when only 1 collectible item remains. Heavy stomping straight-line charge; searches for 60 s after losing sight before returning to sleep.',
    weaknessHint:
      'Walk calmly or crouch past it. If it charges, break line of sight around corners and hide for 60 seconds until it returns to its normal appliance form.',
    survivalTip:
      'Never run or jump near the laundry room, and sidestep its heavy straight-line charge.',
  },
  {
    id: 'hostess',
    archetypeId: 'hostess',
    name: NAMES.furnitureMonsters.refrigerator,
    subtitle: `Behavior: Heavy Demon Charge · Kitchens & Hallways`,
    habitat: `Stands motionless as a tall cream refrigerator in the kitchen or hallway.`,
    loreLines: [
      'A towering double-door refrigerator that hums not a single note while waiting in the dark.',
      'At the first loud clatter, curved demon horns split its roof and its freezer door tears open into a glowing crimson snarl.',
      'Its massive arms and floor-shaking stomps gain terrifying speed when it charges down a straight passage.',
    ],
    behaviorNotes:
      'Towering heavy charger with booming footsteps and massive reach. Awakens after a 0.5 s metallic shudder on loud noise or on the Last Item Trigger. Searches rooms for 60 seconds before returning dormant.',
    weaknessHint:
      'Break line of sight through tight doorways and hide in a closet or under a bed—stay silent for 1 minute so it goes back to sleep.',
    survivalTip:
      'Listen for its booming heavy stomps and stay out of long open hallways.',
  },
  {
    id: 'crooner',
    archetypeId: 'crooner',
    name: NAMES.furnitureMonsters.vacuum_cleaner,
    subtitle: `Behavior: Fast Corridor Crawl · Cupboards & Corners`,
    habitat: `Tucked neatly beside cupboards or room corners like an ordinary canister vacuum.`,
    loreLines: [
      'A dusty red canister vacuum whose coiled hose hides four jointed arachnid legs.',
      'When startled by loud noise, its long corrugated neck snaps upright with a grinning goblin head.',
      'It crawls low and fast, whipping around narrow corridor corners sharper than any upright monster.',
    ],
    behaviorNotes:
      'Fast crawling quadruped with razor-sharp corner turning in tight corridors. Awakens after a 0.5 s rattle on loud noise or when 1 item remains, then searches for 60 seconds if you hide.',
    weaknessHint:
      'Close doors behind you to slow its frantic crawl and hide quickly out of sight rather than trying to out-turn it in tight halls.',
    survivalTip:
      'Listen for rapid spider-like skittering and vacuum whines around narrow corners.',
  },
  {
    id: 'collector',
    archetypeId: 'collector',
    name: NAMES.furnitureMonsters.old_tv,
    subtitle: `Behavior: Erratic Electrical Chase · Living Rooms`,
    habitat: `Sits dark and switched off in living rooms like a vintage wooden-cabinet CRT television.`,
    loreLines: [
      'An antique rabbit-ear box TV whose glass tube remains pitch-black until loud noise jolts it awake.',
      'With a burst of spectral smoke, a pale zombie face flickers across the CRT screen as flailing cable limbs burst from the casing.',
      'It lurches in erratic, unpredictable zig-zags accompanied by crackling high-voltage electrical buzzing.',
    ],
    behaviorNotes:
      'Unsteady erratic chase with bursts of speed and crackling CRT static buzz. Awakens on loud noise or Last Item Trigger and searches for 60 seconds after losing sight.',
    weaknessHint:
      'Keep furniture between you and its unpredictable lurches, and hide quietly until the electrical buzzing fades after 60 seconds.',
    survivalTip:
      'Track its crackling electrical buzz to judge distance while hiding.',
  },
  {
    id: 'perfectionist',
    archetypeId: 'perfectionist',
    name: NAMES.furnitureMonsters.haunted_umbrella,
    subtitle: `Behavior: Hopping Clog Chase & Tongue Reach · Doorways & Corners`,
    habitat: `Leans quietly shut in entryways and wall corners like an ordinary folded red umbrella.`,
    loreLines: [
      'A tightly furled vermilion oil-paper umbrella resting innocently beside the front doorway.',
      'When disturbed, its paper ribs flare wide to reveal a giant bloodshot eye and a single wooden geta clog.',
      'It bounds forward in long, echoing hops while its curling crimson tongue lashes out from farther than expected.',
    ],
    behaviorNotes:
      'Hops rapidly on one wooden clog with long leaps and extended tongue grab reach. Awakens after a 0.5 s rattle on loud noise or when only 1 item remains; searches for 60 s before folding back to sleep.',
    weaknessHint:
      'Do not let it close within tongue reach—time your turns between its loud geta-clog landings and slip into a hiding spot.',
    survivalTip:
      'Count the echoing wooden CLACK of its hops and keep extra clearance from its long tongue.',
  },
  {
    id: 'finale_pair',
    archetypeId: 'finale_boss',
    name: NAMES.creatures.house6Assembly,
    subtitle: `Awakened Household Swarm · Last Item Trigger`,
    habitat: `Hidden across every room until loud noise—or the final collectible item—wakes them all.`,
    loreLines: [
      'Every haunted house conceals all five disguised appliances—washer, fridge, vacuum, box TV, and folded umbrella.',
      'Move quietly and they stay harmless furniture; stumble loudly and the nearest one shudders for half a second before transforming.',
      'Worst of all, when only ONE collectible item remains in the house, every dormant monster awakens at once and hunts your position.',
    ],
    behaviorNotes:
      'Last Item Trigger: when totalForHouse - collected === 1, all dormant furniture monsters awaken simultaneously and enter chase mode. Hiding for 60 silent seconds puts them back to sleep.',
    weaknessHint:
      'Plan your escape route and nearby hiding spots BEFORE picking up the second-to-last item in any house.',
    survivalTip:
      'Once the final-item awakening hits, immediately break line of sight and hide until the 60-second search ends.',
  },
  {
    id: 'night_patrol',
    archetypeId: 'generic',
    name: NAMES.creatures.streetMascot,
    subtitle: 'Nocturnal Patroller · {town} Streets',
    habitat: 'Emerges across neighborhood streets and bridges after dusk turns to night.',
    loreLines: [
      'When the evening bell finishes tolling, awakened household horrors spill out onto the quiet residential lanes.',
      'They stalk between streetlamps and bridge approaches, listening intently for running footsteps.',
      'Only the torii boundary of Urayama Hill Shrine keeps them at bay.',
    ],
    behaviorNotes:
      'Follows street intersections and listens for sprinting footsteps. Drawn toward the northern hill approach when lights are on, but cannot cross Urayama Shrine\'s safe boundary.',
    weaknessHint:
      'Return to Urayama Hill Shrine before nightfall, or cut through dark side alleys with your torch switched off.',
    survivalTip:
      'Return to the Urayama Shrine hill before the second bell. If caught out at night, cut across alleys with your torch off.',
  },
  {
    id: 'summit_mascot',
    archetypeId: 'finale_boss',
    name: `${NAMES.mascot} (Summit Keeper)`,
    subtitle: 'Finale Boss · Urayama Summit Tree',
    habitat: 'Waits silently beneath the giant old summit tree above {town}.',
    loreLines: [
      'A towering 3.4-meter soft-smiling figure draped in paper streamers beside the glowing altar.',
      'It moves slowly yet pulses every six seconds to sense your footsteps, checking each summit boulder every twenty seconds.',
      'Ignite the six ring lanterns in the exact order shown on the tree streamers to push it back and open the altar slot.',
    ],
    behaviorNotes:
      'Slow relentless stalker (1.6 m/s; 1.2 m/s on Story Assist). Sense pulse every 6 s, checks summit hiding rocks every 20 s. Correct lanterns push it back 3 m and shrink its smile; wrong lanterns ring a loud bell (noise 15) summoning the other 4 creatures.',
    weaknessHint:
      'Read the 6 glowing symbols on the tree streamers (matching your house order) or play the cassette recorder for a whisper clue before igniting each lantern.',
    survivalTip:
      'Keep moving between the 3 hiding rocks around the 6 s pulse, ignite lanterns in exact order, and never strike a wrong pillar.',
  },
];

export function formatLoreNote(note: LoreNoteDef): LoreNoteDef {
  return {
    ...note,
    title: formatStoryText(note.title),
    dateLabel: formatStoryText(note.dateLabel),
    bodyParagraphs: note.bodyParagraphs.map((p) => formatStoryText(p)),
    footnote: note.footnote ? formatStoryText(note.footnote) : undefined,
  };
}
