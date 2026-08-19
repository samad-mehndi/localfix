import type { DeviceCategory } from "@localfix/shared";
import { HardDrive, Network, Printer, Server, ShoppingCart, Wrench } from "lucide-react";

export const CATEGORY_LABELS: Record<DeviceCategory, string> = {
  network: "Network",
  computer: "Computers",
  printer: "Printers",
  pos: "POS Terminals",
  server: "Servers",
  other: "Other",
};

export const CATEGORY_ICONS: Record<DeviceCategory, typeof HardDrive> = {
  network: Network,
  computer: HardDrive,
  printer: Printer,
  pos: ShoppingCart,
  server: Server,
  other: Wrench,
};
