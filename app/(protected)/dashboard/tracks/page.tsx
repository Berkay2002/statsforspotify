import type { Metadata } from "next";
import { ListPage, type ListParams } from "@/components/lists/list-page";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = { title: `Songs, ${APP_NAME}` };

export default function SongsPage({ searchParams }: { searchParams: ListParams }) {
  return <ListPage kind="track" searchParams={searchParams} />;
}
