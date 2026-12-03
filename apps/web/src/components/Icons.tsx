import * as React from 'react';
import {
  Video, VideoOff, Mic, MicOff, Send, LogOut, Signal, Lock, Link as LinkIcon, Copy,
  MessageSquare, X, Check, MonitorUp, Users, Bell, BellOff, Hand, Smile,
  DoorOpen, Clock, Ban, TriangleAlert, Plug, Settings, User, Trash2, Volume2,
  ZoomIn, ZoomOut, Maximize2, Minimize2, PictureInPicture2, ChevronLeft, ChevronRight,
  Image as ImageIcon, Camera,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

const icons: Record<string, LucideIcon> = {
  video: Video,
  videoOff: VideoOff,
  mic: Mic,
  micOff: MicOff,
  send: Send,
  logout: LogOut,
  signal: Signal,
  lock: Lock,
  link: LinkIcon,
  copy: Copy,
  chat: MessageSquare,
  x: X,
  check: Check,
  screen: MonitorUp,
  users: Users,
  bell: Bell,
  bellOff: BellOff,
  hand: Hand,
  smile: Smile,
  door: DoorOpen,
  clock: Clock,
  ban: Ban,
  alert: TriangleAlert,
  plug: Plug,
  settings: Settings,
  user: User,
  trash: Trash2,
  volume: Volume2,
  zoomIn: ZoomIn,
  zoomOut: ZoomOut,
  expand: Maximize2,
  shrink: Minimize2,
  pip: PictureInPicture2,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  image: ImageIcon,
  camera: Camera,
};

export function Icon({ name, className = 'w-5 h-5' }: { name: string; className?: string }) {
  const Cmp = icons[name];
  if (!Cmp) return null;
  return <Cmp className={className} strokeWidth={2} aria-hidden="true" />;
}

/* A circle with a gap: people gathering, with a bridge across the opening */
export function Logo({ size = 'w-9 h-9', text = false, light = false }: { size?: string; text?: boolean; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 40 40" className={size} role="img" aria-label="Brigether">
        <rect width="40" height="40" rx="12" fill={light ? '#FAF6EF' : '#17130F'} />
        <circle cx="20" cy="20" r="5" fill="#F4631E" />
        <circle cx="20" cy="20" r="11" fill="none" stroke={light ? '#17130F' : '#FAF6EF'} strokeWidth="2.5"
          strokeDasharray="44 25" strokeLinecap="round" />
      </svg>
      {text && <span className={`font-extrabold text-xl tracking-tight ${light ? 'text-white' : 'text-ink'}`}>Brigether</span>}
    </span>
  );
}