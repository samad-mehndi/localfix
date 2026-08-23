"use client";

import { BellRing, Server, Ticket } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { MyOrganization } from "@/lib/api/types";

export function Sidebar({ org }: { org: MyOrganization }) {
  const pathname = usePathname();
  const links = [
    { href: `/app/${org.slug}/tickets`, label: "Tickets", icon: Ticket },
    { href: `/app/${org.slug}/devices`, label: "Devices", icon: Server },
    // Rule editor is an owner-only concern (same split as device
    // create/edit/delete) -- employees have nothing to configure here.
    ...(org.role === "owner"
      ? [{ href: `/app/${org.slug}/alert-rules`, label: "Alert rules", icon: BellRing }]
      : []),
  ];

  return (
    <aside className="hidden w-56 shrink-0 border-r bg-muted/20 md:block">
      <div className="flex h-14 items-center border-b px-4 font-semibold">LocalFix</div>
      <nav className="flex flex-col gap-1 p-3">
        {links.map((link) => {
          const active = pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <link.icon className="size-4" />
              {link.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
