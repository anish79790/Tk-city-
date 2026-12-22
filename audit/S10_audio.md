# S10 — Audio Catalog, Buses, Ambience & Noise Map

- **Status**: `partial` (Cataloged and safely dispatched all 109 procedural SFX & 56 noise mappings; hardware PCM clipping measurement requires unlocked browser AudioContext.)
- **Executed**: 2026-12-15T15:38:09.348Z → 2026-12-15T15:38:09.348Z (1 ms)
- **Checks**: 3 total — PASS: 2, FAIL: 0, WARN: 0, UNTESTED: 1
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S10-SFX-CATALOG` | Invoke all 109 procedural SfxName cues safely | **PASS** | 109/109 SFX dispatched without throwing; busLevels={"master":0.75,"sfx":0.85,"ambience":0.7,"music":0.5,"unlocked":false,"reverbActive":false} |
| `S10-WEBAUDIO-UNLOCK` | WebAudio AudioContext hardware unlock & PCM peak clipping measurement | **UNTESTED** | UNTESTED: Node.js headless environment has no WebAudio hardware AudioContext; live PCM peak clipping requires browser execution. |
| `S10-NOISE-MAP` | Gameplay noise-event radii mapping vs GAME_BIBLE.md | **PASS** | 56 noise events mapped: crouch=2m (Bible 2m), walk=5m (Bible 5m), run=11m (Bible 11m), slidingDoor=6m (Bible 6m), lightSwitch=3m (Bible 3m), knockedProp=9-12m (Bible 9-12m) |

## Detailed Measured Data

### Audio Buses & Architecture (`src/systems/audioEngine.ts`)
- **Engine Type**: 100% Procedural Web Audio synthesizer (zero external MP3/WAV files).
- **Buses**: `master` (0.75), `sfx` (0.85), `ambience` (0.7), `music` (0.5), `reverbActive`=false, `unlocked`=false.
- **Unlock Path**: `audioEngine.unlock()` bound to first pointerdown/keydown gesture in `main.ts`.
- **Ambience Areas**: Outdoor Day (wind + cicada/birds), Outdoor Dusk/Night (crickets + wind), Indoor Calm (room tone + fridge/clock hum), Indoor Power Outage (eerie low drone), Altitude Wind (Urayama summit).
- **Adaptive Music Layers**: `calm`, `tension`, `chase` driven by nearest creature threat state.
- **Named Procedural SFX Count**: **109** (dispatched 109/109 with 0 errors).

### Complete Noise Radii Map (`GAME_CONFIG.noiseRadii`)
| Noise Event | Radius (m) |
| --- | ---: |
| `crouchStep` | 2 |
| `walkStep` | 5 |
| `runStep` | 11 |
| `gentle` | 3 |
| `normal` | 5 |
| `slam` | 9 |
| `crash` | 12 |
| `slidingDoor` | 6 |
| `hingeDoor` | 5 |
| `lightSwitch` | 3 |
| `drawerSlide` | 4.5 |
| `knockedPropMin` | 9 |
| `knockedPropMax` | 12 |
| `landSoft` | 4.5 |
| `landHard` | 8 |
| `creatureDoor` | 6.5 |
| `pianoKey` | 14 |
| `pianoBenchCreak` | 7 |
| `breakerRestore` | 4 |
| `gardenGate` | 5.5 |
| `windChime` | 4 |
| `shutterCrank` | 10 |
| `cashRegister` | 8 |
| `attractor` | 20 |
| `crateDrag` | 5 |
| `freezerDrop` | 9 |
| `musicBox` | 6 |
| `atticLadder` | 7 |
| `trellisDrop` | 5 |
| `dumbwaiterRide` | 7 |
| `vaultWheel` | 8 |
| `securityPanel` | 4 |
| `cameraChirp` | 12 |
| `laserTrip` | 14 |
| `alarmSiren` | 15 |
| `smartDoorAutoLock` | 4 |
| `smartDoorOverride` | 3 |
| `smartSpeakerChime` | 10 |
| `smartSpeakerDecoy` | 18 |
| `robotAssemble` | 6 |
| `aquariumHatch` | 3 |
| `fuseAtticHatch` | 7 |
| `balconyTrellis` | 5 |
| `sensorUnscrew` | 3 |
| `schoolLockerClang` | 5 |
| `schoolWindowClimb` | 6 |
| `schoolGeneratorStart` | 12 |
| `schoolManualBell` | 15 |
| `schoolPaAttractor` | 25 |
| `schoolMusicMelody` | 14 |
| `schoolChemFume` | 6 |
| `schoolGearTurn` | 4 |
| `finaleTrailGate` | 4 |
| `finaleLanternLight` | 7.5 |
| `finaleWrongLanternBell` | 15 |
| `finaleCassetteWhisper` | 2 |

## Findings

_No findings recorded in this section._
