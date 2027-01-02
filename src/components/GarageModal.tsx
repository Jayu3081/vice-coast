import { useState } from 'react';
import { Car, Check, Lock, Palette, ShieldAlert, Volume2, Wrench, X } from 'lucide-react';
import {
  BODYKIT_OPTIONS,
  CALIPER_SWATCHES,
  CAR_CATALOG,
  CAR_MAP,
  createDefaultCustomization,
  getEffectiveStats,
  PENDING_BRAND_SLOTS,
  SHOWROOM_BRANDS,
  SPOILER_OPTIONS,
  UPGRADE_DEFS,
  WHEEL_FINISHES,
} from '../game/carCatalog';
import {
  CAR_PAINT_PRESETS,
  type CarBrand,
  type CarCustomization,
  type CarId,
  type ProgressionState,
  type UpgradeKey,
  type VehicleDamageState,
} from '../types';

interface Props {
  progression: ProgressionState;
  previewCarId: CarId;
  damage: VehicleDamageState;
  onClose: () => void;
  onPreviewCar: (id: CarId) => void;
  onBuyCar: (id: CarId) => void;
  onCustomize: (patch: Partial<CarCustomization>) => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onRepairCar: () => void;
  onRevEngine: (active: boolean) => void;
  onPreviewBrandAudio?: (profileId: string) => void;
}

type GarageTab = 'cars' | 'style' | 'tuning';
type BrandFilter = 'all' | CarBrand;

function StatBar({ label, value, max = 100, suffix = '' }: { label: string; value: number; max?: number; suffix?: string }) {
  return (
    <div className="vc-stat-line">
      <span>{label}</span>
      <div className="vc-stat-track">
        <div className="vc-stat-fill" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
      </div>
      <span className="vc-stat-num">
        {value}
        {suffix}
      </span>
    </div>
  );
}

