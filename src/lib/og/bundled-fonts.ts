/** Build artifact fallback for runtimes without the source checkout. Lazy-loaded
 * only when an OG card is requested. Original fonts are unchanged. */
import light from "../../../assets/fonts/Outfit-Light.ttf?inline";
import regular from "../../../assets/fonts/Outfit-Regular.ttf?inline";
export const bundledOgFonts = { light, regular };
