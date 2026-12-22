import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  Clock,
  DoorClosed,
  DoorOpen,
  Lightbulb,
  LightbulbOff,
  Lock,
  PanelTopClose,
  PanelTopOpen,
  Radar,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import type { SmartHomePanelSnapshot } from '../tsukimidai/smartHouse/smartHouseInteriorScene';

export interface SmartPanelModalProps {
  snapshot: SmartHomePanelSnapshot;
  onUnlockPin: (pin: string) => boolean;
  onToggleRoomLight: (lampId: string, on: boolean) => void;
  onSetAllLights: (on: boolean) => void;
  onToggleMotionSensors: (enabled: boolean) => void;
  onToggleDoorLock: (doorId: string, locked: boolean) => void;
  onSetBlindsClosed: (closed: boolean) => void;
  onToggleSpeakerChime: (enabled: boolean) => void;
  onTriggerSpeakerDecoy: (roomId: string) => void;
  onClose: () => void;
}

type SmartTab = 'lights' | 'doors' | 'blinds' | 'speaker' | 'schedule';

export const SmartPanelModal: React.FC<SmartPanelModalProps> = ({
  snapshot,
  onUnlockPin,
  onToggleRoomLight,
  onSetAllLights,
  onToggleMotionSensors,
  onToggleDoorLock,
  onSetBlindsClosed,
  onToggleSpeakerChime,
  onTriggerSpeakerDecoy,
  onClose,
}) => {
  const [tab, setTab] = useState<SmartTab>('lights');
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleDigit = (d: string) => {
    setPinError(false);
    setPinEntry((prev) => (prev.length >= 4 ? prev : prev + d));
  };

  const handleClear = () => {
    setPinError(false);
    setPinEntry('');
  };

  const handleSubmitPin = () => {
    if (pinEntry.length !== 4) {
      setPinError(true);
      return;
    }
    const ok = onUnlockPin(pinEntry);
    if (!ok) {
      setPinError(true);
      setPinEntry('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-sky-400/35 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-slate-700/80 bg-slate-950 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                snapshot.panelUnlocked ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-sky-200 uppercase">
                Smart Home Control Panel
              </h2>
              <p className="text-[11px] text-slate-400">
                {snapshot.panelUnlocked
                  ? 'Authenticated · All subsystems online'
                  : 'PIN Required · Check Study Notes / Locked Desk Drawer'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 active:scale-95"
          >
            <X className="h-4 w-4" />
            Close
          </button>
        </div>

        {/* PIN Lock Screen */}
        {!snapshot.panelUnlocked ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
            <div className="text-center">
              <p className="text-sm font-medium text-slate-200">Enter 4-Digit Security PIN</p>
              <p className="mt-1 text-xs text-slate-400">
                Unlocks the Kitchen Smart Cabinet & full house automation controls.
              </p>
            </div>

            <div className="flex gap-3">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`flex h-12 w-12 items-center justify-center rounded-lg border text-xl font-mono font-bold ${
                    pinError
                      ? 'border-red-500 bg-red-950/60 text-red-300'
                      : 'border-sky-500/50 bg-slate-950 text-sky-300'
                  }`}
                >
                  {pinEntry[idx] ? pinEntry[idx] : '·'}
                </div>
              ))}
            </div>

            {pinError && (
              <p className="text-xs font-medium text-red-400">
                Incorrect PIN — check the yellow sticky note inside the 2F desk drawer.
              </p>
            )}

            <div className="grid w-60 grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'OK'].map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (key === 'CLR') handleClear();
                    else if (key === 'OK') handleSubmitPin();
                    else handleDigit(key);
                  }}
                  className={`h-12 rounded-lg border text-sm font-bold transition active:scale-95 ${
                    key === 'OK'
                      ? 'border-emerald-500/60 bg-emerald-700 text-white hover:bg-emerald-600'
                      : key === 'CLR'
                        ? 'border-slate-600 bg-slate-800 text-amber-300 hover:bg-slate-700'
                        : 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="grid grid-cols-5 border-b border-slate-800 bg-slate-950/70">
              {(
                [
                  { id: 'lights', label: 'Lights', Icon: Lightbulb },
                  { id: 'doors', label: 'Doors', Icon: Lock },
                  { id: 'blinds', label: 'Blinds', Icon: PanelTopClose },
                  { id: 'speaker', label: 'Speaker', Icon: Volume2 },
                  { id: 'schedule', label: 'Schedule', Icon: Clock },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-semibold transition ${
                      active
                        ? 'border-sky-400 bg-slate-900 text-sky-300'
                        : 'border-transparent text-slate-400 hover:bg-slate-900/60 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-4">
              {tab === 'lights' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-950/70 p-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-200">Master Lighting & Motion Sensors</p>
                      <p className="text-[11px] text-slate-400">
                        Switching off lights blinds The Perfectionist in dark rooms (it still hears footsteps).
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onSetAllLights(false)}
                        className="flex items-center gap-1 rounded-md border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        <LightbulbOff className="h-3.5 w-3.5 text-slate-400" />
                        All OFF
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetAllLights(true)}
                        className="flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-900/50 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-800/60"
                      >
                        <Lightbulb className="h-3.5 w-3.5 text-amber-300" />
                        All ON
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleMotionSensors(!snapshot.motionSensorsEnabled)}
                        className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
                          snapshot.motionSensorsEnabled
                            ? 'border-amber-500/50 bg-amber-950/60 text-amber-200'
                            : 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200'
                        }`}
                      >
                        <Radar className="h-3.5 w-3.5" />
                        Motion Sensors: {snapshot.motionSensorsEnabled ? 'ACTIVE' : 'DISABLED'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {snapshot.lights.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onToggleRoomLight(r.id, !r.isOn)}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left transition ${
                          r.isOn
                            ? 'border-amber-400/50 bg-amber-950/35 text-amber-100'
                            : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-semibold">{r.label}</p>
                          <p className="text-[10px] text-slate-400">
                            {r.floor} {r.isMotionControlled ? '· Motion-Linked' : '· Manual'}
                          </p>
                        </div>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            r.isOn ? 'bg-amber-500/25 text-amber-300' : 'bg-slate-700 text-slate-400'
                          }`}
                        >
                          {r.isOn ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'doors' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-400">
                    Locking a door stalls The Perfectionist for 6 seconds before it forces the latch.
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {snapshot.doors.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              d.smartLocked ? 'bg-red-500' : 'bg-emerald-400'
                            }`}
                          />
                          <div>
                            <p className="text-xs font-semibold text-slate-100">{d.label}</p>
                            <p className="text-[10px] text-slate-400">
                              {d.floor} · {d.isOpen ? 'Open' : 'Closed'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleDoorLock(d.id, !d.smartLocked)}
                          className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold active:scale-95 ${
                            d.smartLocked
                              ? 'border-red-500/60 bg-red-950/70 text-red-200 hover:bg-red-900/70'
                              : 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/60'
                          }`}
                        >
                          {d.smartLocked ? (
                            <>
                              <Unlock className="h-3.5 w-3.5" /> Unlock
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5" /> Lock
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'blinds' && (
                <div className="flex flex-col items-center gap-4 py-6 text-center">
                  <div className="rounded-lg border border-slate-700 bg-slate-950/70 p-4 max-w-md">
                    <p className="text-sm font-semibold text-slate-100">
                      Motorized Window Blinds: {snapshot.blindsClosed ? 'CLOSED' : 'OPEN'}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Close blinds to cut moonlight glare through the living room and upstairs windows.
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => onSetBlindsClosed(false)}
                      className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold ${
                        !snapshot.blindsClosed
                          ? 'border-sky-400 bg-sky-900/50 text-sky-100'
                          : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      <PanelTopOpen className="h-4 w-4" />
                      Open Blinds
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetBlindsClosed(true)}
                      className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold ${
                        snapshot.blindsClosed
                          ? 'border-sky-400 bg-sky-900/50 text-sky-100'
                          : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      <PanelTopClose className="h-4 w-4" />
                      Close Blinds
                    </button>
                  </div>
                </div>
              )}

              {tab === 'speaker' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-950/70 p-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-100">Exterior Door Chime Alert</p>
                      <p className="text-[11px] text-slate-400">
                        When ON, opening the front or garden door chimes loudly (radius 10 m) and reveals your entry.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleSpeakerChime(!snapshot.speakerChimeEnabled)}
                      className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
                        snapshot.speakerChimeEnabled
                          ? 'border-red-500/60 bg-red-950/70 text-red-200'
                          : 'border-emerald-500/60 bg-emerald-950/70 text-emerald-200'
                      }`}
                    >
                      {snapshot.speakerChimeEnabled ? (
                        <>
                          <Bell className="h-3.5 w-3.5" /> Chime ON
                        </>
                      ) : (
                        <>
                          <BellOff className="h-3.5 w-3.5" /> Muted
                        </>
                      )}
                    </button>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-semibold text-sky-200">
                        Play Room Music Decoy (Attractor · Radius 18 m · 25 s)
                      </p>
                      {snapshot.decoyRemainingSec > 0 && (
                        <span className="rounded bg-sky-900/70 px-2 py-0.5 text-[11px] font-mono text-sky-200">
                          Playing: {Math.ceil(snapshot.decoyRemainingSec)}s
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {snapshot.lights.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => onTriggerSpeakerDecoy(r.roomId)}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition active:scale-95 ${
                            snapshot.activeDecoyRoomId === r.roomId && snapshot.decoyRemainingSec > 0
                              ? 'border-sky-400 bg-sky-900/60 text-sky-100'
                              : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                          }`}
                        >
                          <span className="truncate">{r.label}</span>
                          <Volume2 className="ml-1 h-3.5 w-3.5 shrink-0 text-sky-300" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'schedule' && (
                <div className="space-y-3">
                  <div className="rounded-lg border border-slate-700 bg-slate-950/70 p-3">
                    <p className="text-xs font-semibold text-sky-200">
                      Grandfather Clock 4-Minute Routine Loop
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      The clock chimes whenever the resident moves to the next station. Decoys or locked doors break the routine into Searching.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    {snapshot.scheduleText.map((row, idx) => {
                      const isCurrent = idx === snapshot.currentRoutineIndex;
                      return (
                        <div
                          key={`${row.time}-${row.room}`}
                          className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                            isCurrent
                              ? 'border-sky-400/70 bg-sky-950/50 text-sky-100'
                              : 'border-slate-800 bg-slate-900/70 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs font-bold text-amber-300">
                              {row.time}
                            </span>
                            <div>
                              <p className="text-xs font-semibold">{row.room}</p>
                              <p className="text-[11px] text-slate-400">{row.note}</p>
                            </div>
                          </div>
                          {isCurrent && (
                            <span className="flex items-center gap-1 rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300 uppercase">
                              <DoorOpen className="h-3 w-3" /> Active
                            </span>
                          )}
                          {!isCurrent && (
                            <DoorClosed className="h-3.5 w-3.5 text-slate-600" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
