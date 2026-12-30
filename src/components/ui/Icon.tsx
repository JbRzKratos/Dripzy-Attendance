import {
  AntennaSignal,
  ArrowRightToSquare,
  Bell,
  Calendar,
  CalendarXmark,
  ChartColumn,
  CircleDollar,
  Clock,
  FaceFun,
  FileText,
  Gear,
  HardDrive,
  House,
  Key,
  Layers,
  LayoutHeaderCellsLarge,
  Person,
  Persons,
  ShieldCheck,
  ShieldExclamation,
  Wallet,
} from "@gravity-ui/icons";

const MAP = {
  Bell,
  CalendarDays: Calendar,
  CalendarHeart: Calendar,
  CalendarX2: CalendarXmark,
  ClipboardList: FileText,
  Clock3: Clock,
  FileChartColumn: ChartColumn,
  HandCoins: CircleDollar,
  HardDrive,
  Home: House,
  KeyRound: Key,
  Layers,
  LayoutDashboard: LayoutHeaderCellsLarge,
  LogIn: ArrowRightToSquare,
  ScanFace: FaceFun,
  ScrollText: FileText,
  Settings: Gear,
  ShieldAlert: ShieldExclamation,
  ShieldCheck,
  User: Person,
  UsersRound: Persons,
  Wallet,
  Wifi: AntennaSignal,
} as const;

export function NavIcon({
  name,
  className = "h-4 w-4 shrink-0",
}: {
  name: string;
  className?: string;
}) {
  const Icon = MAP[name as keyof typeof MAP] ?? Layers;
  return <Icon className={className} />;
}
