# S8 — Automated Player Scenarios (18 Bot Runs)

- **Status**: `done` (Executed all 18 automated bot scenarios (18 PASS, 0 FAIL, 0 WARN).)
- **Executed**: 2026-12-15T15:38:08.292Z → 2026-12-15T15:38:09.344Z (1052 ms)
- **Checks**: 18 total — PASS: 18, FAIL: 0, WARN: 0, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S8-01` | New game to House 1 completion | **PASS** | attached=3/3, repairProgress=1, currentHouse=house2_garden |
| `S8-02` | Careless player (sprint and slam doors) | **PASS** | state=Investigating, alert01=1 |
| `S8-03` | Stealth player (crouch only at 4 m) | **PASS** | 10 crouch steps @ 4m -> state=Sleeping, alert01=0 |
| `S8-04` | Idle player (10 minutes AFK outside hub) | **PASS** | After 610s AFK: timeOfDay=night, state=Night |
| `S8-05` | Player stays out past dusk into night | **PASS** | post-dusk timeOfDay=night, nightCountdown=115s |
| `S8-06` | Getting caught loses carried parts & preserves delivered parts | **PASS** | after caught: carried=0, delivered=1 |
| `S8-07` | Hide, get found (breath unheld), hide again loop | **PASS** | firstCatches=1, survivedSecondHide=true |
| `S8-08` | Open/close spam (50 rapid toggles on House 1 doors/drawers) | **PASS** | target=drawer_sideboard_part, toggles=50, errors=0 |
| `S8-09` | Jump onto furniture colliders (House 5 stability test) | **PASS** | validColliders=112/112 |
| `S8-10` | Walk into corners without NaN/tunneling | **PASS** | clean=6/6 |
| `S8-11` | Pause & resume during cutscene | **PASS** | activeMid=true, afterPause=true |
| `S8-12` | Save mid-puzzle state and reload (House 5 Smart State) | **PASS** | deepEqual=true, keys=13 |
| `S8-13` | Test Mode unlock preserves active target house Parts counter | **PASS** | currentHouse=house1, housePartGoal=3 |
| `S8-14` | Complete all 6 houses in order -> unlocks finale | **PASS** | house1:3/3, house2_garden:4/4, house3_store:5/5, house4_mansion:7/7, house5_smart:7/7, house6_school:8/8 -> repair=6/6, finaleUnlocked=true |
| `S8-15` | Skip all 16 cutscenes cleanly | **PASS** | skipped=16/16 |
| `S8-16` | Full playback without skipping (C1 + C6a) | **PASS** | completedWithoutSkip=2/2 |
| `S8-17` | Repeated player deaths (10 consecutive catches) | **PASS** | 10 catches -> catches=10/10, carried=0, day=11, state=Hub |
| `S8-18` | Low quality tier interior & creature instantiation | **PASS** | lowTierNavPassed=true, rooms=10 |

## Detailed Measured Data

| ID | Scenario | Result | Expected | Actual | Evidence |
| --- | --- | --- | --- | --- | --- |
| `S8-01` | New game to House 1 completion | **PASS** | 3 parts attached, repairProgress=1, target advances to House 2 | attached=3, repairProgress=1, nextHouse=house2_garden | attached=3/3, repairProgress=1, currentHouse=house2_garden |
| `S8-02` | Careless player (sprint and slam doors) | **PASS** | Creature wakes / alert rises sharply | state=Investigating, alert01=1 | state=Investigating, alert01=1 |
| `S8-03` | Stealth player (crouch only at 4 m) | **PASS** | Creature remains Sleeping with alert01=0 | state=Sleeping, alert01=0 | 10 crouch steps @ 4m -> state=Sleeping, alert01=0 |
| `S8-04` | Idle player (10 minutes AFK outside hub) | **PASS** | Clock transitions Day -> Dusk -> Night cleanly without NaN or hang | timeOfDay=night, state=Night, timeRemaining=110s | After 610s AFK: timeOfDay=night, state=Night |
| `S8-05` | Player stays out past dusk into night | **PASS** | Transitions into Night phase with active countdown | timeOfDay=night, state=Night, nightCountdown=115s | post-dusk timeOfDay=night, nightCountdown=115s |
| `S8-06` | Getting caught loses carried parts & preserves delivered parts | **PASS** | carriedCount=0, deliveredForCurrentHouse preserved=1 | carried=0, delivered=1 | after caught: carried=0, delivered=1 |
| `S8-07` | Hide, get found (breath unheld), hide again loop | **PASS** | Caught on unheld check, survived on held-breath re-hide | firstCatches=1, survivedSecondHide=true | firstCatches=1, survivedSecondHide=true |
| `S8-08` | Open/close spam (50 rapid toggles on House 1 doors/drawers) | **PASS** | 0 exceptions or state corruption | 50 rapid toggles on drawer_sideboard_part succeeded | target=drawer_sideboard_part, toggles=50, errors=0 |
| `S8-09` | Jump onto furniture colliders (House 5 stability test) | **PASS** | 100% finite non-inverted colliders | 112/112 valid colliders | validColliders=112/112 |
| `S8-10` | Walk into corners without NaN/tunneling | **PASS** | All 6 resolutions finite with no NaN/tunneling | 6/6 clean corner resolutions | clean=6/6 |
| `S8-11` | Pause & resume during cutscene | **PASS** | Cutscene holds state across pause and exits cleanly on skip | activeMid=true, stillActiveAfterPause=true | activeMid=true, afterPause=true |
| `S8-12` | Save mid-puzzle state and reload (House 5 Smart State) | **PASS** | Deep-equal smartState across reload | Deep-equal smartState confirmed | deepEqual=true, keys=13 |
| `S8-13` | Test Mode unlock preserves active target house Parts counter | **PASS** | Target remains house1 with housePartGoal=3 while all doors unlock | currentHouse=house1, housePartGoal=3 | currentHouse=house1, housePartGoal=3 |
| `S8-14` | Complete all 6 houses in order -> unlocks finale | **PASS** | repairProgress=6/6 and isFinaleUnlocked()=true | repairProgress=6/6, finaleUnlocked=true | house1:3/3, house2_garden:4/4, house3_store:5/5, house4_mansion:7/7, house5_smart:7/7, house6_school:8/8 -> repair=6/6, finaleUnlocked=true |
| `S8-15` | Skip all 16 cutscenes cleanly | **PASS** | 16/16 exit active state immediately | 16/16 skipped cleanly | skipped=16/16 |
| `S8-16` | Full playback without skipping (C1 + C6a) | **PASS** | 2/2 complete naturally | 2/2 completed naturally | completedWithoutSkip=2/2 |
| `S8-17` | Repeated player deaths (10 consecutive catches) | **PASS** | No crash, 10/10 catches processed, carriedCount=0 | catches=10/10, carried=0, day=11, state=Hub | 10 catches -> catches=10/10, carried=0, day=11, state=Hub |
| `S8-18` | Low quality tier interior & creature instantiation | **PASS** | Clean instantiation and nav audit pass on Low tier | navAllPassed=true, rooms=10 | lowTierNavPassed=true, rooms=10 |

## Findings

_No findings recorded in this section._
