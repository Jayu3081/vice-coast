import { Play } from 'lucide-react';
import { JAYU_YOUTUBE_URL } from '../types';

export function JayuBadge() {
  return (
    <a
      id="jayu-gaming-link"
      href={JAYU_YOUTUBE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="jayu-badge"
      title="Visit JAYU GAMING on YouTube"
    >
      <span className="jayu-badge__icon">
        <Play size={10} fill="currentColor" strokeWidth={0} />
      </span>
      <span>JAYU GAMING</span>
    </a>
  );
}
