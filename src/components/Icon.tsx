import type { CSSProperties } from 'react';
export type IconName = 'undo'|'erase'|'pencil'|'pause'|'play'|'settings'|'lock'|'unlock'|'star'|'close'|'grid'|'chart'|'download'|'upload'|'chevron'|'check'|'trash'|'refresh';
const paths: Record<IconName, React.ReactNode> = {
 undo:<><path d="M9 4 4 9l5 5"/><path d="M4 9h9a7 7 0 1 1-6.3 10"/></>,
 erase:<><path d="m15 3 6 6a2 2 0 0 1 0 3l-8 8H7l-5-5a2 2 0 0 1 0-3L12 3a2 2 0 0 1 3 0Z"/><path d="m7 7 10 10M12 20h10"/></>,
 pencil:<><path d="m15 3 6 6M3 21l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16l-1 5ZM13 21h8"/></>,
 pause:<><path d="M8 5v14M16 5v14"/></>, play:<path d="m9 5 11 7-11 7Z"/>,
 settings:<><path d="m9 3 1-2h4l1 2 3 2 3 1 2 4-2 2v3l-2 3-1 3-4 2-2-2H9l-3-2-3-1-2-4 2-2V9l2-3 1-3 3-1Z" transform="translate(1 1) scale(.92)"/><circle cx="12" cy="12" r="4"/></>,
 lock:<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/></>,
 unlock:<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 7-2M12 14v3"/></>,
 star:<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2l-5-4.9 6.9-1Z"/>,
 close:<path d="m6 6 12 12M6 18 18 6"/>,
 grid:<><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></>,
 chart:<><path d="M3 3v18h18M5 17c4 0 3-10 7-10s3 7 8 7"/></>,
 download:<><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></>,
 upload:<><path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/></>,
 chevron:<path d="m9 5 7 7-7 7"/>, check:<path d="m4 12 5 5L20 6"/>,
 trash:<><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></>,
 refresh:<><path d="M20 4v6h-6M4 20v-6h6M4.8 8a8 8 0 0 1 13-3l2.2 3M4 16l2.2 3a8 8 0 0 0 13-3"/></>,
};
export function Icon({name,size=24,style}:{name:IconName;size?:number;style?:CSSProperties}) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}>{paths[name]}</svg>; }
