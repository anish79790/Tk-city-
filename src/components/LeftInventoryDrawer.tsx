import React, { useEffect, useRef } from 'react';
import {
  BookOpen,
  Cpu,
  Disc,
  Flashlight,
  Fuel,
  KeyRound,
  Package,
  Radio,
  Shield,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { NAMES } from '../config/names';
import type { LoreNoteDef } from '../story/loreNotes';

export type LeftDrawerTab = 'keys' | 'items';

interface KeyGroupSpec {
  houseLabel: string;
  accent: string;
  ids: readonly string[];
}

const KEY_GROUPS: readonly KeyGroupSpec[] = [
  {
    houseLabel: `House 1 · ${NAMES.houses.house1}`,
    accent: '#d97706',
    ids: ['small_brass_key'],
  },
  {
    houseLabel: `House 2 · ${NAMES.houses.house2}`,
    accent: '#15803d',
    ids: ['garden_key', 'study_key'],
  },
  {
    houseLabel: `House 3 · ${NAMES.houses.house3}`,
    accent: '#b45309',
    ids: ['store_key', 'room_key'],
  },
  {
    houseLabel: `House 4 · ${NAMES.houses.house4}`,
    accent: '#7c3aed',
    ids: ['gate_key', 'keycard', 'dining_key', 'vault_key_a', 'vault_key_b'],
  },
  {
    houseLabel: `House 5 · ${NAMES.houses.house5}`,
    accent: '#0284c7',
    ids: [
      'dekisugi_drawer_key',
      'hex_key',
      'robot_arm',
      'robot_battery',
      'robot_circuit',
      'fuse_a',
      'fuse_b',
      'fuse_c',
    ],
  },
  {
    houseLabel: `House 6 · ${NAMES.houses.house6}`,
    accent: '#dc2626',
    ids: ['teacher_desk_key', 'gym_key', 'tower_key', 'fuel_can', 'school_fuse', 'spare_locker_key'],
  },
];

function renderKeyIcon(keyId: string) {
  if (keyId === 'keycard') return <Shield className="w-3.5 h-3.5 shrink-0" />;
  if (keyId === 'fuel_can') return <Fuel className="w-3.5 h-3.5 shrink-0" />;
  if (keyId.startsWith('fuse_') || keyId === 'school_fuse') return <Zap className="w-3.5 h-3.5 shrink-0" />;
  if (keyId.startsWith('robot_')) return <Cpu className="w-3.5 h-3.5 shrink-0" />;
  if (keyId === 'hex_key') return <Wrench className="w-3.5 h-3.5 shrink-0" />;
  return <KeyRound className="w-3.5 h-3.5 shrink-0" />;
}

export interface LeftInventoryDrawerProps {
  openTab: LeftDrawerTab | null;
  ownedKeys: string[];
  collectedNotes: LoreNoteDef[];
  totalNotesCount: number;
  torchUnlocked: boolean;
  hasCassetteRecorder: boolean;
  radioCarried: boolean;
  carriedPartsCount: number;
  onSwitchTab: (tab: LeftDrawerTab) => void;
  onOpenJournal: () => void;
  onClose: () => void;
}

/**
 * Part 1 HUD Left-Only Drawer (max 34% width, max 58% height, scrollable).
 * Never covers the screen center, compass, minimap, or right-side controls.
 * Tap outside closes, Close button closes, and auto-closes after 6 s of inactivity.
 */
export const LeftInventoryDrawer: React.FC<LeftInventoryDrawerProps> = ({
  openTab,
  ownedKeys,
  collectedNotes,
  totalNotesCount,
  torchUnlocked,
  hasCassetteRecorder,
  radioCarried,
  carriedPartsCount,
  onSwitchTab,
  onOpenJournal,
  onClose,
}) => {
  const timerRef = useRef<number | null>(null);

  const resetAutoClose = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (openTab) {
      timerRef.current = window.setTimeout(() => {
        onClose();
      }, 6000);
    }
  };

  useEffect(() => {
    resetAutoClose();
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [openTab]);

  if (!openTab) return null;

  const keySet = new Set(ownedKeys);
  const grouped = KEY_GROUPS.map((g) => ({
    ...g,
    items: g.ids.filter((id) => keySet.has(id)),
  })).filter((g) => g.items.length > 0);

  const knownIds = new Set(KEY_GROUPS.flatMap((g) => [...g.ids]));
  const uncategorized = ownedKeys.filter((id) => !knownIds.has(id));
  if (uncategorized.length > 0) {
    grouped.push({
      houseLabel: 'Other Keys',
      accent: '#64748b',
      ids: uncategorized,
      items: uncategorized,
    });
  }

  const tools: Array<{ id: string; label: string; detail: string; icon: React.ReactNode }> = [];
  if (torchUnlocked) {
    tools.push({
      id: 'tool_torch',
      label: 'Flashlight',
      detail: 'Toggle with [F]',
      icon: <Flashlight className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />,
    });
  }
  if (hasCassetteRecorder) {
    tools.push({
      id: 'tool_cassette',
      label: 'Cassette Recorder',
      detail: 'Play whisper clue [R]',
      icon: <Disc className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />,
    });
  }
  if (radioCarried) {
    tools.push({
      id: 'tool_radio',
      label: 'Battery Radio',
      detail: '[R] On/Off · [Q] Toss',
      icon: <Radio className="w-3.5 h-3.5 text-[#0284c7] shrink-0" />,
    });
  }
  if (carriedPartsCount > 0) {
    tools.push({
      id: 'tool_parts',
      label: `Carried Parts (${carriedPartsCount})`,
      detail: 'Deliver to Hill Machine',
      icon: <Package className="w-3.5 h-3.5 text-[#16a34a] shrink-0" />,
    });
  }

  return (
    <>
      {/* Transparent tap-outside catcher (zero blur, closes drawer immediately) */}
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="fixed inset-0 z-25 bg-transparent"
        aria-hidden="true"
      />

      {/* Left-only scrollable drawer: strictly <= 34% viewport width and <= 58% viewport height */}
      <aside
        data-hud-element="Inventory Drawer"
        onPointerDown={(e) => {
          e.stopPropagation();
          resetAutoClose();
        }}
        onScroll={resetAutoClose}
        style={{
          top: 'calc(max(10px, env(safe-area-inset-top)) + 68px)',
          left: 'max(10px, env(safe-area-inset-left))',
          width: 'min(33vw, 276px)',
          maxWidth: '34vw',
          maxHeight: '58dvh',
        }}
        className="fixed z-30 flex flex-col rounded-xl bg-[#faf6ec]/96 border-2 border-[#2b2622] shadow-[4px_4px_0_#2b2622] text-[#2b2622] overflow-hidden"
        role="dialog"
        aria-label={openTab === 'keys' ? 'Keys Drawer' : 'Items Drawer'}
      >
        {/* Drawer Header with Tabs + Close Button */}
        <div className="flex items-center justify-between gap-1 px-2 py-1.5 bg-[#efe8d8] border-b-2 border-[#2b2622] shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                onSwitchTab('keys');
                resetAutoClose();
              }}
              className={`px-2 py-1 rounded-md text-[10.5px] font-black cursor-pointer transition-colors ${
                openTab === 'keys'
                  ? 'bg-[#2b2622] text-[#f2c844]'
                  : 'bg-[#faf6ec] text-[#2b2622] hover:bg-[#e5dbc5]'
              }`}
            >
              Keys ({ownedKeys.length})
            </button>
            <button
              type="button"
              onClick={() => {
                onSwitchTab('items');
                resetAutoClose();
              }}
              className={`px-2 py-1 rounded-md text-[10.5px] font-black cursor-pointer transition-colors ${
                openTab === 'items'
                  ? 'bg-[#2b2622] text-[#f2c844]'
                  : 'bg-[#faf6ec] text-[#2b2622] hover:bg-[#e5dbc5]'
              }`}
            >
              Items ({tools.length + collectedNotes.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md bg-[#faf6ec] hover:bg-[#e05d4e] hover:text-white border border-[#2b2622]/40 cursor-pointer shrink-0"
            aria-label="Close Drawer"
            title="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-2 space-y-2 text-[11px]">
          {openTab === 'keys' ? (
            grouped.length === 0 ? (
              <div className="py-5 text-center text-[11px] font-semibold text-[#6e5c47]">
                No keys collected yet.
              </div>
            ) : (
              grouped.map((group) => (
                <div key={group.houseLabel} className="space-y-1">
                  <div
                    style={{ color: group.accent }}
                    className="text-[9.5px] font-black uppercase tracking-wider px-1 border-b border-[#2b2622]/15 pb-0.5 truncate"
                  >
                    {group.houseLabel}
                  </div>
                  <div className="flex flex-col gap-1">
                    {group.items.map((kid) => (
                      <div
                        key={kid}
                        className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#f4efe1] border border-[#2b2622]/20 font-bold text-[#2b2622]"
                      >
                        <span style={{ color: group.accent }}>{renderKeyIcon(kid)}</span>
                        <span className="truncate">
                          {NAMES.keys[kid as keyof typeof NAMES.keys] ?? kid}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )
          ) : (
            <div className="space-y-2.5">
              {/* Tools Section */}
              <div className="space-y-1">
                <div className="text-[9.5px] font-black uppercase tracking-wider text-[#6e5c47] px-1 border-b border-[#2b2622]/15 pb-0.5">
                  Tools ({tools.length})
                </div>
                {tools.length === 0 ? (
                  <div className="px-1 text-[10.5px] text-[#7a6b59]">No tools carried yet.</div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {tools.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#f4efe1] border border-[#2b2622]/20"
                      >
                        {t.icon}
                        <div className="min-w-0">
                          <div className="font-extrabold text-[11px] leading-tight truncate">
                            {t.label}
                          </div>
                          <div className="text-[9.5px] text-[#6e5c47] truncate">{t.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Collected Notes Section */}
              <div className="space-y-1">
                <div className="flex items-center justify-between px-1 border-b border-[#2b2622]/15 pb-0.5">
                  <span className="text-[9.5px] font-black uppercase tracking-wider text-[#6e5c47]">
                    Notes ({collectedNotes.length}/{totalNotesCount})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenJournal();
                    }}
                    className="text-[9.5px] font-black text-[#2563eb] hover:underline cursor-pointer"
                  >
                    Open Journal
                  </button>
                </div>
                {collectedNotes.length === 0 ? (
                  <div className="px-1 text-[10.5px] text-[#7a6b59]">No lore notes collected yet.</div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {collectedNotes.map((note) => (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenJournal();
                        }}
                        className="w-full text-left flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#f4efe1] hover:bg-[#e8dfcb] border border-[#2b2622]/20 cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3 text-[#7c3aed] shrink-0" />
                        <span className="truncate font-bold text-[10.5px]">{note.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Tiny auto-close hint */}
        <div className="px-2 py-1 bg-[#efe8d8]/80 border-t border-[#2b2622]/15 text-[9px] text-[#6e5c47] font-semibold text-center shrink-0">
          Tap outside or wait 6s to auto-close
        </div>
      </aside>
    </>
  );
};
