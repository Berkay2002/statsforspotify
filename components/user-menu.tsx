"use client";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AudioLines, LogOut, Moon, Settings, Sun } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useSpotifyPlayer } from "@/lib/spotify/player-context";

export type UserInfo = {
  name: string;
  email: string;
  avatarUrl?: string;
};

export function UserMenu({ user }: { user: UserInfo }) {
  const { resolvedTheme, setTheme } = useTheme();
  const { isAway, putAway } = useSpotifyPlayer();
  const isDarkTheme = resolvedTheme === "dark";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="user-button" suppressHydrationWarning>
        <span dir="auto">{user.name}</span>
        <Avatar className="size-8"><AvatarImage src={user.avatarUrl} alt="" /><AvatarFallback>{[...user.name][0]?.toUpperCase()}</AvatarFallback></Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {user.email && <p className="menu-text">{user.email}</p>}
        <DropdownMenuItem asChild><Link href="/profile"><Settings /> Profile and settings</Link></DropdownMenuItem>
        {isAway && <DropdownMenuItem onSelect={() => putAway(false)}><AudioLines /> Show what’s playing</DropdownMenuItem>}
        <DropdownMenuItem onSelect={(event) => { event.preventDefault(); setTheme(isDarkTheme ? "light" : "dark"); }}>
          {isDarkTheme ? <Sun /> : <Moon />} {isDarkTheme ? "Light mode" : "Dark mode"}
        </DropdownMenuItem>
        <form action="/auth/signout" method="POST">
          <DropdownMenuItem asChild><button type="submit"><LogOut /> Sign out</button></DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
