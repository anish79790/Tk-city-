# S11 — Save Schema, Round-Trip & Error Resilience

- **Status**: `done` (Completed all 5 save/load checks (round-trip across 51 keys, corrupt JSON, legacy schema, reset, storage failure) with original save restored.)
- **Executed**: 2026-12-15T15:38:09.350Z → 2026-12-15T15:38:09.351Z (1 ms)
- **Checks**: 6 total — PASS: 6, FAIL: 0, WARN: 0, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S11-ROUNDTRIP` | Save -> Reload deep comparison across 51 top-level schema keys | **PASS** | wrote=true, schemaKeys=51, mismatchedKeys=0 |
| `S11-LEGACY-KEY-SYNC` | Back-compat small_brass_key <-> hasSmallKey normalization | **PASS** | keysOwned=['small_brass_key'] with hasSmallKey=false -> reloaded hasSmallKey=true |
| `S11-CORRUPT` | Corrupt JSON save string resilience | **PASS** | Corrupt payload -> loadSaveData() returned null without throw: true |
| `S11-LEGACY` | Old / partial save schema handling | **PASS** | Legacy payload {version:0, day:2} handled gracefully without crash: true |
| `S11-RESET` | Reset / clearSaveData() removes persisted slot cleanly | **PASS** | After clearSaveData(), loadSaveData()===null: true |
| `S11-STORAGE-ERROR` | localStorage QuotaExceededError failure handling | **PASS** | Simulated QuotaExceededError -> writeSaveData() returned false safely without crashing: true |

## Detailed Measured Data

### Full Save Schema Top-Level Keys (51)
`version`, `day`, `houseIndex`, `repairProgress`, `totalRepairStages`, `deliveredPartsByHouse`, `carriedParts`, `tutorialsShown`, `introSeen`, `propStates`, `unlockedProps`, `hasSmallKey`, `keysOwned`, `house2PropStates`, `house2UnlockedProps`, `house2BreakerTripped`, `house2BreakerEventFired`, `house3PropStates`, `house3UnlockedProps`, `house3ShutterOpen`, `house3AtticOpen`, `house3CratePositions`, `house3RadioState`, `house4PropStates`, `house4UnlockedProps`, `house4GateOpen`, `house4BookshelfOpen`, `house4VaultOpen`, `house4DumbwaiterFloor`, `house4SecurityState`, `house5PropStates`, `house5UnlockedProps`, `house5SmartState`, `house5LearnedState`, `house6PropStates`, `house6UnlockedProps`, `house6SchoolState`, `devUnlockAllHouses`, `storyChapterId`, `storyFlags`, `seenCutscenes`, `collectedNotes`, `creaturesSeen`, `torchUnlocked`, `storyAssist`, `newGamePlus`, `freeRoam`, `endingsSeen`, `finaleState`, `runStats`, `lastUpdated`

- **Storage Key**: `tsukimidai_nights_save_v1`
- **Non-Destructive Restore**: Original user save backed up before test and restored identically in `finally`.

## Findings

_No findings recorded in this section._
