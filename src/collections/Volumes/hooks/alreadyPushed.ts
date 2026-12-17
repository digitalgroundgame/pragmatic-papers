import type { Volume, Webhook } from "@/payload-types"

/**
 * Whether a webhook has announced this volume. Older rows carry the volume's ID as their own row
 * ID; newer ones only the volume number, since a row ID is unique across every webhook. A special
 * edition has no number, so only an old row can match it; `pushToWebhooks` announces only a first
 * publish, which keeps it from being announced twice.
 */
export const alreadyPushed = (
  pushed: Webhook["pushed"],
  volume: Pick<Volume, "id" | "volumeNumber">,
): boolean =>
  pushed?.some(
    (v) =>
      (volume.volumeNumber != null && v.volumeNumber === volume.volumeNumber) ||
      v.id === volume.id.toString(),
  ) ?? false
