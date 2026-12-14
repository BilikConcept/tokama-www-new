import type { Metadata } from "next";
import { TokamaChristmasPackages } from "@/components/tokama-site/TokamaChristmasPackages";

export const metadata: Metadata = {
  title: "Pakiety świąteczne",
  description: "Święta w TOKAMA. Zapisz się na powiadomienie o starcie sprzedaży pakietów świątecznych.",
};

export default function ChristmasPackagesPage() {
  return <TokamaChristmasPackages locale="pl" />;
}
