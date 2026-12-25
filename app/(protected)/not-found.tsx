import { PageHeading } from "@/components/page-heading";

/** An address that leads to nothing, inside the frame of the signed-in pages. */
export default function NotFound() {
  return <div className="bleed"><PageHeading title="This page is not on any list" /></div>;
}
