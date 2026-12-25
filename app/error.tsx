"use client";

import type { ComponentProps } from "react";
import { Trouble } from "@/components/trouble";

export default function ErrorPage(props: ComponentProps<typeof Trouble>) {
  return <main className="px-(--gutter) pt-4"><Trouble {...props} /></main>;
}
