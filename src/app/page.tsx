import { PayPage } from "@/components/pay/pay-page";
import { getPrices } from "@/lib/prices";

export const revalidate = 3600;

/** Every charge as a card, with public prices; signing in comes when one is chosen. */
export default async function Page() {
  return <PayPage prices={await getPrices()} />;
}
