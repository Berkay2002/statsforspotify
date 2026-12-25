import type { Metadata } from "next";
import { ListPage, type ListParams } from "@/components/lists/list-page";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = { title: `Albums, ${APP_NAME}` };

export default function AlbumsPage({ searchParams }: { searchParams: ListParams }) {
  return <ListPage kind="album" searchParams={searchParams} />;
}
