import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = { title: `Not on any list, ${APP_NAME}` };

/** Every address below the overview that has no page of its own, so that it is answered inside the frame of the signed-in pages. */
export default function Nowhere() {
  notFound();
}
