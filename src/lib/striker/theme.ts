import { useEffect } from "react";

/** Colours and type for the Strength Test only; the rest of the site is untouched. */
export const ST = {
  ground: "#2A1B0F",
  letterbox: "#1B110A",
  orange: "#FF5A00",
  cream: "#F6EBDD",
  dim: "rgba(246,235,221,0.62)",
  faint: "rgba(246,235,221,0.14)",
  wood: "#3D2716",
  ink: "#2A1B0F",
  font: '"Outfit", system-ui, sans-serif',
};

const FONT_HREF = "https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800;900&display=swap";

/** Loads Outfit on the striker pages only. */
export const useStrikerFont = () => {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);
};
