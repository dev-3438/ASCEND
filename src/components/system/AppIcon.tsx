import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

export type AppIconName =
  | 'home'
  | 'chart'
  | 'target'
  | 'trophy'
  | 'user'
  | 'book'
  | 'code'
  | 'gate'
  | 'medal'
  | 'chevronRight'
  | 'chevronLeft'
  | 'check'
  | 'lock'
  | 'clock'
  | 'sun'
  | 'moon'
  | 'device'
  | 'zap'
  | 'info'
  | 'settings'
  | 'bell'
  | 'plus'
  | 'x';

interface AppIconProps {
  name: AppIconName;
  size?: number;
  color: string;
  strokeWidth?: number;
}

/**
 * Hand-drawn stroke icon set (24x24 grid) rendered with react-native-svg.
 * Keeps the tab bar/palette consistent without an icon-font dependency.
 */
export function AppIcon({ name, size = 24, color, strokeWidth = 1.8 }: AppIconProps) {
  const common = {
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none' as const,
  };

  const content = (() => {
    switch (name) {
      case 'home':
        return <Path {...common} d="M4 11 12 4l8 7v9h-6v-6h-4v6H4z" />;
      case 'chart':
        return (
          <>
            <Path {...common} d="M4 20h16" />
            <Line {...common} x1="7" y1="20" x2="7" y2="12" />
            <Line {...common} x1="12" y1="20" x2="12" y2="5" />
            <Line {...common} x1="17" y1="20" x2="17" y2="9" />
          </>
        );
      case 'target':
        return (
          <>
            <Circle cx="12" cy="12" r="8.5" {...common} />
            <Circle cx="12" cy="12" r="4.5" {...common} />
            <Circle cx="12" cy="12" r="1" fill={color} stroke={color} />
          </>
        );
      case 'trophy':
        return (
          <>
            <Path {...common} d="M8 4h8v4.5a4 4 0 0 1-8 0z" />
            <Path {...common} d="M8 5H5a3 3 0 0 0 3 4M16 5h3a3 3 0 0 1-3 4" />
            <Path {...common} d="M12 12.5V16M8.5 20h7M12 16l-1.5 4h3z" />
          </>
        );
      case 'user':
        return (
          <>
            <Circle cx="12" cy="8" r="3.6" {...common} />
            <Path {...common} d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4" />
          </>
        );
      case 'book':
        return (
          <Path
            {...common}
            d="M12 6.2C10 4.6 7.4 4 4 4v14.4c3.4 0 6 .6 8 2.2 2-1.6 4.6-2.2 8-2.2V4c-3.4 0-6 .6-8 2.2zm0 0v14.4"
          />
        );
      case 'code':
        return (
          <>
            <Path {...common} d="M8 7 3.5 12 8 17M16 7l4.5 5L16 17" />
            <Path {...common} d="M13.2 4.5 10.8 19.5" />
          </>
        );
      case 'gate':
        return (
          <>
            <Path {...common} d="M5 20V11a7 7 0 0 1 14 0v9" />
            <Path {...common} d="M3 20h18M12 4v16" />
          </>
        );
      case 'medal':
        return (
          <>
            <Circle cx="12" cy="14.5" r="4.6" {...common} />
            <Path {...common} d="M9.4 10.6 6.5 4h3.7L12 8l1.8-4h3.7l-2.9 6.6" />
          </>
        );
      case 'chevronRight':
        return <Path {...common} d="m9 5 7 7-7 7" />;
      case 'chevronLeft':
        return <Path {...common} d="m15 5-7 7 7 7" />;
      case 'check':
        return <Path {...common} d="m4.5 12.5 5 5 10-11" strokeWidth={strokeWidth + 0.4} />;
      case 'lock':
        return (
          <>
            <Rect x="5" y="11" width="14" height="9" rx="2" {...common} />
            <Path {...common} d="M8 11V8a4 4 0 0 1 8 0v3" />
            <Circle cx="12" cy="15.5" r="1" fill={color} stroke={color} />
          </>
        );
      case 'clock':
        return (
          <>
            <Circle cx="12" cy="12" r="8.5" {...common} />
            <Path {...common} d="M12 7.5V12l3 2" />
          </>
        );
      case 'bell':
        return (
          <>
            <Path {...common} d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z" />
            <Path {...common} d="M10 21a2.2 2.2 0 0 0 4 0" />
          </>
        );
      case 'plus':
        return <Path {...common} d="M12 4v16M4 12h16" />;
      case 'x':
        return <Path {...common} d="M6 6l12 12M18 6 6 18" />;
      case 'sun':
        return (
          <>
            <Circle cx="12" cy="12" r="4" {...common} />
            <Path {...common} d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
          </>
        );
      case 'moon':
        return <Path {...common} d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />;
      case 'device':
        return (
          <>
            <Rect x="7" y="2.8" width="10" height="18.4" rx="2.2" {...common} />
            <Path {...common} d="M11 18.4h2" />
          </>
        );
      case 'zap':
        return <Path {...common} d="M13 2.8 4.8 13.5h5.7L9.4 21.2l8.2-10.7h-5.7z" />;
      case 'info':
        return (
          <>
            <Circle cx="12" cy="12" r="8.5" {...common} />
            <Path {...common} d="M12 11v5" />
            <Circle cx="12" cy="8" r="0.9" fill={color} stroke={color} />
          </>
        );
      case 'settings':
        return (
          <>
            <Circle cx="12" cy="12" r="3.2" {...common} />
            <Path {...common} d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
          </>
        );
    }
  })();

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {content}
    </Svg>
  );
}
