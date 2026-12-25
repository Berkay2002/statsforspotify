import type { Metadata } from "next";
import { ListPage, type ListParams } from "@/components/lists/list-page";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = { title: `Artists, ${APP_NAME}` };

export default function ArtistsPage({ searchParams }: { searchParams: ListParams }) {
  return <ListPage kind="artist" searchParams={searchParams} />;
}
