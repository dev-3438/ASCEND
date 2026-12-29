import Svg, { Circle, Line, Path, Polygon } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';

interface AscendEmblemProps {
  size?: number;
  /** Defaults to theme primary / cyan. Pass explicit colours on splash/native surfaces. */
  primary?: string;
  accent?: string;
}

/**
 * ASCEND geometric emblem: an ascending "A" ascent inside nested diamonds,
 * with node points at the cardinal vertices. Drawn as vector so it stays
 * crisp at splash, header, and avatar sizes.
 */
export function AscendEmblem({ size = 96, primary, accent }: AscendEmblemProps) {
  const { theme } = useTheme();
  const main = primary ?? theme.colors.primary;
  const sub = accent ?? theme.colors.accentCyan;

  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Polygon
        points="60,7 113,60 60,113 7,60"
        fill="none"
        stroke={main}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <Polygon
        points="60,26 94,60 60,94 26,60"
        fill="none"
        stroke={sub}
        strokeWidth={1.4}
        opacity={0.45}
        strokeLinejoin="round"
      />
      <Path
        d="M35 87 60 35l25 52"
        fill="none"
        stroke={main}
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line x1="46" y1="70" x2="74" y2="70" stroke={sub} strokeWidth={5} strokeLinecap="round" />
      <Circle cx="60" cy="7" r="4" fill={sub} />
      <Circle cx="113" cy="60" r="3" fill={main} />
      <Circle cx="7" cy="60" r="3" fill={main} />
    </Svg>
  );
}
