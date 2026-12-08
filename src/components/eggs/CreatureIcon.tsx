import { FpIcon, type FpIconName } from "@/components/FpIcon";
import type { HatchedCharacter } from "@/lib/child-profile";

const CREATURE_ICON: Record<HatchedCharacter, FpIconName> = {
  "baby-eagle": "babyEagle",
  "baby-peacock": "babyPeacock",
  "baby-bunny": "babyBunny",
  "baby-butterfly": "babyButterfly",
  "rainbow-peacock": "rainbowPeacock",
  "feather-dragon": "featherDragon",
  "sparkle-unicorn": "sparkleUnicorn",
  "golden-eagle": "goldenEagle",
};

/**
 * The drawing of a creature that hatched from an egg. By default it is as big
 * as the text it sits in, so it drops in wherever an emoji used to be.
 */
export function CreatureIcon({ character, size = "1em" }: { character: string; size?: number | string }) {
  const name = CREATURE_ICON[character as HatchedCharacter] ?? "egg";
  return <FpIcon name={name} size={size} />;
}