export function GarageModal({
  progression,
  previewCarId,
  damage,
  onClose,
  onPreviewCar,
  onBuyCar,
  onCustomize,
  onBuyUpgrade,
  onRepairCar,
  onRevEngine,
  onPreviewBrandAudio,
}: Props) {
  const [tab, setTab] = useState<GarageTab>('cars');
  const [brandFilter, setBrandFilter] = useState<BrandFilter>('all');
  const spec = CAR_MAP[previewCarId];
  const custom = progression.customizations[previewCarId] || createDefaultCustomization(previewCarId);
  const owned = progression.ownedCars.includes(previewCarId);
  const locked = progression.level < spec.unlockLevel;
  const stats = getEffectiveStats(spec, custom);
  const filteredCars = brandFilter === 'all' ? CAR_CATALOG : CAR_CATALOG.filter((c) => c.brand === brandFilter);
  const pendingSlots =
    brandFilter === 'all'
      ? PENDING_BRAND_SLOTS
      : PENDING_BRAND_SLOTS.filter((s) => s.brand === brandFilter);

  return (
    <div className="vc-garage-overlay" id="garage-showroom-ui">
      {/* Left Panel: Showroom Controls */}
      <div className="vc-garage-panel vc-garage-left">
        <div className="vc-garage-head">
          <div>
            <div className="vc-panel-label" style={{ marginBottom: 2 }}>VICE COAST SHOWROOM</div>
            <div className="vc-garage-title">HYPERCAR VAULT</div>
          </div>
          <div className="vc-garage-cash">
            <span className="vc-cash-val">${progression.money.toLocaleString()}</span>
            <span className="vc-lv-badge">LV {progression.level}</span>
          </div>
        </div>

        <div className="vc-garage-tabs">
          <button id="gtab-cars" className={`vc-gtab ${tab === 'cars' ? 'active' : ''}`} onClick={() => setTab('cars')}>
            <Car size={12} /> CARS
          </button>
          <button id="gtab-style" className={`vc-gtab ${tab === 'style' ? 'active' : ''}`} onClick={() => setTab('style')}>
            <Palette size={12} /> STYLE
          </button>
          <button id="gtab-tuning" className={`vc-gtab ${tab === 'tuning' ? 'active' : ''}`} onClick={() => setTab('tuning')}>
            <Wrench size={12} /> TUNING
          </button>
        </div>

        <div className="vc-garage-scroll">
          {tab === 'cars' && (
            <div className="vc-car-list">
              <div className="vc-brand-pills" role="group" aria-label="Brand Filter">
                {SHOWROOM_BRANDS.map((b) => (
                  <button
                    key={b.id}
                    id={`gbrand-${b.id}`}
                    className={`vc-brand-pill ${brandFilter === b.id ? 'active' : ''}`}
                    onClick={() => setBrandFilter(b.id)}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              {filteredCars.map((c) => {
                const isOwned = progression.ownedCars.includes(c.id);
                const isSelected = progression.selectedCarId === c.id;
                const isActive = previewCarId === c.id;
                const isLocked = progression.level < c.unlockLevel;
                return (
                  <button
                    key={c.id}
                    id={`gcar-${c.id}`}
                    className={`vc-car-card ${isActive ? 'active' : ''}`}
                    onClick={() => onPreviewCar(c.id)}
                  >
                    <div className="vc-car-card-top">
                      <div>
                        <div className="vc-car-brand-tag">{c.brand.toUpperCase()}</div>
                        <div className="vc-car-name">{c.name}</div>
                        <div className="vc-car-sub">
                          {c.engineConfigLabel} • {c.category}
                        </div>
                      </div>
                      <div className={`vc-car-badge ${isSelected ? 'owned' : isOwned ? 'owned' : isLocked ? 'locked' : 'buy'}`}>
                        {isSelected ? <><Check size={10} /> ACTIVE</> : isOwned ? 'OWNED' : isLocked ? <><Lock size={10} /> LV {c.unlockLevel}</> : `$${(c.price / 1000).toFixed(0)}k`}
                      </div>
                    </div>
                  </button>
                );
              })}
              {pendingSlots.map((slot) => (
                <div key={slot.brand} id={`gslot-${slot.brand}`} className="vc-slot-card">
                  <div className="vc-car-brand-tag" style={{ color: '#38bdf8' }}>
                    {slot.brand.toUpperCase()} • REAL AUDIO LIVE • GLB SLOT READY
                  </div>
                  <div className="vc-car-name" style={{ fontSize: 12 }}>{slot.plannedName}</div>
                  <div className="vc-car-sub" style={{ marginTop: 2 }}>{slot.engineLabel}</div>
                  <div className="vc-slot-note">{slot.note}</div>
                  {onPreviewBrandAudio && (
                    <button
                      id={`gpreview-audio-${slot.brand}`}
                      className="vc-rev-btn"
                      style={{ marginTop: 8, padding: '6px 10px', fontSize: 9.5 }}
                      onClick={() => onPreviewBrandAudio(slot.audioProfileId)}
                    >
                      <Volume2 size={12} />
                      <span>HEAR REAL {slot.brand.toUpperCase()} ENGINE</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'style' && (
            <div className="vc-style-grid">
              <div className="vc-section-label">METALLIC PAINT</div>
              <div className="vc-swatch-row">
                {CAR_PAINT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    id={`gpaint-${p.id}`}
                    className={`vc-swatch-lg ${custom.paintId === p.id ? 'active' : ''}`}
                    style={{ background: p.hex }}
                    title={p.name}
                    onClick={() => onCustomize({ paintId: p.id })}
                  />
                ))}
              </div>

              <div className="vc-section-label">BRAKE CALIPERS</div>
              <div className="vc-swatch-row">
                {CALIPER_SWATCHES.map((hx) => (
                  <button
                    key={hx}
                    className={`vc-swatch-lg ${custom.caliperHex === hx ? 'active' : ''}`}
                    style={{ background: hx }}
                    onClick={() => onCustomize({ caliperHex: hx })}
                  />
                ))}
              </div>

              <div className="vc-section-label">WHEEL FINISH</div>
              <div className="vc-option-list">
                {WHEEL_FINISHES.map((w) => (
                  <button
                    key={w.id}
                    id={`gwheel-${w.id}`}
                    className={`vc-opt-btn ${custom.wheelFinish === w.id ? 'active' : ''}`}
                    onClick={() => onCustomize({ wheelFinish: w.id })}
                  >
                    <span className="vc-opt-dot" style={{ background: w.hex }} />
                    <span>{w.name}</span>
                    <span className="vc-opt-price">{w.price === 0 ? 'FREE' : `$${w.price.toLocaleString()}`}</span>
                  </button>
                ))}
              </div>

              <div className="vc-section-label">REAR SPOILER</div>
              <div className="vc-option-list">
                {SPOILER_OPTIONS.map((sp) => (
                  <button
                    key={sp.id}
                    id={`gspoiler-${sp.id}`}
                    className={`vc-opt-btn ${custom.spoiler === sp.id ? 'active' : ''}`}
                    onClick={() => onCustomize({ spoiler: sp.id })}
                  >
                    <div>
                      <div>{sp.name}</div>
                      <div className="vc-opt-desc">{sp.desc}</div>
                    </div>
                    <span className="vc-opt-price">{sp.price === 0 ? 'STOCK' : `$${sp.price.toLocaleString()}`}</span>
                  </button>
                ))}
              </div>

              <div className="vc-section-label">BODY KIT & AERO</div>
              <div className="vc-option-list">
                {BODYKIT_OPTIONS.map((bk) => (
                  <button
                    key={bk.id}
                    id={`gkit-${bk.id}`}
                    className={`vc-opt-btn ${custom.bodyKit === bk.id ? 'active' : ''}`}
                    onClick={() => onCustomize({ bodyKit: bk.id })}
                  >
                    <div>
                      <div>{bk.name}</div>
                      <div className="vc-opt-desc">{bk.desc}</div>
                    </div>
                    <span className="vc-opt-price">{bk.price === 0 ? 'STOCK' : `$${bk.price.toLocaleString()}`}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'tuning' && (
            <div className="vc-option-list">
              {UPGRADE_DEFS.map((u) => {
                const lv = custom.upgrades[u.key];
                const maxed = lv >= 3;
                const cost = maxed ? 0 : u.costs[lv];
                return (
                  <div key={u.key} className="vc-upg-row">
                    <div>
                      <div className="vc-upg-name">
                        {u.name} <span className="vc-upg-lv">LV {lv}/3</span>
                      </div>
                      <div className="vc-opt-desc">{u.desc}</div>
                      <div className="vc-upg-pips">
                        {[0, 1, 2].map((idx) => (
                          <span key={idx} className={`vc-pip ${idx < lv ? 'on' : ''}`} />
                        ))}
                      </div>
                    </div>
                    <button
                      id={`gupg-${u.key}`}
                      className="vc-upg-buy"
                      disabled={!owned || maxed || progression.money < cost}
                      onClick={() => onBuyUpgrade(u.key)}
                    >
                      {maxed ? 'MAX' : `$${(cost / 1000).toFixed(0)}k`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Panel: Selected Vehicle Specs & Action */}
      <div className="vc-garage-panel vc-garage-right">
        <button id="garage-close-btn" className="vc-garage-close" onClick={onClose} title="Exit Garage (G)">
          <X size={16} /> DRIVE
        </button>

        <div className="vc-panel-label" style={{ marginTop: 12 }}>{spec.category} • {spec.engineConfigLabel}</div>
        <div className="vc-spec-title">{spec.name}</div>
        <div className="vc-spec-sub">{spec.inspiredBy} • {spec.weightKg} kg</div>

        <button
          id="garage-rev-btn"
          className="vc-rev-btn"
          onPointerDown={() => onRevEngine(true)}
          onPointerUp={() => onRevEngine(false)}
          onPointerLeave={() => onRevEngine(false)}
          onPointerCancel={() => onRevEngine(false)}
        >
          <Volume2 size={14} />
          <span>HOLD TO REV ENGINE</span>
        </button>
        <div className="vc-audio-source-note">{spec.audioSourceLabel}</div>

        <div className="vc-spec-bars">
          <StatBar label="TOP SPD" value={stats.topSpeedKmh} max={430} suffix=" km/h" />
          <StatBar label="ACCEL" value={stats.accel} />
          <StatBar label="HANDLING" value={stats.handling} />
          <StatBar label="BRAKING" value={stats.braking} />
          <StatBar label="DRIFT" value={stats.drift} />
        </div>

        <div className="vc-garage-credit">{spec.licenseCredit}</div>

        {/* Vehicle Damage Status & Repair Button */}
        <div className={`vc-repair-box ${damage.overall < 100 ? 'damaged' : ''}`} id="garage-damage-panel">
          <div className="vc-repair-head">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <ShieldAlert size={12} color={damage.overall < 100 ? '#f87171' : '#4ade80'} />
              INTEGRITY {damage.overall}%
            </span>
            <span className="vc-repair-zones">
              F:{damage.front} R:{damage.rear} E:{damage.engine} S:{damage.suspension}
            </span>
          </div>
          {(damage.brokenHeadlightLeft || damage.brokenHeadlightRight || damage.brokenTaillightLeft || damage.brokenTaillightRight || damage.windshieldCrack > 0) && (
            <div className="vc-repair-issues">
              {damage.brokenHeadlightLeft || damage.brokenHeadlightRight ? 'Headlight Broken • ' : ''}
              {damage.brokenTaillightLeft || damage.brokenTaillightRight ? 'Taillight Broken • ' : ''}
              {damage.windshieldCrack > 0 ? `Glass Crack Lv.${damage.windshieldCrack}` : ''}
            </div>
          )}
          <button
            id="garage-repair-btn"
            className="vc-repair-btn"
            disabled={damage.overall >= 100 && damage.repairCost === 0}
            onClick={onRepairCar}
          >
            <Wrench size={12} />
            {damage.repairCost > 0
              ? `REPAIR VEHICLE ($${damage.repairCost.toLocaleString()})`
              : 'VEHICLE PRISTINE (100%)'}
          </button>
        </div>

        {!owned ? (
          <button
            id="garage-buy-car-btn"
            className="vc-enter-btn"
            style={{ marginTop: 12 }}
            disabled={locked || progression.money < spec.price}
            onClick={() => onBuyCar(spec.id)}
          >
            {locked ? `LOCKED — LEVEL ${spec.unlockLevel}` : `BUY FOR $${spec.price.toLocaleString()}`}
          </button>
        ) : (
          <button
            id="garage-drive-car-btn"
            className="vc-enter-btn"
            style={{ marginTop: 12 }}
            onClick={onClose}
          >
            DRIVE {spec.name.split(' ')[0].toUpperCase()}
          </button>
        )}
      </div>

      <div className="vc-garage-hint">Drag turntable to inspect 360° • Press <kbd>G</kbd> to return to city</div>
    </div>
  );
}
