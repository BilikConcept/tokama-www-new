import type { Metadata } from "next";
import { TokamaChristmasPackages } from "@/components/tokama-site/TokamaChristmasPackages";

export const metadata: Metadata = {
  title: "Christmas packages",
  description: "Christmas at TOKAMA. Sign up to hear when Christmas packages become available.",
};

export default function EnglishChristmasPackagesPage() {
  return <TokamaChristmasPackages locale="en" />;
}
