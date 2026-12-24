import {
  createElement,
  Trophy,
  Gift,
  Feather,
  Shield,
  Play,
  Settings2,
  Coins,
  Pencil,
  Users,
  X,
  Sun,
  Moon,
  Egg,
  Zap,
  Eye,
  Bird,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Swords,
  Wind,
  Heart,
  Target,
  Check,
  Lock,
  CircleHelp,
  LogOut,
  Volume2,
  Vibrate,
  MapPin,
  RotateCcw,
  Timer,
  Star,
  Orbit,
  Sparkles,
  Crown,
  ChevronRight,
  PackageOpen,
  TreeDeciduous,
  UserRound,
  Compass,
  Ellipsis,
} from 'lucide'
const icons = {
  Trophy,
  Gift,
  Feather,
  Shield,
  Play,
  Settings2,
  Coins,
  Pencil,
  Users,
  X,
  Sun,
  Moon,
  Egg,
  Zap,
  Eye,
  Bird,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Swords,
  Wind,
  Heart,
  Target,
  Check,
  Lock,
  CircleHelp,
  LogOut,
  Volume2,
  Vibrate,
  MapPin,
  RotateCcw,
  Timer,
  Star,
  Orbit,
  Sparkles,
  Crown,
  ChevronRight,
  PackageOpen,
  TreeDeciduous,
  UserRound,
  Compass,
  Ellipsis,
}
export type Icon = keyof typeof icons
const svg = new Map<Icon, string>()
export function icon(name: Icon) {
  if (!svg.has(name)) svg.set(name, createElement(icons[name]).outerHTML)
  return svg.get(name)!
}
export const $ = (id: string) => document.getElementById(id)!
export const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const btn = (action: string, content: string, cls = '', disabled = false) =>
  '<button data-do="' +
  action +
  '" class="' +
  cls +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  content +
  '</button>'
let timer = 0
export function toast(message: string) {
  $('toast').textContent = message
  $('toast').hidden = false
  clearTimeout(timer)
  timer = window.setTimeout(() => ($('toast').hidden = true), 2400)
}
export const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0
