"use client";

import { Ticket } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { MyOrganization } from "@/lib/api/types";

export function Sidebar({ org }: { org: MyOrganization }) {
  const pathname = usePathname();
  const ticketsHref = `/app/${org.slug}/tickets`;
  const active = pathname.startsWith(ticketsHref);

  return (
    <aside className="hidden w-56 shrink-0 border-r bg-muted/20 md:block">
      <div className="flex h-14 items-center border-b px-4 font-semibold">LocalFix</div>
      <nav className="flex flex-col gap-1 p-3">
        <Link
          href={ticketsHref}
          className={cn(
            "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
            active
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <Ticket className="size-4" />
          Tickets
        </Link>
      </nav>
    </aside>
  );
}
