import React from 'react';

interface SpaceMarkProps {
  state: number;
  actualDarkMode: boolean;
}

export const SpaceMark: React.FC<SpaceMarkProps> = ({ state, actualDarkMode }) => {
  const baseStyle: React.CSSProperties = actualDarkMode
    ? {
        backgroundColor: '#27272a',
        color: '#a1a1aa',
        padding: '0 4px',
        borderRadius: '4px',
        fontWeight: '800',
        border: '1px solid #3f3f46',
        display: 'inline-block',
        fontSize: '0.85em',
        verticalAlign: 'middle',
      }
    : {
        backgroundColor: '#f3f4f6',
        color: '#6b7280',
        padding: '0 4px',
        borderRadius: '4px',
        fontWeight: '800',
        border: '1px solid #e5e7eb',
        display: 'inline-block',
        fontSize: '0.85em',
        verticalAlign: 'middle',
      };

  const silenceStyle: React.CSSProperties = actualDarkMode
    ? {
        backgroundColor: '#e5e7eb',
        color: '#111827',
        padding: '0 4px',
        borderRadius: '4px',
        fontWeight: '800',
        letterSpacing: '1px',
        display: 'inline-block',
        fontSize: '0.85em',
        verticalAlign: 'middle',
      }
    : {
        backgroundColor: '#111827',
        color: '#f9fafb',
        padding: '0 4px',
        borderRadius: '4px',
        fontWeight: '800',
        letterSpacing: '1px',
        display: 'inline-block',
        fontSize: '0.85em',
        verticalAlign: 'middle',
      };

  if (state === 1) return <span style={baseStyle}>|</span>;
  if (state === 2) return <span style={baseStyle}>||</span>;
  if (state === 3) return <span style={silenceStyle}>[...]</span>;

  if (state === 4 || state === 5 || state === 6) {
    let color = actualDarkMode ? '#fbbf24' : '#d97706';
    let label = 'c→v';

    if (state === 5) {
      color = actualDarkMode ? '#38bdf8' : '#0284c7';
      label = '/w/';
    } else if (state === 6) {
      color = actualDarkMode ? '#c084fc' : '#9333ea';
      label = '/j/';
    }

    return (
      <span
        className="relative inline-block align-baseline select-none"
        title={state === 4 ? 'Consonant-to-Vowel Link' : state === 5 ? 'Linking /w/ Sound' : 'Linking /j/ Sound'}
      >
        <span className="select-none text-transparent font-sans">&nbsp;</span>
        <span className="absolute top-[85%] left-1/2 ml-[-10px] pt-0.5 flex flex-col items-center justify-start z-1 cursor-pointer hover:scale-110 transition-transform">
          <svg className="w-5 h-2 overflow-visible block" viewBox="0 0 20 8" fill="none">
            <path d="M 1 1 Q 10 7.5 19 1" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <span className="text-[10px] font-bold tracking-tight leading-none block pt-0.5 whitespace-nowrap" style={{ color }}>
            {label}
          </span>
        </span>
      </span>
    );
  }

  return <span className="select-none text-transparent font-sans">&nbsp;</span>;
};
