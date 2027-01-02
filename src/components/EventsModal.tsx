import { Flag, Play, Timer, Trophy, X, Zap } from 'lucide-react';
import { RACE_EVENTS } from '../game/raceSystem';
import type { ProgressionState, RaceId } from '../types';

interface Props {
  progression: ProgressionState;
  onStartRace: (id: RaceId) => void;
  onClose: () => void;
}

export function EventsModal({ progression, onStartRace, onClose }: Props) {
  return (
    <div className="vc-modal-backdrop" id="events-modal">
      <div className="vc-events-card">
        <div className="vc-events-head">
          <div>
            <div className="vc-panel-label" style={{ marginBottom: 2 }}>VICE COAST UNDERGROUND</div>
            <div className="vc-garage-title">RACES & CHALLENGES</div>
          </div>
          <button id="events-close-btn" className="vc-garage-close" onClick={onClose}>
            <X size={15} /> CLOSE
          </button>
        </div>

        <div className="vc-events-grid">
          {RACE_EVENTS.map((ev) => {
            const bestT = progression.bestTimes[ev.id];
            const bestD = progression.bestDrift[ev.id];
            const Icon = ev.mode === 'drift' ? Zap : ev.mode === 'timetrial' ? Timer : Flag;
            return (
              <div key={ev.id} className="vc-event-item" style={{ borderLeftColor: ev.color }}>
                <div className="vc-event-meta">
                  <span className="vc-event-mode" style={{ color: ev.color }}>
                    <Icon size={11} /> {ev.mode.toUpperCase()}
                  </span>
                  <span className="vc-event-reward">
                    <Trophy size={11} /> ${ev.rewardCash.toLocaleString()}
                  </span>
                </div>
                <div className="vc-event-name">{ev.name}</div>
                <div className="vc-event-desc">{ev.description}</div>
                <div className="vc-event-foot">
                  <span className="vc-opt-desc">
                    {ev.mode === 'drift'
                      ? bestD
                        ? `BEST: ${bestD.toLocaleString()} PTS`
                        : `TARGET: ${ev.targetDriftPts?.toLocaleString()} PTS`
                      : bestT
                      ? `BEST: ${bestT}s`
                      : ev.goldTimeSec
                      ? `GOLD: ${ev.goldTimeSec}s`
                      : `${ev.rivalsCount} AI RIVALS`}
                  </span>
                  <button
                    id={`start-race-${ev.id}`}
                    className="vc-event-play"
                    onClick={() => onStartRace(ev.id)}
                  >
                    <Play size={11} /> START
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
