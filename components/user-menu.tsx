"use client";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Suspense, use } from "react";
import { AudioLines, LogOut, Moon, Settings, Sun } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useSpotifyPlayer } from "@/lib/spotify/player-context";

export type UserInfo = {
  name: string;
  email: string;
  /** What Spotify says comes later, and is null when Spotify says nothing. */
  spotify: Promise<{ name?: string | null; avatarUrl?: string } | null>;
};

function Who({ name, avatarUrl }: { name: string; avatarUrl?: string }) {
  return (
    <>
      <span dir="auto">{name}</span>
      <Avatar className="size-8"><AvatarImage src={avatarUrl} alt="" /><AvatarFallback>{[...name][0]?.toUpperCase()}</AvatarFallback></Avatar>
    </>
  );
}
function WhoAtSpotify({ user }: { user: UserInfo }) {
  const spotify = use(user.spotify);
  return <Who name={spotify?.name || user.name} avatarUrl={spotify?.avatarUrl} />;
}

export function UserMenu({ user }: { user: UserInfo }) {
  const { resolvedTheme, setTheme } = useTheme();
  const { isAway, bringBack } = useSpotifyPlayer();
  const isDarkTheme = resolvedTheme === "dark";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="user-button" suppressHydrationWarning>
        <Suspense fallback={<Who name={user.name} />}><WhoAtSpotify user={user} /></Suspense>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {user.email && <p className="menu-text">{user.email}</p>}
        <DropdownMenuItem asChild><Link href="/profile"><Settings /> Profile and settings</Link></DropdownMenuItem>
        {isAway && <DropdownMenuItem onSelect={bringBack}><AudioLines /> Show what’s playing</DropdownMenuItem>}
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
