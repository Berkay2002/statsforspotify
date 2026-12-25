"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, LogOut, Moon, Sun, User } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";

export type UserInfo = {
  name: string;
  email: string;
  avatarUrl?: string;
};

export function UserMenu({ user }: { user: UserInfo }) {
  const { resolvedTheme, setTheme } = useTheme();
  const isDarkTheme = resolvedTheme === "dark";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="press flex min-w-0 items-center gap-2 self-center px-2 py-3 font-medium" suppressHydrationWarning>
        <span className="max-w-40 truncate" dir="auto">{user.name}</span>
        <ChevronDown className="size-4 shrink-0" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56 rounded-sm">
        <p className="max-w-64 truncate px-3 py-2 text-sm text-muted-foreground">{user.email}</p>
        <DropdownMenuItem asChild>
          <Link href="/profile" className="min-h-11 rounded-none cursor-pointer"><User className="size-4" /> Profile and settings</Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            setTheme(isDarkTheme ? "light" : "dark");
          }}
          className="min-h-11 rounded-none cursor-pointer"
        >
          {isDarkTheme ? <Sun className="size-4" /> : <Moon className="size-4" />} {isDarkTheme ? "Light mode" : "Dark mode"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <form action="/auth/signout" method="POST">
          <DropdownMenuItem asChild>
            <button type="submit" className="min-h-11 rounded-none w-full cursor-pointer"><LogOut className="size-4" /> Sign out</button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
