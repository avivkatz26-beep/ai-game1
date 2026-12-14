import React from 'react';
import {
  AbandonedMine,
  BIOME_LABELS,
  BiomeType,
  CLIFF_HEIGHT,
  EnterableBuilding,
  PIXEL_CLIP_LG,
  PIXEL_CLIP_SM,
  PlacedStructure,
  Resources,
  Stats,
  Tools,
  WorldNode,
} from './types';
import { getElevationLevel } from './worldGen';

export interface GameModalsProps {
  resources: Resources;
  stats: Stats;
  tools: Tools;
  day: number;
  timeOfDay: number;
  weather: 'clear' | 'rain';
  currentBiome: BiomeType;
  currentLevel: 0 | 1 | 2;
  insideBuildingName: string | null;
  showMinimap?: boolean;
  sfxMuted: boolean;
  bgmMuted: boolean;
  onToggleSfx: () => void;
  onToggleBgm: () => void;
  isMenuOpen: boolean;
  setIsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  menuTab: 'inventory' | 'crafting';
  setMenuTab: React.Dispatch<React.SetStateAction<'inventory' | 'crafting'>>;
  placingType: 'shelter' | 'campfire' | 'purifier' | 'chest' | null;
  onCancelPlacing: () => void;
  activeChest: PlacedStructure | undefined;
  onCloseChest: () => void;
  onTransferChestItem: (key: keyof Resources, dir: 'store' | 'take') => void;
  onEatBestFood: () => void;
  onDrinkWater: () => void;
  onCraftTool: (kind: 'axe' | 'pick' | 'torch' | 'spear' | 'coat') => void;
  onStartFreeBuild: (type: 'shelter' | 'campfire' | 'purifier' | 'chest') => void;
  onSignalRescue: () => void;
  onPerformAttack: () => void;
  nearLitCampfire: boolean;
  onCookRawMeat: () => void;
  onNextDay: () => void;
  isGameOver: boolean;
  isWon: boolean;
  onResetGame: () => void;
  log: string[];
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  nearestStructure: PlacedStructure | null;
  nearestMineLoot: AbandonedMine | null;
  nearestBuildingLoot: EnterableBuilding | null;
  nearestNode: WorldNode | null;
  canFish: boolean;
  isFishing: boolean;
  playerPos: { x: number; y: number };
  cameraX: number;
  cameraY: number;
  onInteractStructure: (st: PlacedStructure) => void;
  onLootMine: (m: AbandonedMine) => void;
  onLootBuilding: (b: EnterableBuilding) => void;
  onHarvestNode: (n: WorldNode) => void;
  onHandleFishing: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  resources,
  stats,
  tools,
  day,
  timeOfDay,
  weather,
  currentBiome,
  currentLevel,
  insideBuildingName,
  showMinimap = true,
  sfxMuted,
  bgmMuted,
  onToggleSfx,
  onToggleBgm,
  isMenuOpen,
  setIsMenuOpen,
  menuTab,
  setMenuTab,
  placingType,
  onCancelPlacing,
  activeChest,
  onCloseChest,
  onTransferChestItem,
  onEatBestFood,
  onDrinkWater,
  onCraftTool,
  onStartFreeBuild,
  onSignalRescue,
  onPerformAttack,
  nearLitCampfire,
  onCookRawMeat,
  onNextDay,
  isGameOver,
  isWon,
  onResetGame,
  log,
  minimapRef,
  nearestStructure,
  nearestMineLoot,
  nearestBuildingLoot,
  nearestNode,
  canFish,
  isFishing,
  playerPos,
  cameraX,
  cameraY,
  onInteractStructure,
  onLootMine,
  onLootBuilding,
  onHarvestNode,
  onHandleFishing,
}) => {
  const getNearestScreenPos = (x: number, y: number, offsetY = -50) => {
    const elevOffset = getElevationLevel(x, y) === 1 ? -CLIFF_HEIGHT : 0;
    return {
      screenX: x - cameraX,
      screenY: y + elevOffset + offsetY - cameraY,
    };
  };

  const getButtonLabel = (node: WorldNode) => {
    if (node.type === 'chest') return '[E] OPEN TREASURE';
    if (node.type === 'tree') return node.variant === 3 ? '[E] CUT CACTUS' : '[E] CHOP WOOD';
    if (node.type === 'rock') {
      if (node.variant === 1) return '[E] MINE CRYSTAL';
      if (node.variant === 3) return '[E] MINE OBSIDIAN';
      return '[E] MINE STONE';
    }
    if (node.type === 'water') return '[E] COLLECT WATER';
    return '[E] GATHER FOOD';
  };

  const renderStatBar = (label: string, value: number, color: string) => {
    const displayVal = Math.ceil(value);
    return (
      <div style={hudStyles.statBox}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
          <span>{label}</span>
          <strong style={{ color }}>{displayVal}%</strong>
        </div>
        <div style={hudStyles.barTrack}>
          <div
            style={{
              width: `${Math.max(0, Math.min(100, displayVal))}%`,
              height: '100%',
              backgroundColor: color,
            }}
          />
        </div>
      </div>
    );
  };

  return (
    <>
      {/* מיני-מפה מפוקסלת בפינה השמאלית-עליונה */}
      {showMinimap && (
        <div style={hudStyles.minimapContainer}>
          <div style={hudStyles.minimapFrame}>
            <canvas ref={minimapRef} width={168} height={128} style={hudStyles.minimapCanvas} />
          </div>
          <span style={hudStyles.minimapLabel}>
            {insideBuildingName ? insideBuildingName : `${BIOME_LABELS[currentBiome]} [L${currentLevel}]`}
          </span>
          <span style={hudStyles.minimapSub}>
            <span style={{ color: '#c084fc' }}>■</span> MANOR{' '}
            <span style={{ color: '#f97316' }}>■</span> MINE{' '}
            <span style={{ color: '#ef4444' }}>■</span> YOU
          </span>
        </div>
      )}

      {/* באנר מצב בנייה חופשית */}
      {placingType && (
        <div style={hudStyles.placingBanner}>
          <span>
            [BUILD MODE] CLICK GROUND TO PLACE <strong>{placingType.toUpperCase()}</strong>
          </span>
          <button style={hudStyles.cancelBuildBtn} onClick={onCancelPlacing}>
            [ESC] CANCEL
          </button>
        </div>
      )}

      {/* כפתורים צפים בעולם */}
      {!isGameOver && !isWon && !isMenuOpen && !placingType && nearestStructure && (
        <button
          style={{
            ...hudStyles.worldBtn,
            borderColor: '#38bdf8',
            color: '#e0f2fe',
            left: `${getNearestScreenPos(nearestStructure.x, nearestStructure.y, -42).screenX}px`,
            top: `${getNearestScreenPos(nearestStructure.x, nearestStructure.y, -42).screenY}px`,
          }}
          onClick={() => onInteractStructure(nearestStructure)}
        >
          {nearestStructure.type === 'chest' ? '[E] OPEN STORAGE' : '[E] RELIGHT FIRE (2W)'}
        </button>
      )}

      {!isGameOver &&
        !isWon &&
        !isMenuOpen &&
        !placingType &&
        !nearestStructure &&
        nearestMineLoot &&
        !nearestMineLoot.looted && (
          <button
            style={{
              ...hudStyles.worldBtn,
              borderColor: '#f97316',
              color: '#ffedd5',
              left: `${getNearestScreenPos(nearestMineLoot.x, nearestMineLoot.y - 36, -45).screenX}px`,
              top: `${getNearestScreenPos(nearestMineLoot.x, nearestMineLoot.y - 36, -45).screenY}px`,
            }}
            onClick={() => onLootMine(nearestMineLoot)}
          >
            [E] LOOT MINE CART
          </button>
        )}

      {!isGameOver &&
        !isWon &&
        !isMenuOpen &&
        !placingType &&
        !nearestStructure &&
        !nearestMineLoot &&
        nearestBuildingLoot &&
        !nearestBuildingLoot.looted && (
          <button
            style={{
              ...hudStyles.worldBtn,
              borderColor: '#c084fc',
              color: '#e9d5ff',
              left: `${
                getNearestScreenPos(
                  nearestBuildingLoot.x,
                  nearestBuildingLoot.floors > 1
                    ? nearestBuildingLoot.y - nearestBuildingLoot.h / 2 + 44
                    : nearestBuildingLoot.y - 20,
                  -45
                ).screenX
              }px`,
              top: `${
                getNearestScreenPos(
                  nearestBuildingLoot.x,
                  nearestBuildingLoot.floors > 1
                    ? nearestBuildingLoot.y - nearestBuildingLoot.h / 2 + 44
                    : nearestBuildingLoot.y - 20,
                  -45
                ).screenY
              }px`,
            }}
            onClick={() => onLootBuilding(nearestBuildingLoot)}
          >
            {nearestBuildingLoot.kind === 'shrine' ? '[E] ACTIVATE ALTAR' : '[E] OPEN VAULT CHEST'}
          </button>
        )}

      {!isGameOver &&
        !isWon &&
        !isMenuOpen &&
        !placingType &&
        !nearestStructure &&
        !nearestMineLoot &&
        !nearestBuildingLoot &&
        nearestNode &&
        nearestNode.cooldown === 0 && (
          <button
            style={{
              ...hudStyles.worldBtn,
              left: `${
                getNearestScreenPos(
                  nearestNode.x,
                  nearestNode.y,
                  nearestNode.type === 'tree' ? -80 : -38
                ).screenX
              }px`,
              top: `${
                getNearestScreenPos(
                  nearestNode.x,
                  nearestNode.y,
                  nearestNode.type === 'tree' ? -80 : -38
                ).screenY
              }px`,
            }}
            onClick={() => onHarvestNode(nearestNode)}
          >
            {getButtonLabel(nearestNode)}
          </button>
        )}

      {!isGameOver && !isWon && !isMenuOpen && !placingType && canFish && !isFishing && (
        <button
          style={{
            ...hudStyles.worldBtn,
            borderColor: '#38bdf8',
            color: '#38bdf8',
            left: `${getNearestScreenPos(playerPos.x, playerPos.y, -68).screenX}px`,
            top: `${getNearestScreenPos(playerPos.x, playerPos.y, -68).screenY}px`,
          }}
          onClick={onHandleFishing}
        >
          [F] GO FISHING
        </button>
      )}

      {/* פאנל סטטוס מפוקסל */}
      <div style={{ ...hudStyles.hudTopLeft, top: showMinimap ? '204px' : '16px' }}>
        <div style={hudStyles.hudCard}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
            <span style={hudStyles.hudTitle}>16-BIT SURVIVAL</span>
            <div style={{ display: 'flex', gap: '4px' }}>
              <button style={hudStyles.muteBtn} onClick={onToggleBgm}>
                {bgmMuted ? 'BGM:OFF' : 'BGM:ON'}
              </button>
              <button style={hudStyles.muteBtn} onClick={onToggleSfx}>
                {sfxMuted ? 'SFX:OFF' : 'SFX:ON'}
              </button>
            </div>
          </div>
          <span style={hudStyles.hudSubtitle}>
            DAY {day} | {timeOfDay < 1 ? 'SUN' : timeOfDay < 2 ? 'DUSK' : 'NIGHT'}
            {weather === 'rain' ? ' | RAIN' : ''}
          </span>
        </div>

        <div style={hudStyles.hudStatsGrid}>
          {renderStatBar('HP', stats.health, stats.health < 30 ? '#ef4444' : '#4ade80')}
          {renderStatBar('NRG', stats.energy, stats.energy < 30 ? '#facc15' : '#38bdf8')}
          {renderStatBar('FOOD', stats.hunger, stats.hunger < 25 ? '#ef4444' : '#fb923c')}
          {renderStatBar('H2O', stats.thirst, stats.thirst < 25 ? '#ef4444' : '#38bdf8')}
        </div>

        <div style={hudStyles.tempCard}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px' }}>
            <span>TEMP</span>
            <strong
              style={{
                color: stats.temp <= 20 ? '#38bdf8' : stats.temp >= 80 ? '#f97316' : '#4ade80',
              }}
            >
              {stats.temp <= 20 ? 'FREEZING!' : stats.temp >= 80 ? 'SCORCHING!' : 'COMFORTABLE'} ({stats.temp}°)
            </strong>
          </div>
          <div style={hudStyles.barTrack}>
            <div
              style={{
                width: `${stats.temp}%`,
                height: '100%',
                backgroundColor: stats.temp <= 20 ? '#38bdf8' : stats.temp >= 80 ? '#f97316' : '#4ade80',
              }}
            />
          </div>
        </div>
      </div>

      {/* כפתור ציוד מפוקסל בפינה הימנית-עליונה */}
      <div style={hudStyles.hudTopRight}>
        <button
          style={hudStyles.tabBagBtn}
          onClick={() => {
            setMenuTab('inventory');
            setIsMenuOpen((prev) => !prev);
          }}
        >
          [+] [TAB] BACKPACK &amp; BUILD
        </button>
      </div>

      {/* חלון תיבת אחסון */}
      {activeChest && (
        <div style={hudStyles.modalOverlay} onClick={onCloseChest}>
          <div style={hudStyles.tabModalCard} onClick={(e) => e.stopPropagation()}>
            <div style={hudStyles.tabHeaderRow}>
              <span style={hudStyles.hudTitle}>[CHEST] OUTPOST STORAGE</span>
              <button style={hudStyles.closeModalBtn} onClick={onCloseChest}>
                [X] CLOSE
              </button>
            </div>
            <div style={hudStyles.tabBody}>
              <span style={{ fontSize: '12px', color: '#cbd5e1' }}>
                Store extra items safely in your chest or withdraw them anytime:
              </span>
              <div style={hudStyles.resourcesGridModal}>
                {(
                  [
                    ['wood', 'WOOD'],
                    ['stone', 'STONE'],
                    ['food', 'BERRIES'],
                    ['water', 'WATER'],
                    ['fish', 'FISH'],
                    ['rawMeat', 'RAW MEAT'],
                    ['cookedMeat', 'STEAK'],
                    ['fur', 'FUR'],
                    ['crystal', 'CRYSTAL'],
                    ['obsidian', 'OBSIDIAN'],
                  ] as [keyof Resources, string][]
                ).map(([key, label]) => {
                  const inBag = resources[key];
                  const inChest = activeChest.storage?.[key] || 0;
                  return (
                    <div key={key} style={hudStyles.chestRow}>
                      <span style={{ fontSize: '11px' }}>
                        {label} (Bag:{inBag} | Box:{inChest})
                      </span>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button
                          style={hudStyles.miniTransferBtn}
                          onClick={() => onTransferChestItem(key, 'store')}
                          disabled={inBag <= 0}
                        >
                          +1
                        </button>
                        <button
                          style={hudStyles.miniTransferBtn}
                          onClick={() => onTransferChestItem(key, 'take')}
                          disabled={inChest <= 0}
                        >
                          -1
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* חלון מודאלי מפוקסל שנפתח בלחיצה על TAB */}
      {isMenuOpen && !isGameOver && !isWon && (
        <div style={hudStyles.modalOverlay} onClick={() => setIsMenuOpen(false)}>
          <div style={hudStyles.tabModalCard} onClick={(e) => e.stopPropagation()}>
            <div style={hudStyles.tabHeaderRow}>
              <div style={hudStyles.tabNavGroup}>
                <button
                  style={{
                    ...hudStyles.tabSwitchBtn,
                    ...(menuTab === 'inventory' ? hudStyles.tabSwitchBtnActive : {}),
                  }}
                  onClick={() => setMenuTab('inventory')}
                >
                  [+] BACKPACK &amp; GEAR
                </button>
                <button
                  style={{
                    ...hudStyles.tabSwitchBtn,
                    ...(menuTab === 'crafting' ? hudStyles.tabSwitchBtnActive : {}),
                  }}
                  onClick={() => setMenuTab('crafting')}
                >
                  [*] CRAFT &amp; FREE-BUILD
                </button>
              </div>
              <button style={hudStyles.closeModalBtn} onClick={() => setIsMenuOpen(false)}>
                [X] TAB
              </button>
            </div>

            {menuTab === 'inventory' ? (
              <div style={hudStyles.tabBody}>
                <div style={hudStyles.sectionBlock}>
                  <span style={hudStyles.sectionTitle}>&gt; EQUIPPED GEAR &amp; ARMOR</span>
                  <div style={hudStyles.gearGrid}>
                    <div style={hudStyles.gearSlot}>
                      <span style={hudStyles.gearLabel}>[AXE]</span>
                      <strong style={hudStyles.gearVal}>
                        {tools.axeLevel === 2
                          ? 'CRYSTAL AXE'
                          : tools.axeLevel === 1
                          ? 'STONE AXE'
                          : 'BARE HANDS'}
                      </strong>
                    </div>
                    <div style={hudStyles.gearSlot}>
                      <span style={hudStyles.gearLabel}>[PICK]</span>
                      <strong style={hudStyles.gearVal}>
                        {tools.pickLevel === 2
                          ? 'OBSIDIAN PICK'
                          : tools.pickLevel === 1
                          ? 'STONE PICK'
                          : 'NONE'}
                      </strong>
                    </div>
                    <div style={hudStyles.gearSlot}>
                      <span style={hudStyles.gearLabel}>[WEAP]</span>
                      <strong style={hudStyles.gearVal}>
                        {tools.hasSpear ? 'HUNTING SPEAR' : 'FISTS'}
                      </strong>
                    </div>
                    <div style={hudStyles.gearSlot}>
                      <span style={hudStyles.gearLabel}>[COAT]</span>
                      <strong style={hudStyles.gearVal}>
                        {tools.hasFurCoat ? 'WARM FUR COAT' : 'TROPICAL SHIRT'}
                      </strong>
                    </div>
                  </div>
                </div>

                <div style={hudStyles.sectionBlock}>
                  <span style={hudStyles.sectionTitle}>&gt; RESOURCES IN BACKPACK</span>
                  <div style={hudStyles.resourcesGridModal}>
                    <div style={hudStyles.resSlot}>
                      <span>[W] WOOD</span>
                      <strong>{resources.wood}</strong>
                    </div>
                    <div style={hudStyles.resSlot}>
                      <span>[S] STONE</span>
                      <strong>{resources.stone}</strong>
                    </div>
                    <div style={hudStyles.resSlot}>
                      <span>[B] BERRIES</span>
                      <strong>{resources.food}</strong>
                    </div>
                    <div style={hudStyles.resSlot}>
                      <span>[H] WATER</span>
                      <strong>{resources.water}</strong>
                    </div>
                    <div style={hudStyles.resSlot}>
                      <span>[F] FISH</span>
                      <strong>{resources.fish}</strong>
                    </div>
                    <div style={hudStyles.resSlot}>
                      <span>[M] RAW MEAT</span>
                      <strong>{resources.rawMeat}</strong>
                    </div>
                    <div style={{ ...hudStyles.resSlot, borderColor: '#fb923c' }}>
                      <span style={{ color: '#fb923c' }}>[K] COOKED STEAK</span>
                      <strong style={{ color: '#fb923c' }}>{resources.cookedMeat}</strong>
                    </div>
                    <div style={hudStyles.resSlot}>
                      <span>[P] ANIMAL FUR</span>
                      <strong>{resources.fur}</strong>
                    </div>
                    <div style={{ ...hudStyles.resSlot, borderColor: '#0284c7' }}>
                      <span style={{ color: '#38bdf8' }}>[C] CRYSTAL</span>
                      <strong style={{ color: '#38bdf8' }}>{resources.crystal}</strong>
                    </div>
                    <div style={{ ...hudStyles.resSlot, borderColor: '#ea580c' }}>
                      <span style={{ color: '#f97316' }}>[O] OBSIDIAN</span>
                      <strong style={{ color: '#f97316' }}>{resources.obsidian}</strong>
                    </div>
                  </div>

                  <div style={hudStyles.modalQuickActions}>
                    <button style={hudStyles.actionBtnSm} onClick={onEatBestFood}>
                      {resources.cookedMeat > 0
                        ? '[EAT STEAK +40HP]'
                        : resources.fish > 0
                        ? '[EAT FISH +25HP]'
                        : '[EAT FOOD +15HP]'}
                    </button>
                    <button style={hudStyles.actionBtnSm} onClick={onDrinkWater}>
                      [DRINK H2O +20NRG]
                    </button>
                  </div>
                </div>

                <button style={hudStyles.goToCraftingBtn} onClick={() => setMenuTab('crafting')}>
                  [*] GO TO CRAFT &amp; FREE-BUILD &gt;&gt;
                </button>
              </div>
            ) : (
              <div style={hudStyles.tabBody}>
                <div style={hudStyles.craftResBar}>
                  <span>W:{resources.wood}</span>
                  <span>S:{resources.stone}</span>
                  <span>FUR:{resources.fur}</span>
                  <span style={{ color: '#38bdf8' }}>C:{resources.crystal}</span>
                  <span style={{ color: '#f97316' }}>O:{resources.obsidian}</span>
                </div>

                <div style={hudStyles.sectionBlock}>
                  <span style={hudStyles.sectionTitle}>&gt; TOOLS, WEAPONS &amp; CLOTHING</span>
                  <div style={hudStyles.craftGridModal}>
                    <button
                      style={{ ...hudStyles.craftCardBtn, opacity: tools.axeLevel >= 2 ? 0.55 : 1 }}
                      onClick={() => onCraftTool('axe')}
                      disabled={tools.axeLevel >= 2}
                    >
                      <strong>
                        {tools.axeLevel === 0
                          ? '[AXE] STONE AXE'
                          : tools.axeLevel === 1
                          ? '[AXE] CRYSTAL AXE'
                          : '[AXE] MAXED [OK]'}
                      </strong>
                      <span style={hudStyles.craftCostText}>
                        {tools.axeLevel === 0 ? 'COST: 5W, 3S' : tools.axeLevel === 1 ? 'COST: 8W, 3C' : 'EQUIPPED'}
                      </span>
                    </button>

                    <button
                      style={{ ...hudStyles.craftCardBtn, opacity: tools.pickLevel >= 2 ? 0.55 : 1 }}
                      onClick={() => onCraftTool('pick')}
                      disabled={tools.pickLevel >= 2}
                    >
                      <strong>
                        {tools.pickLevel === 0
                          ? '[PICK] STONE PICK'
                          : tools.pickLevel === 1
                          ? '[PICK] OBSIDIAN PICK'
                          : '[PICK] MAXED [OK]'}
                      </strong>
                      <span style={hudStyles.craftCostText}>
                        {tools.pickLevel === 0 ? 'COST: 5W, 4S' : tools.pickLevel === 1 ? 'COST: 8W, 3O' : 'EQUIPPED'}
                      </span>
                    </button>

                    <button
                      style={{ ...hudStyles.craftCardBtn, opacity: tools.hasSpear ? 0.55 : 1 }}
                      onClick={() => onCraftTool('spear')}
                      disabled={tools.hasSpear}
                    >
                      <strong>{tools.hasSpear ? '[WEAP] SPEAR [OK]' : '[WEAP] HUNTING SPEAR'}</strong>
                      <span style={hudStyles.craftCostText}>
                        {tools.hasSpear ? 'HIGH DMG [Q/CLICK]' : 'COST: 6W, 2S'}
                      </span>
                    </button>

                    <button
                      style={{ ...hudStyles.craftCardBtn, opacity: tools.hasFurCoat ? 0.55 : 1 }}
                      onClick={() => onCraftTool('coat')}
                      disabled={tools.hasFurCoat}
                    >
                      <strong>{tools.hasFurCoat ? '[COAT] FUR COAT [OK]' : '[COAT] WARM FUR COAT'}</strong>
                      <span style={hudStyles.craftCostText}>
                        {tools.hasFurCoat ? 'BLOCKS TUNDRA COLD' : 'COST: 4 FUR, 2W'}
                      </span>
                    </button>

                    <button
                      style={{ ...hudStyles.craftCardBtn, opacity: tools.hasTorch ? 0.55 : 1 }}
                      onClick={() => onCraftTool('torch')}
                      disabled={tools.hasTorch}
                    >
                      <strong>{tools.hasTorch ? '[LITE] TORCH [OK]' : '[LITE] TORCH'}</strong>
                      <span style={hudStyles.craftCostText}>
                        {tools.hasTorch ? 'WARMTH + TUNNEL LIGHT' : 'COST: 4W'}
                      </span>
                    </button>

                    <button
                      style={{
                        ...hudStyles.craftCardBtn,
                        borderColor: '#facc15',
                        backgroundColor: '#1e1b4b',
                      }}
                      onClick={onSignalRescue}
                    >
                      <strong style={{ color: '#facc15' }}>[!] SIGNAL BEACON</strong>
                      <span style={hudStyles.craftCostText}>WIN: 20W, 10S, 2C</span>
                    </button>
                  </div>
                </div>

                <div style={hudStyles.sectionBlock}>
                  <span style={hudStyles.sectionTitle}>&gt; FREE-BUILD STRUCTURES (PLACE ANYWHERE)</span>
                  <div style={hudStyles.craftGridModal}>
                    <button style={hudStyles.craftCardBtn} onClick={() => onStartFreeBuild('campfire')}>
                      <strong>[PLACE] CAMPFIRE</strong>
                      <span style={hudStyles.craftCostText}>COST: 5W, 2S (COOK &amp; WARM)</span>
                    </button>

                    <button style={hudStyles.craftCardBtn} onClick={() => onStartFreeBuild('chest')}>
                      <strong>[PLACE] STORAGE CHEST</strong>
                      <span style={hudStyles.craftCostText}>COST: 6W, 2S (STORE LOOT)</span>
                    </button>

                    <button style={hudStyles.craftCardBtn} onClick={() => onStartFreeBuild('shelter')}>
                      <strong>[PLACE] WOOD CABIN</strong>
                      <span style={hudStyles.craftCostText}>COST: 10W, 5S (SHELTER)</span>
                    </button>

                    <button style={hudStyles.craftCardBtn} onClick={() => onStartFreeBuild('purifier')}>
                      <strong>[PLACE] WATER PURIFIER</strong>
                      <span style={hudStyles.craftCostText}>COST: 8W, 8S (+RAIN H2O)</span>
                    </button>
                  </div>
                </div>

                <button style={hudStyles.backToBagBtn} onClick={() => setMenuTab('inventory')}>
                  &lt;&lt; BACK TO BACKPACK &amp; GEAR
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* סרגל פעולות תחתון מפוקסל */}
      {!isGameOver && !isWon && !isMenuOpen && !activeChest && (
        <div style={hudStyles.hudBottomCenter}>
          <div style={hudStyles.hudCardHorizontal}>
            <button
              style={{ ...hudStyles.actionBtn, backgroundColor: '#7f1d1d', borderColor: '#ef4444', color: '#fecaca' }}
              onClick={onPerformAttack}
            >
              [Q] HUNT
            </button>
            {nearLitCampfire && (
              <button
                style={{ ...hudStyles.actionBtn, backgroundColor: '#9a3412', borderColor: '#fb923c', color: '#ffedd5' }}
                onClick={onCookRawMeat}
              >
                [COOK] MEAT ({resources.rawMeat})
              </button>
            )}
            <button
              style={{ ...hudStyles.actionBtn, backgroundColor: '#1e293b', borderColor: '#facc15', color: '#facc15' }}
              onClick={() => {
                setMenuTab('inventory');
                setIsMenuOpen(true);
              }}
            >
              [+] BAG [TAB]
            </button>
            <button
              style={{ ...hudStyles.actionBtn, backgroundColor: '#1d4ed8', borderColor: '#60a5fa' }}
              onClick={onNextDay}
            >
              [ZZZ] SLEEP
            </button>
          </div>
        </div>
      )}

      {/* מסך ניצחון / הפסד מפוקסל */}
      {(isGameOver || isWon) && (
        <div style={hudStyles.modalOverlay}>
          <div style={{ ...hudStyles.modalCard, borderColor: isWon ? '#22c55e' : '#ef4444' }}>
            <h2 style={{ margin: '0 0 10px', letterSpacing: '1px' }}>
              {isWon ? '*** RESCUED! YOU WON! ***' : 'XXX YOU PERISHED XXX'}
            </h2>
            <p style={{ fontSize: '13px', color: '#cbd5e1' }}>
              {isWon
                ? 'Your Crystal Signal Beacon guided a rescue ship to the island!'
                : 'The wild island claimed another survivor.'}
            </p>
            <button style={hudStyles.resetBtn} onClick={onResetGame}>
              [&gt;] PLAY AGAIN
            </button>
          </div>
        </div>
      )}

      {/* יומן אירועים מפוקסל בפינה השמאלית-תחתונה */}
      <div style={hudStyles.hudBottomLeft}>
        <div style={hudStyles.logCard}>
          <span style={hudStyles.hudTitle}>&gt; ADVENTURE LOG</span>
          <ul style={hudStyles.logList}>
            {log.map((item, index) => (
              <li key={index}>&gt; {item}</li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
};

const hudStyles: { [key: string]: React.CSSProperties } = {
  minimapContainer: {
    position: 'absolute',
    top: '16px',
    left: '16px',
    zIndex: 30,
    backgroundColor: '#0f172a',
    padding: '8px',
    border: '4px solid #eab308',
    clipPath: PIXEL_CLIP_LG,
    boxShadow: 'inset 0 0 0 2px #451a03',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  minimapFrame: {
    border: '2px solid #475569',
    padding: '2px',
    backgroundColor: '#020617',
  },
  minimapCanvas: {
    display: 'block',
    imageRendering: 'pixelated',
  },
  minimapLabel: {
    fontSize: '10px',
    fontWeight: 'bold',
    color: '#facc15',
    marginTop: '6px',
    letterSpacing: '0.5px',
  },
  minimapSub: {
    fontSize: '9px',
    color: '#94a3b8',
    marginTop: '3px',
  },
  placingBanner: {
    position: 'absolute',
    top: '16px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 40,
    backgroundColor: '#0f172a',
    border: '4px solid #22c55e',
    clipPath: PIXEL_CLIP_SM,
    padding: '8px 16px',
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    color: '#4ade80',
    fontSize: '12px',
  },
  cancelBuildBtn: {
    backgroundColor: '#7f1d1d',
    color: '#fecaca',
    border: '2px solid #ef4444',
    padding: '3px 8px',
    fontFamily: '"Courier New", Courier, monospace',
    fontWeight: 'bold',
    fontSize: '11px',
    cursor: 'pointer',
  },
  worldBtn: {
    position: 'absolute',
    transform: 'translate(-50%, -100%)',
    padding: '6px 12px',
    backgroundColor: '#0f172a',
    color: '#fbbf24',
    border: '3px solid #fbbf24',
    clipPath: PIXEL_CLIP_SM,
    fontSize: '12px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
    zIndex: 15,
    whiteSpace: 'nowrap',
    boxShadow: 'inset 0 -3px 0 #78350f',
  },
  hudTopLeft: {
    position: 'absolute',
    top: '204px',
    left: '16px',
    zIndex: 20,
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    width: '236px',
  },
  hudTopRight: {
    position: 'absolute',
    top: '16px',
    right: '16px',
    zIndex: 20,
  },
  tabBagBtn: {
    padding: '10px 16px',
    backgroundColor: '#0f172a',
    color: '#facc15',
    border: '4px solid #facc15',
    clipPath: PIXEL_CLIP_SM,
    fontSize: '13px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
    boxShadow: 'inset 0 -4px 0 #78350f',
    letterSpacing: '0.5px',
  },
  hudBottomLeft: {
    position: 'absolute',
    bottom: '16px',
    left: '16px',
    zIndex: 20,
  },
  hudBottomCenter: {
    position: 'absolute',
    bottom: '16px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 20,
  },
  hudCard: {
    backgroundColor: '#0f172a',
    padding: '8px 12px',
    border: '4px solid #475569',
    clipPath: PIXEL_CLIP_LG,
    boxShadow: 'inset 0 0 0 2px #1e293b',
    color: '#f8fafc',
  },
  hudCardHorizontal: {
    backgroundColor: '#0f172a',
    padding: '8px 12px',
    border: '4px solid #475569',
    clipPath: PIXEL_CLIP_LG,
    boxShadow: 'inset 0 0 0 2px #1e293b',
    display: 'flex',
    gap: '8px',
  },
  hudTitle: {
    display: 'block',
    fontSize: '11px',
    fontWeight: 'bold',
    color: '#fbbf24',
    letterSpacing: '0.5px',
  },
  hudSubtitle: {
    display: 'block',
    fontSize: '11px',
    color: '#cbd5e1',
    marginTop: '4px',
  },
  muteBtn: {
    backgroundColor: '#1e293b',
    border: '2px solid #64748b',
    color: '#facc15',
    cursor: 'pointer',
    fontSize: '9px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    padding: '2px 5px',
  },
  hudStatsGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '6px',
  },
  statBox: {
    backgroundColor: '#0f172a',
    padding: '6px 8px',
    border: '3px solid #475569',
    clipPath: PIXEL_CLIP_SM,
    boxShadow: 'inset 0 0 0 2px #1e293b',
    fontSize: '10px',
    color: '#cbd5e1',
  },
  tempCard: {
    backgroundColor: '#0f172a',
    padding: '6px 10px',
    border: '3px solid #475569',
    clipPath: PIXEL_CLIP_SM,
    boxShadow: 'inset 0 0 0 2px #1e293b',
    color: '#cbd5e1',
  },
  barTrack: {
    width: '100%',
    height: '6px',
    backgroundColor: '#1e293b',
    border: '1px solid #334155',
  },
  actionBtnSm: {
    flex: 1,
    padding: '8px 10px',
    backgroundColor: '#1e293b',
    color: '#38bdf8',
    border: '3px solid #38bdf8',
    clipPath: PIXEL_CLIP_SM,
    boxShadow: 'inset 0 -3px 0 #0369a1',
    fontSize: '11px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
  },
  actionBtn: {
    padding: '8px 12px',
    backgroundColor: '#334155',
    color: '#fff',
    border: '3px solid #64748b',
    clipPath: PIXEL_CLIP_SM,
    boxShadow: 'inset 0 -3px 0 #0f172a',
    fontSize: '12px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  logCard: {
    backgroundColor: '#0f172a',
    padding: '10px 14px',
    border: '4px solid #475569',
    clipPath: PIXEL_CLIP_LG,
    boxShadow: 'inset 0 0 0 2px #1e293b',
    maxWidth: '330px',
  },
  logList: {
    listStyle: 'none',
    padding: 0,
    margin: '6px 0 0',
    fontSize: '11px',
    color: '#cbd5e1',
    lineHeight: '1.4',
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    backgroundColor: 'rgba(2, 6, 23, 0.82)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 60,
  },
  tabModalCard: {
    backgroundColor: '#0f172a',
    border: '4px solid #facc15',
    clipPath: PIXEL_CLIP_LG,
    width: '560px',
    maxWidth: '94vw',
    maxHeight: '90vh',
    overflowY: 'auto',
    boxShadow: 'inset 0 0 0 4px #1e293b',
    color: '#f8fafc',
  },
  tabHeaderRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    padding: '10px 14px',
    borderBottom: '4px solid #334155',
  },
  tabNavGroup: {
    display: 'flex',
    gap: '8px',
  },
  tabSwitchBtn: {
    padding: '7px 14px',
    backgroundColor: '#0f172a',
    color: '#94a3b8',
    border: '3px solid #475569',
    clipPath: PIXEL_CLIP_SM,
    fontSize: '12px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
  },
  tabSwitchBtnActive: {
    backgroundColor: '#facc15',
    color: '#0f172a',
    borderColor: '#fef08a',
    boxShadow: 'inset 0 -3px 0 #b45309',
  },
  closeModalBtn: {
    padding: '6px 10px',
    backgroundColor: '#7f1d1d',
    color: '#fecaca',
    border: '3px solid #ef4444',
    clipPath: PIXEL_CLIP_SM,
    fontSize: '11px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
  },
  tabBody: {
    padding: '14px 18px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  sectionBlock: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  sectionTitle: {
    fontSize: '12px',
    fontWeight: 'bold',
    color: '#facc15',
    letterSpacing: '1px',
  },
  gearGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '6px',
  },
  gearSlot: {
    backgroundColor: '#1e293b',
    border: '3px solid #475569',
    clipPath: PIXEL_CLIP_SM,
    padding: '7px 10px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '11px',
  },
  gearLabel: {
    color: '#94a3b8',
  },
  gearVal: {
    color: '#e2e8f0',
  },
  resourcesGridModal: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '6px',
  },
  resSlot: {
    backgroundColor: '#1e293b',
    border: '3px solid #334155',
    clipPath: PIXEL_CLIP_SM,
    padding: '7px 10px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '11px',
    color: '#f1f5f9',
  },
  chestRow: {
    backgroundColor: '#1e293b',
    border: '2px solid #475569',
    padding: '6px 8px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  miniTransferBtn: {
    backgroundColor: '#0f172a',
    color: '#facc15',
    border: '2px solid #facc15',
    padding: '2px 6px',
    fontFamily: '"Courier New", Courier, monospace',
    fontWeight: 'bold',
    fontSize: '11px',
    cursor: 'pointer',
  },
  modalQuickActions: {
    display: 'flex',
    gap: '10px',
    marginTop: '4px',
  },
  goToCraftingBtn: {
    marginTop: '4px',
    padding: '11px 16px',
    backgroundColor: '#facc15',
    color: '#0f172a',
    border: '4px solid #fef9c3',
    clipPath: PIXEL_CLIP_SM,
    fontSize: '14px',
    fontWeight: '900',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
    boxShadow: 'inset 0 -4px 0 #b45309',
    letterSpacing: '1px',
  },
  backToBagBtn: {
    marginTop: '4px',
    padding: '9px 14px',
    backgroundColor: '#1e293b',
    color: '#e2e8f0',
    border: '3px solid #64748b',
    clipPath: PIXEL_CLIP_SM,
    boxShadow: 'inset 0 -3px 0 #0f172a',
    fontSize: '12px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
  },
  craftResBar: {
    display: 'flex',
    justifyContent: 'space-around',
    backgroundColor: '#1e293b',
    border: '3px solid #334155',
    clipPath: PIXEL_CLIP_SM,
    padding: '7px',
    fontSize: '12px',
    fontWeight: 'bold',
  },
  craftGridModal: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '6px',
  },
  craftCardBtn: {
    backgroundColor: '#1e293b',
    border: '3px solid #64748b',
    clipPath: PIXEL_CLIP_SM,
    boxShadow: 'inset 0 -3px 0 #0f172a',
    padding: '8px 10px',
    textAlign: 'left',
    color: '#f8fafc',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column',
    gap: '3px',
    fontSize: '11px',
  },
  craftCostText: {
    fontSize: '10px',
    color: '#94a3b8',
  },
  modalCard: {
    backgroundColor: '#0f172a',
    padding: '24px 32px',
    border: '4px solid',
    clipPath: PIXEL_CLIP_LG,
    boxShadow: 'inset 0 0 0 4px #1e293b',
    textAlign: 'center',
    color: '#fff',
  },
  resetBtn: {
    marginTop: '16px',
    padding: '10px 24px',
    backgroundColor: '#eab308',
    color: '#0f172a',
    border: '3px solid #fef08a',
    clipPath: PIXEL_CLIP_SM,
    boxShadow: 'inset 0 -3px 0 #854d0e',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
  },
};