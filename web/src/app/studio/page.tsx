import type { Metadata } from "next";
import { StudioApp } from "@/components/StudioApp";

export const metadata: Metadata = {
  title: "Studio",
  description: "Crea e personalizza la tua landing page con un percorso guidato.",
};

export default function StudioPage() {
  return <StudioApp />;
}
