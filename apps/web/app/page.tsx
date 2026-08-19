"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth/auth-context";

export default function HomePage() {
  const router = useRouter();
  const { status, organizations } = useAuth();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    } else if (status === "authenticated") {
      if (organizations.length > 0) {
        router.replace(`/app/${organizations[0].slug}/tickets`);
      }
    }
  }, [status, organizations, router]);

  if (status === "authenticated" && organizations.length === 0) {
    return (
      <main className="flex min-h-screen items-center justify-center p-4 text-center">
        <p className="text-muted-foreground">
          You don&apos;t have access to any organization yet. Ask your admin to add you to one.
        </p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center">
      <p className="text-muted-foreground">Loading…</p>
    </main>
  );
}
