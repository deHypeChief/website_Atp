import { NavLink } from "react-router-dom";
import { Icon } from "@iconify/react";

/** Switches between the two halves of the picture vault: photo albums and coach tutorials. */
export default function VaultTabs() {
  return <nav className="vaultTabs" aria-label="Picture vault">
    <NavLink to="/vault" end><Icon icon="solar:gallery-wide-linear" />Photo albums</NavLink>
    <NavLink to="/vault/tutorials"><Icon icon="solar:videocamera-record-linear" />Coach tutorials</NavLink>
  </nav>;
}
