import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getPerkNumbers } from "../api/api.endpoints";
import { DEFAULT_PERKS, membershipPlans } from "../membership-plans";

/** The admin's perk numbers and the tier lists written from them. Defaults until they load. */
export function usePerks() {
  const { data } = useQuery({ queryKey: ["perkNumbers"], queryFn: getPerkNumbers, staleTime: 5 * 60_000 });
  const perks = data || DEFAULT_PERKS;
  const plans = useMemo(() => membershipPlans(perks), [perks]);
  return { perks, plans };
}
