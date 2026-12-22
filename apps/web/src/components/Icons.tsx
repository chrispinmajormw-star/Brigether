import * as React from 'react';
import {
  Video, VideoOff, Mic, MicOff, Send, LogOut, Signal, Lock, Link as LinkIcon, Copy,
  MessageSquare, X, Check, MonitorUp, Users, Bell, BellOff, Hand, Smile,
  DoorOpen, Clock, Ban, TriangleAlert, Plug, Settings, User, Trash2, Volume2,
  ZoomIn, ZoomOut, Maximize2, Minimize2, PictureInPicture2, ChevronLeft, ChevronRight,
  Image as ImageIcon, Camera, House, Plus, ArrowLeft, LogIn, FileText, ChevronDown,
  NotebookPen, Download, ListChecks, MessageCircleQuestion, Circle, Wrench, ListOrdered, ClipboardList, Captions, Crown,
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
  home: House,
  plus: Plus,
  back: ArrowLeft,
  join: LogIn,
  file: FileText,
  chevronDown: ChevronDown,
  note: NotebookPen,
  download: Download,
  poll: ListChecks,
  qa: MessageCircleQuestion,
  record: Circle,
  tools: Wrench,
  agenda: ListOrdered,
  summary: ClipboardList,
  captions: Captions,
  crown: Crown,
};

export function Icon({ name, className = 'w-5 h-5' }: { name: string; className?: string }) {
  const Cmp = icons[name];
  if (!Cmp) return null;
  return <Cmp className={className} strokeWidth={2} aria-hidden="true" />;
}

/* Brigether logo: an open ring of people around a camera. `light` is for dark backgrounds. */
export function Logo({ size = 'w-9 h-9', text = false, light = false }: { size?: string; text?: boolean; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 256 256" className={size} role="img" aria-label="Brigether">
        <rect width="256" height="256" rx="58" fill={light ? '#FAF6EF' : '#17130F'} />
        <path d="M195.86 163.32 A76.5 76.5 0 1 1 84.12 65.33" fill="none"
          stroke={light ? '#17130F' : '#FFFFFF'} strokeWidth="20" strokeLinecap="round" />
        <circle cx="128" cy="128" r="39" fill="#F4631E" />
        <rect x="117" y="116" width="30" height="24" rx="3" fill="#17130F" />
        <polygon points="109,117 116,121 116,135 109,139" fill="#17130F" />
      </svg>
      {text && <span className={`font-extrabold text-xl tracking-tight ${light ? 'text-white' : 'text-ink'}`}>Brigether</span>}
    </span>
  );
}
